using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using Microsoft.Win32.SafeHandles;

// Pin each ancestor while operating on its children. A directory cannot be
// renamed and replaced by a junction between inspection and deletion.
public sealed class UninstallDirectory : IDisposable
{
    const uint ReadAttributes = 0x80, ShareReadWrite = 3, OpenExisting = 3;
    const uint OpenReparsePoint = 0x00200000, BackupSemantics = 0x02000000;
    readonly List<SafeFileHandle> handles = new List<SafeFileHandle>();

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern SafeFileHandle CreateFile(string path, uint access, uint sharing,
        IntPtr security, uint creation, uint flags, IntPtr template);

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    public static extern int SHRemoveLocalizedName(string path);

    public static bool SameFileContents(string installed, string running)
    {
        using (var left = File.OpenRead(installed))
        using (var right = File.OpenRead(running))
        using (var sha = SHA256.Create())
            return left.Length == right.Length &&
                Convert.ToBase64String(sha.ComputeHash(left)) == Convert.ToBase64String(sha.ComputeHash(right));
    }

    static bool Exists(string path)
    {
        try { File.GetAttributes(path); return true; }
        catch (FileNotFoundException) { return false; }
        catch (DirectoryNotFoundException) { return false; }
    }

    bool Pin(string directory)
    {
        var handle = CreateFile(directory, ReadAttributes, ShareReadWrite, IntPtr.Zero,
            OpenExisting, OpenReparsePoint | BackupSemantics, IntPtr.Zero);
        if (handle.IsInvalid)
        {
            int error = Marshal.GetLastWin32Error();
            handle.Dispose();
            if (error == 2 || error == 3) return false;
            throw new Win32Exception(error, directory);
        }
        handles.Add(handle);
        var attributes = File.GetAttributes(directory);
        if ((attributes & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != FileAttributes.Directory)
            return false;
        var name = Path.GetFileName(directory);
        foreach (var protectedName in new[] { ".git", ".Open-Git-Control", "Repository-Backups", "branch-repair-snapshots" })
            if (String.Equals(name, protectedName, StringComparison.OrdinalIgnoreCase)) return false;
        return !Exists(Path.Combine(directory, ".git")) &&
            !(Exists(Path.Combine(directory, "HEAD")) &&
              (Exists(Path.Combine(directory, "objects")) || Exists(Path.Combine(directory, "commondir"))));
    }

    public static UninstallDirectory Open(string path, bool includeAncestors)
    {
        var guard = new UninstallDirectory();
        try
        {
            var chain = new Stack<string>();
            for (var dir = new DirectoryInfo(path); dir != null; dir = includeAncestors ? dir.Parent : null)
                chain.Push(dir.FullName);
            while (chain.Count > 0)
                if (!guard.Pin(chain.Pop())) { guard.Dispose(); return null; }
            return guard;
        }
        catch { guard.Dispose(); throw; }
    }

    public void Dispose()
    {
        for (int i = handles.Count - 1; i >= 0; --i) handles[i].Dispose();
        handles.Clear();
    }
}
