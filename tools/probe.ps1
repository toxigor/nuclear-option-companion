param(
    [switch]$Fixture,
    [switch]$ChecksOnly,
    [switch]$NetworkChecks,
    [string]$PanelPath = 'panel\dist'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    $runtime = Get-ChildItem "$env:ProgramFiles\dotnet\shared\Microsoft.NETCore.App" -Directory |
        Where-Object Name -Match '^8\.' | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
    if (!$runtime) { throw 'Requires .NET 8 runtime' }
    $refs = 'System.Private.CoreLib','System.Runtime','System.Console','System.Net.Sockets','System.Net.Primitives',
        'System.Net.WebSockets','System.Net.WebSockets.Client','System.Net.NetworkInformation','System.Collections','System.Threading','System.Threading.Thread',
        'System.Linq.Expressions','System.ComponentModel.TypeConverter','System.ObjectModel','System.Private.Uri',
        'System.Security.Cryptography','System.Memory','System.Runtime.InteropServices','Microsoft.Win32.Primitives' |
        ForEach-Object { "/reference:$($runtime.FullName)\$_.dll" }
    $stage = if ($NetworkChecks -or $ChecksOnly) { '.local\checks' } else { '.local' }
    New-Item $stage -ItemType Directory -Force | Out-Null
    # Use PowerShell 7's standalone Json.NET for the fixture. No game libraries.
    Copy-Item -LiteralPath "$PSHOME\Newtonsoft.Json.dll" -Destination "$stage\Newtonsoft.Json.dll" -Force
    $refs += "/reference:$stage\Newtonsoft.Json.dll"
    $resources = if ($NetworkChecks) {
        '/resource:panel\index.html,public/index.html'
    } elseif (!$ChecksOnly) {
        $panel = (Resolve-Path -LiteralPath $PanelPath).Path
        foreach ($file in Get-ChildItem -LiteralPath $panel -Recurse -File) {
            $rel = [IO.Path]::GetRelativePath($panel, $file.FullName).Replace('\','/')
            if ($rel -notmatch '^(index\.html|assets/[a-zA-Z0-9_.-]+\.(js|css))$') { throw "Unexpected asset: $rel" }
            "/resource:$($file.FullName),public/$rel"
        }
    }
    $sources = @(
        'bridge\PanelServer.cs','bridge\NetworkSettings.cs','bridge\EjectionMonitor.cs',
        'bridge\StartupMonitor.cs','bridge\DamageMonitor.cs','bridge\SplitBrake.cs','bridge\StallMonitor.cs',
        'tools\StallProbe.cs','tools\SplitBrakeProbe.cs','tools\DamageProbe.cs','tools\StartupProbe.cs',
        'tools\EjectionProbe.cs','tools\ServerProbe.cs','tools\NetworkProbe.cs'
    )
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /noconfig /nostdlib+ /nowarn:1701 /target:exe "/out:$stage\Probe.dll" $refs $resources $sources
    if ($LASTEXITCODE -ne 0) { throw "Probe build failed" }
    Set-Content -Encoding ascii "$stage\Probe.runtimeconfig.json" '{"runtimeOptions":{"tfm":"net8.0","framework":{"name":"Microsoft.NETCore.App","version":"8.0.0"}}}'
    if ($NetworkChecks) {
        dotnet "$stage\Probe.dll" network
        if ($LASTEXITCODE -ne 0) { throw "Network checks failed" }
    } elseif ($ChecksOnly) {
        dotnet "$stage\Probe.dll" checks
        if ($LASTEXITCODE -ne 0) { throw "Monitor checks failed" }
    } elseif ($Fixture) {
        node --experimental-strip-types tools/fixture.mjs
        if ($LASTEXITCODE -ne 0) { throw "Fixture failed" }
        dotnet .local\Probe.dll fixture
    } else { dotnet .local\Probe.dll }
} finally { Pop-Location }
