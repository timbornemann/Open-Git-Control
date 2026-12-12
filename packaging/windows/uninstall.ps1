param(
    [ValidateSet('Data', 'Program', 'Finish')][string]$Mode,
    [string]$InstallDirectory,
    [string]$UninstallerName,
    [string]$RunningUninstaller
)

$ErrorActionPreference = 'Stop'
$env:PSModulePath = [IO.Path]::Combine($PSHOME, 'Modules')
Add-Type -Path (Join-Path $PSScriptRoot 'UninstallDirectory.cs')

$hash = '[a-f0-9]{64}'
$uuid = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
$version = '\d+\.\d+\.\d+(?:[-+][a-z0-9.+-]+)?'
$artifact = "Open-Git-Control-$version-win-x64\.exe(?:\.blockmap)?"
$store = '(?:branch-tips|repository-icons|hosting-catalogs|preview-cache-v1|lfs-inventory-v1|planner-work-v1)'
$profileJson = '(?:settings|repos|repository-remotes|repository-ui-state|run-approvals|repository-publications|secret-scan-allowlist-migration|branch-backups|branch-backup-times|branch-cleanup|project-planner|hosting-connections|hosting-credentials|github-catalog|user-notes-v1|user-notes-acknowledgements-v1|window-state-v1|storage-maintenance-v1|storage-usage-v1|tutorial-progress-v1)\.json'
$cache = '(?:Cache(?:/Cache_Data|/No_Vary_Search)?|(?:Code Cache|development-code-cache)(?:/js|/wasm)?|GPUCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache)'
$database = '(?:Cookies|Trust Tokens|Reporting and NEL|Network Action Predictor|DIPS|SharedStorage|QuotaManager|first_party_sets\.db)(?:-journal|-wal|-shm)?'
$levelFile = '(?:CURRENT|LOCK|LOG(?:\.old)?|MANIFEST-\d+|\d+\.(?:ldb|sst|log))'
$chromiumDirs = @(
    "$cache(?:/index-dir)?", 'Network', 'Local Storage(?:/leveldb)?', 'Session Storage',
    'IndexedDB(?:/[^/]+\.indexeddb\.leveldb)?', "blob_storage(?:/$uuid)?",
    "Crashpad(?:/reports|/pending|/completed|/attachments(?:/$uuid)?)?",
    'Crash Reports(?:/reports|/pending|/completed)?', 'WebStorage', 'Shared Dictionary(?:/cache(?:/index-dir)?)?',
    'Service Worker(?:/Database|/ScriptCache(?:/index-dir)?|/CacheStorage(?:/[a-f0-9-]+){0,3})?'
) -join '|'
$cacheFile = '(?:index|data_\d+|f_[a-f0-9]+|[a-f0-9]{16}_(?:0|1|s)|index-dir/(?:the-real-index|temp-index))'
$chromiumFiles = @(
    "($cache|Shared Dictionary/cache|Service Worker/ScriptCache)/$cacheFile",
    'Cache/No_Vary_Search/(?:journal\.baj|snapshot\.baf)', $database,
    "(?:Network|WebStorage)/$database", 'Network/(?:Network Persistent State|TransportSecurity|NetworkDataMigrated)',
    'Shared Dictionary/db(?:-journal|-wal|-shm)?', "(?:Local Storage/leveldb|Session Storage|IndexedDB/[^/]+\.indexeddb\.leveldb|Service Worker/Database)/$levelFile",
    "blob_storage/$uuid/$uuid", "(?:Crashpad|Crash Reports)/(?:(?:reports|pending|completed)/$uuid\.dmp|settings\.dat|metadata)",
    "Service Worker/CacheStorage/(?:[a-f0-9-]+/){0,3}(?:index\.txt|$cacheFile)",
    'Local State|Preferences|LocalPrefs\.json|Last Version|First Run|Variations|Network Persistent State|TransportSecurity|QuotaManager-journal'
) -join '|'
$partition = '(?:(?:Partitions/ogc-inactive-code-maintenance|browser-cache-maintenance)/)?'
$profileDirs = "^(?:$store|repository-analytics(?:/v1(?:/$hash(?:/$hash)?)?)?|Partitions|Partitions/ogc-inactive-code-maintenance|browser-cache-maintenance|$partition(?:$chromiumDirs))$"
$profileFiles = '^(?:' + (@(
    $profileJson, '(?:github-token|gemini-api-key|openai-api-key|planning-api-token)\.bin',
    'commit-stats-v1\.jsonl|startup(?:\.previous)?\.log|\.updaterId|lockfile|browser-cache-maintenance/owner\.json',
    "$store/$hash\.json", "planner-work-v1/recovery-$hash\.json",
    "repository-analytics/v1/$hash/(?:snapshot(?:-$hash)?\.json|$hash/records\.jsonl)", "$partition(?:$chromiumFiles)"
) -join '|') + ')$'
$installKey = "installations/$hash"
$operation = "$installKey/operations/$uuid"
$recoveryDirs = "^(?:bin(?:/$version(?:/[a-f0-9]{32})?)?|installations|$installKey(?:/operations|/downloads(?:/$version)?)?|$operation(?:/profile-backup)?|(?:windows-installer|$installKey)(?:/install\.lock)?)$"
$recoveryFiles = "^(?:bin/$version/[a-f0-9]{32}/Open-Git-Control-Recovery\.exe|$installKey/installation\.json|(?:windows-installer|$installKey)/(?:install\.guard|install\.lock/owner\.json)|$installKey/downloads/$version/$artifact|$operation/(?:operation\.json|profile-backup/backup\.json))$"

