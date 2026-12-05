param([ValidateSet('default','keep','cancel')][string]$Choice)

# Post messages only to controls owned by the synthetic wizard's process.
# The desktop, active window, cursor and keyboard are never used.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public class FixtureWizard {
    public delegate bool Each(IntPtr handle, IntPtr parameter);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr parameter);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Each f, IntPtr parameter);
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr handle, out int id);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr handle, StringBuilder text, int length);
    [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr parent, int id);
    [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr handle, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr handle, uint msg, IntPtr w, IntPtr l);
    public static IntPtr Find(int process, string caption, IntPtr parent) {
        IntPtr found = IntPtr.Zero;
        Each match = (handle, unused) => {
            int id; GetWindowThreadProcessId(handle, out id);
            if (id != process) return true;
            var text = new StringBuilder(256); GetWindowText(handle, text, 256);
            if (parent == IntPtr.Zero ? !text.ToString().StartsWith(caption, StringComparison.Ordinal) : text.ToString() != caption) return true;
            found = handle; return false;
        };
        if (parent == IntPtr.Zero) EnumWindows(match, IntPtr.Zero); else EnumChildWindows(parent, match, IntPtr.Zero);
        return found;
    }
}
'@
$root = [IO.DirectoryInfo]::new($env:OGC_TEST_ROOT)
if ($root.Parent.FullName -ne [IO.Path]::GetTempPath().TrimEnd('\') -or $root.Name -notlike 'ogc-uninstall-test-*') { throw 'Expected a fixture' }
$child = Start-Process -FilePath (Join-Path $root.FullName 'runner.exe') -ArgumentList ('_?=' + (Join-Path $root.FullName program)) -WindowStyle Hidden -PassThru
$zero = [IntPtr]::Zero
$advanced = $false
$chosen = $false
try {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    while (!$child.HasExited -and $timer.Elapsed.TotalSeconds -lt 20) {
        if ([IO.File]::Exists((Join-Path $root.FullName 'failure.txt'))) { throw 'Fixture reported a failure' }
        $wizard = [FixtureWizard]::Find($child.Id, 'Uninstall test Uninstall', $zero)
        if ($wizard -ne $zero) {
            $box = [FixtureWizard]::Find($child.Id, $env:OGC_TEST_CHECKBOX, $wizard)
            $next = [FixtureWizard]::GetDlgItem($wizard, 1)
            if ($box -ne $zero -and !$chosen) {
                if ([FixtureWizard]::SendMessage($box, 0xF0, $zero, $zero) -ne $zero) { throw 'Checkbox must initially be clear' }
                if ($Choice -eq 'keep') { [FixtureWizard]::SendMessage($box, 0xF5, $zero, $zero) | Out-Null }
                if ($Choice -eq 'cancel') { $next = [FixtureWizard]::GetDlgItem($wizard, 2) }
                [FixtureWizard]::PostMessage($next, 0xF5, $zero, $zero) | Out-Null
                $chosen = $true
            } elseif ($chosen -and $next -ne $zero -and [IO.File]::Exists((Join-Path $root.FullName 'finished'))) {
                [FixtureWizard]::PostMessage($next, 0xF5, $zero, $zero) | Out-Null
            } elseif (!$advanced -and $next -ne $zero -and [FixtureWizard]::Find($child.Id, '&Next >', $wizard) -ne $zero) {
                [FixtureWizard]::PostMessage($next, 0xF5, $zero, $zero) | Out-Null
                $advanced = $true
            }
        }
        Start-Sleep -Milliseconds 50
    }
    if (!$child.HasExited -or !$chosen) { throw "Fixture did not finish the $Choice choice" }
    [IO.File]::WriteAllText((Join-Path $root.FullName 'choice-verified'), $Choice)
    exit $child.ExitCode
} finally {
    if (!$child.HasExited) { $child.Kill(); $child.WaitForExit() }
    $child.Dispose()
}
