import { nativeField, type NativeField } from '../../../nativeField';
import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeErrorMessage } from '../../nativeMessage';
import { NativeMessageError } from '../../../../src/shared/nativeTranslation';
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import type { GitService } from '../../../GitService';
import { requireActiveRepositoryPath } from '../../activeRepositoryAuthorization';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { windowsSystemExecutable } from '../../../system-tools/windowsSystemExecutable';
import { withWorkingDirectoryWrite } from './workingDirectoryWrite';

type WorkingDirectoryPathResolver = (repoPath: string, value: unknown, label: NativeField, allowMissing?: boolean) => string | Promise<string>;

type RegisterWorkingDirectoryFileCreationHandlerDeps = {
  gitService: GitService;
  workingDirectoryPath: WorkingDirectoryPathResolver;
  ensureWriteAllowed?: (repoPath: string) => void;
};

const asRepositoryFilePath = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));

const createWindowsEntryWithExplicitAccess = async (targetPath: string, kind: 'file' | 'folder'): Promise<void> => {
  const encodedTargetPath = Buffer.from(targetPath, 'utf16le').toString('base64');
  const encodedScript = Buffer.from(
    `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$targetPath = [Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${encodedTargetPath}'))

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

public static class WorkingDirectoryEntryCreator
{
    [StructLayout(LayoutKind.Sequential)]
    private struct SecurityAttributes
    {
        public int Length;
        public IntPtr SecurityDescriptor;
        public int InheritHandle;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CreateDirectoryW(string path, ref SecurityAttributes securityAttributes);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern SafeFileHandle CreateFileW(
        string path,
        uint desiredAccess,
        uint shareMode,
        ref SecurityAttributes securityAttributes,
        uint creationDisposition,
        uint flagsAndAttributes,
        IntPtr templateFile);

    private static SecurityAttributes CreateSecurityAttributes(IntPtr securityDescriptor)
    {
        return new SecurityAttributes
        {
            Length = Marshal.SizeOf(typeof(SecurityAttributes)),
            SecurityDescriptor = securityDescriptor,
            InheritHandle = 0
        };
    }

    private static void ThrowCreateError(int error)
    {
        if (error == 80 || error == 183)
            throw new IOException("EEXIST");
        throw new Win32Exception(error);
    }

    public static void CreateDirectory(string path, byte[] descriptor)
    {
        var pinnedDescriptor = GCHandle.Alloc(descriptor, GCHandleType.Pinned);
        try
        {
            var securityAttributes = CreateSecurityAttributes(pinnedDescriptor.AddrOfPinnedObject());
            if (!CreateDirectoryW(path, ref securityAttributes))
                ThrowCreateError(Marshal.GetLastWin32Error());
        }
        finally
        {
            pinnedDescriptor.Free();
        }
    }

    public static void CreateFile(string path, byte[] descriptor)
    {
        var pinnedDescriptor = GCHandle.Alloc(descriptor, GCHandleType.Pinned);
        try
        {
            var securityAttributes = CreateSecurityAttributes(pinnedDescriptor.AddrOfPinnedObject());
            var fileHandle = CreateFileW(path, 0x40000000, 0, ref securityAttributes, 1, 0x80, IntPtr.Zero);
            var error = Marshal.GetLastWin32Error();
            if (fileHandle.IsInvalid)
            {
                fileHandle.Dispose();
                ThrowCreateError(error);
            }
            fileHandle.Dispose();
        }
        finally
        {
            pinnedDescriptor.Free();
        }
    }
}
'@

try {
    $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
    $system = [System.Security.Principal.SecurityIdentifier]::new([System.Security.Principal.WellKnownSidType]::LocalSystemSid, $null)
    $administrators = [System.Security.Principal.SecurityIdentifier]::new([System.Security.Principal.WellKnownSidType]::BuiltinAdministratorsSid, $null)
    $allow = [System.Security.AccessControl.AccessControlType]::Allow

    if ('${kind}' -eq 'folder') {
        $security = [System.Security.AccessControl.DirectorySecurity]::new()
        $security.SetAccessRuleProtection($true, $false)
        $inheritance = [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [System.Security.AccessControl.InheritanceFlags]::ObjectInherit
        [void]$security.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($currentUser, [System.Security.AccessControl.FileSystemRights]::Modify, $inheritance, [System.Security.AccessControl.PropagationFlags]::None, $allow))
        [void]$security.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($system, [System.Security.AccessControl.FileSystemRights]::FullControl, $inheritance, [System.Security.AccessControl.PropagationFlags]::None, $allow))
        [void]$security.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($administrators, [System.Security.AccessControl.FileSystemRights]::FullControl, $inheritance, [System.Security.AccessControl.PropagationFlags]::None, $allow))
        [WorkingDirectoryEntryCreator]::CreateDirectory($targetPath, $security.GetSecurityDescriptorBinaryForm())
    } else {
        $security = [System.Security.AccessControl.FileSecurity]::new()
        $security.SetAccessRuleProtection($true, $false)
        [void]$security.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($currentUser, [System.Security.AccessControl.FileSystemRights]::Modify, $allow))
        [void]$security.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($system, [System.Security.AccessControl.FileSystemRights]::FullControl, $allow))
        [void]$security.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($administrators, [System.Security.AccessControl.FileSystemRights]::FullControl, $allow))
        [WorkingDirectoryEntryCreator]::CreateFile($targetPath, $security.GetSecurityDescriptorBinaryForm())
    }
} catch {
    $exception = $_.Exception
    while ($exception.InnerException) { $exception = $exception.InnerException }
    [Console]::Error.WriteLine($exception.Message)
    exit 1
}
`,
    'utf16le',
  ).toString('base64');
  await new Promise<void>((resolve, reject) => {
    execFile(
      windowsSystemExecutable('WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encodedScript],
      { encoding: 'utf8', windowsHide: true, timeout: 30_000 },
      (error, _stdout, stderr) => {
        if (!error) return resolve();
        const detail = stderr?.trim();
        reject(detail === 'EEXIST' ? new NativeMessageError('backend.repositoryFiles.entryExists') : new Error(detail || error.message));
      },
    );
  });
};

export const assertWorkingDirectoryEntryAccess = async (targetPath: string): Promise<void> => {
  await fs.promises.access(targetPath, fs.constants.R_OK | fs.constants.W_OK);
};

export const assertWindowsWorkingDirectoryAccess = async (targetPath: string): Promise<void> => {
  if (process.platform === 'win32') await assertWorkingDirectoryEntryAccess(targetPath);
};

export const createWorkingDirectoryEntrySafely = async (targetPath: string, kind: 'file' | 'folder'): Promise<void> => {
  if (process.platform === 'win32') await createWindowsEntryWithExplicitAccess(targetPath, kind);
  else if (kind === 'file') await fs.promises.writeFile(targetPath, '', { encoding: 'utf8', flag: 'wx' });
  else await fs.promises.mkdir(targetPath);
  try {
    await assertWorkingDirectoryEntryAccess(targetPath);
  } catch (permissionError: unknown) {
    try {
      if (kind === 'file') await fs.promises.unlink(targetPath);
      else await fs.promises.rmdir(targetPath);
    } catch {
      // Keep the original permission error; the recovery cleanup is best-effort.
    }
    throw permissionError;
  }
};

export function registerWorkingDirectoryFileCreationHandler({
  gitService,
  workingDirectoryPath,
  ensureWriteAllowed = () => {},
}: RegisterWorkingDirectoryFileCreationHandlerDeps): void {
  const createEntry = (kind: 'file' | 'folder') => async (_event: unknown, entryPath: unknown, requestedRepoPath?: unknown) => {
    try {
      const repoPath = requireActiveRepositoryPath(
        requestedRepoPath,
        gitService.getRepoPath(),
        kind === 'file' ? IpcChannel.GitCreateWorkingDirectoryFile : IpcChannel.GitCreateWorkingDirectoryFolder,
      );
      ensureWriteAllowed(repoPath);
      const relativePath = asRepositoryFilePath(entryPath);
      await withWorkingDirectoryWrite(gitService, repoPath, 'Create working-directory entry', ensureWriteAllowed, async (ensureContext) => {
        const targetPath = await workingDirectoryPath(repoPath, relativePath, kind === 'file' ? nativeField('filePath') : nativeField('folderPath'), true);
        if (!(await fs.promises.stat(path.dirname(targetPath))).isDirectory()) throw new NativeMessageError('backend.repositoryFiles.targetFolderDoesNotExist');
        ensureContext();

        // Windows parent ACLs may not propagate usable access to new children.
        // Create with an explicit descriptor there so no inaccessible entry
        // exists even briefly. The native APIs retain exclusive creation.
        await createWorkingDirectoryEntrySafely(targetPath, kind);
      });
      return { success: true, targetPath: relativePath };
    } catch (error: unknown) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  };

  handleNativeRequest(IpcChannel.GitCreateWorkingDirectoryFile, createEntry('file'));
  handleNativeRequest(IpcChannel.GitCreateWorkingDirectoryFolder, createEntry('folder'));
}