function Remove-OgcEmptyDirectory([string]$Path) {
    try { [IO.Directory]::Delete($Path, $false) }
    catch [IO.DirectoryNotFoundException] { }
    catch [IO.IOException] {
        # An unknown file, a repository, or a link can legitimately remain.
        if (($_.Exception.GetBaseException().HResult -band 0xffff) -ne 145) { throw }
    }
}

function Test-OgcInactiveWorkspace([IO.DirectoryInfo]$Directory) {
    $marker = [IO.FileInfo]::new((Join-Path $Directory.FullName '.ogc-workspace.json'))
    if (!$marker.Exists -or ($marker.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $marker.Length -gt 65536) { return $false }
    try { $owner = [IO.File]::ReadAllText($marker.FullName) | ConvertFrom-Json } catch { return $false }
    if ($owner.version -ne 1 -or $owner.application -cne 'Open-Git-Control' -or $owner.directory -cne $Directory.Name -or
        $owner.id -notmatch "^$uuid$" -or $owner.createdAt -isnot [ValueType] -or $owner.createdAt -lt 0 -or
        ($owner.pid -isnot [int] -and $owner.pid -isnot [long]) -or $owner.pid -le 0 -or $owner.pid -gt [int]::MaxValue) { return $false }
    try { $process = [Diagnostics.Process]::GetProcessById($owner.pid); $process.Dispose(); return $false }
    catch [ArgumentException] { return $true }
}

# Each traversal starts at a fixed application namespace. Match relative paths
# only; never resolve repository, backup, or download paths read from user data.
function Remove-OgcTree([IO.DirectoryInfo]$Directory, [string]$Area, [string]$Relative = '', [bool]$Root = $true) {
    if ($Root) {
        if (!$Directory.Parent) { throw 'Invalid data directory' }
        $parent = [UninstallDirectory]::Open($Directory.Parent.FullName, $true)
        if (!$parent) { return }
        try { Remove-OgcTree $Directory $Area $Relative $false } finally { $parent.Dispose() }
        return
    }
    $guard = [UninstallDirectory]::Open($Directory.FullName, $false)
    if (!$guard) { return }
    try {
        if ($Area -eq 'CheckWorkspace') {
            if (!(Test-OgcInactiveWorkspace $Directory)) { return }
            $Area = 'Workspace'
        }
        foreach ($entry in $Directory.GetFileSystemInfos()) {
            if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
            $name = $entry.Name
            $path = if ($Relative) { "$Relative/$name" } else { $name }
            if ($entry -is [IO.DirectoryInfo]) {
                if ($Area -eq 'Workspaces') { Remove-OgcTree $entry CheckWorkspace '' $false }
                elseif ($Area -eq 'Recovery' -and $path -match "^$operation/profile-backup/data$") { Remove-OgcTree $entry Profile '' $false }
                elseif (($Area -eq 'Profile' -and $path -match $profileDirs) -or ($Area -eq 'Recovery' -and $path -match $recoveryDirs) -or
                    ($Area -eq 'Updater' -and $path -eq 'pending')) { Remove-OgcTree $entry $Area $path $false }
                continue
            }
            # Match abandoned atomic writes using the ownership of the original filename.
            if ($Area -eq 'Profile' -and $name -match "^\.(.+)\.\d+\.$uuid\.tmp$") {
                $path = if ($Relative) { "$Relative/$($Matches[1])" } else { $Matches[1] }
            }
            $owned = switch ($Area) {
                Profile { $path -match $profileFiles }
                Recovery { $path -match $recoveryFiles }
                Updater {
                    $path -match "^(?:(?:pending/)?(?:$artifact|installer\.exe|package\.7z|current\.blockmap)|pending/(?:(?:\d+-)?temp-(?:$artifact|installer\.exe)|update-info\.json))$"
                }
                Workspace {
                    $name -match '^(\.ogc-workspace\.json|index(?:\.lock)?|(?:empty|snapshot|staged|baseline)\.index|(?:snapshot|batch-\d+-[a-f0-9]+)\.paths|batch-\d+-[a-f0-9]+\.index|staged\.patch|paths\.nul|message(?:-\d+-[a-f0-9]+)?\.txt|todo\.txt|editor\.js|identity\.gitconfig|empty\.gitconfig|content-\d+|broker\.json|credential-helper\.cjs)$'
                }
                default { $false }
            }
            if ($owned) { [IO.File]::Delete($entry.FullName) }
        }
    } finally { $guard.Dispose() }
    Remove-OgcEmptyDirectory $Directory.FullName
}

function Remove-OgcRecoveryShortcut([string]$Roaming) {
    $programs = Join-Path $Roaming 'Microsoft\Windows\Start Menu\Programs'
    $guard = [UninstallDirectory]::Open($programs, $true)
    if (!$guard) { return }
    try {
        $link = [IO.FileInfo]::new((Join-Path $programs 'Open-Git-Control Recovery.lnk'))
        if (!$link.Exists -or ($link.Attributes -band [IO.FileAttributes]::ReparsePoint)) { return }
        # Expand 8.3 components while the helper still exists. The shell can
        # return a long path even when Windows supplied a short profile path.
        try {
            $target = (New-Object -ComObject WScript.Shell).CreateShortcut($link.FullName).TargetPath
            if (!$target -or ![IO.Path]::IsPathRooted($target)) { return }
            $target = [IO.Path]::GetFullPath($target)
        } catch { return } # Leave unreadable or non-filesystem shortcuts alone.
        $bin = Join-Path ([IO.Path]::GetFullPath($Roaming)) 'Open-Git-Control-Recovery\bin'
        if ($target -match ('^' + [regex]::Escape($bin) + "\\$version\\[a-f0-9]{32}\\Open-Git-Control-Recovery\.exe$")) {
            [UninstallDirectory]::SHRemoveLocalizedName($link.FullName) | Out-Null
            [IO.File]::Delete($link.FullName)
        }
    } finally { $guard.Dispose() }
}

function Remove-OgcUserData([string]$Roaming, [string]$Local, [string]$Temp) {
    # Recovery holds this file open for the duration of a Windows install.
    # Detect a live operation before removing its profile, backups or journals.
    $lease = Join-Path $Roaming 'Open-Git-Control-Recovery\windows-installer'
    $guard = [UninstallDirectory]::Open($lease, $true)
    if ($guard) {
        try {
            $lock = [IO.FileInfo]::new((Join-Path $lease 'install.guard'))
            if ($lock.Exists -and !($lock.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                [IO.File]::Open($lock.FullName, 'Open', 'Read', 'None').Dispose()
            }
        } finally { $guard.Dispose() }
    }
    Remove-OgcTree (Join-Path $Roaming 'Open-Git-Control') Profile
    Remove-OgcTree (Join-Path $Local 'open-git-control-updater') Updater
    Remove-OgcTree (Join-Path $Temp 'open-git-control-workspaces') Workspaces
    Remove-OgcRecoveryShortcut $Roaming
    Remove-OgcTree (Join-Path $Roaming 'Open-Git-Control-Recovery') Recovery
}

function Remove-OgcProgram([string]$Directory, [string[]]$Files) {
    $root = [IO.Path]::GetFullPath($Directory)
    if ($root -eq [IO.Path]::GetPathRoot($root)) { throw 'Invalid install directory' }
    $guard = [UninstallDirectory]::Open($root, $true)
    if (!$guard) { throw "Protected install directory: $root" }
    $directories = @{}
    $moved = [Collections.Generic.List[object]]::new()
    # Stage only packaged files on the same volume so a sharing violation can
    # restore the previous installation, including during automatic updates.
    $stage = Join-Path $root ('.ogc-uninstall-' + [guid]::NewGuid())
    try {
        [IO.Directory]::CreateDirectory($stage) | Out-Null
        $stageGuard = [UninstallDirectory]::Open($stage, $false)
        if (!$stageGuard) { throw 'Could not open staging directory' }
        try {
            foreach ($relative in $Files) {
                if ($relative -notmatch '^[^\\/:*?"<>|]+(?:/[^\\/:*?"<>|]+)*$' -or $relative.Split('/') -match '^\.{1,2}$') { throw 'Invalid package inventory' }
                $file = [IO.FileInfo]::new((Join-Path $root $relative))
                $parent = $file.Directory.FullName
                if (!$directories.ContainsKey($parent)) { $directories[$parent] = [UninstallDirectory]::Open($parent, $true) }
                if (!$directories[$parent] -or !$file.Exists -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) { continue }
                if ($file.IsReadOnly) { throw [IO.IOException]::new("Read-only program file: $($file.FullName)") }
                $staged = Join-Path $stage $moved.Count
                [IO.File]::Move($file.FullName, $staged)
                $moved.Add(@($file.FullName, $staged))
            }
        } catch {
            for ($i = $moved.Count - 1; $i -ge 0; $i--) { [IO.File]::Move($moved[$i][1], $moved[$i][0]) }
            throw
        }
        foreach ($pair in $moved) { [IO.File]::Delete($pair[1]) }
    } finally {
        if ($stageGuard) { $stageGuard.Dispose() }
        foreach ($lock in $directories.Values) { if ($lock) { $lock.Dispose() } }
        Remove-OgcEmptyDirectory $stage
        $guard.Dispose()
    }
    foreach ($parent in ($directories.Keys | Sort-Object Length -Descending)) {
        $p = [IO.DirectoryInfo]::new($parent)
        while ($p -and $p.FullName -ne $root) {
            $ancestor = [UninstallDirectory]::Open($p.Parent.FullName, $true)
            if (!$ancestor) { break }
            try {
                $check = [UninstallDirectory]::Open($p.FullName, $false)
                if ($check) { $check.Dispose(); Remove-OgcEmptyDirectory $p.FullName }
            } finally { $ancestor.Dispose() }
            $p = $p.Parent
        }
    }
}

function Invoke-OgcProgramCleanup([string]$Action, [string]$Directory, [string]$Name, [string]$Running) {
    if (!$Name -or $Name -ne [IO.Path]::GetFileName($Name) -or $Name -notlike '*.exe') { throw 'Invalid uninstaller name' }
    $parent = [IO.Directory]::GetParent($Directory)
    if (!$parent) { throw 'Invalid install directory' }
    $ancestors = [UninstallDirectory]::Open($parent.FullName, $true)
    if (!$ancestors) { throw 'Protected install directory' }
    try {
        $guard = [UninstallDirectory]::Open($Directory, $false)
        if (!$guard) { throw 'Protected install directory' }
        try {
            # Also verify _?= and custom installation destinations when the
            # registry is stale. Another Electron app can have the same DLLs.
            $installed = [IO.FileInfo]::new((Join-Path $Directory $Name))
            if (!$installed.Exists -or ($installed.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                ![UninstallDirectory]::SameFileContents($installed.FullName, $Running)) {
                throw 'Uninstaller does not match the installation'
            }
            if ($Action -eq 'Program') {
                $files = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'uninstall-files.json') -Raw -Encoding UTF8 | ConvertFrom-Json
                Remove-OgcProgram $Directory $files
            } elseif ($installed.FullName -ne [IO.Path]::GetFullPath($Running)) {
                [IO.File]::Delete($installed.FullName)
            }
        } finally { $guard.Dispose() }
        if ($Action -eq 'Finish') {
            # The verified uninstaller is already gone. A process using the
            # folder as its working directory must not force a broken retry.
            try { Remove-OgcEmptyDirectory $Directory }
            catch [IO.IOException] {
                if (($_.Exception.GetBaseException().HResult -band 0xffff) -ne 32) { throw }
            }
        }
    } finally { $ancestors.Dispose() }
}

# Dot-sourcing loads the same functions for isolated fixture tests.
if ($MyInvocation.InvocationName -ne '.') {
    if ($Mode -eq 'Data') {
        Remove-OgcUserData ([Environment]::GetFolderPath('ApplicationData')) ([Environment]::GetFolderPath('LocalApplicationData')) ([IO.Path]::GetTempPath())
    } elseif ($Mode -in 'Program','Finish') {
        Invoke-OgcProgramCleanup $Mode $InstallDirectory $UninstallerName $RunningUninstaller
    } else { throw 'Missing uninstall mode' }
}
