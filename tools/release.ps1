#Requires -Version 5.1
[CmdletBinding(DefaultParameterSetName='DryRun')]
param(
    [Parameter(Mandatory,ParameterSetName='Prepare')][switch]$Prepare,
    [Parameter(Mandatory,ParameterSetName='Publish')][switch]$Publish,
    [Parameter(ParameterSetName='DryRun')][switch]$DryRun,
    [Parameter(Mandatory,ParameterSetName='Verify')][switch]$Verify,
    [Parameter(Mandatory,ParameterSetName='CheckCatalog')][switch]$CheckCatalog,
    [Parameter(ParameterSetName='Publish')][switch]$RetryStore,
    [Parameter(Mandatory,ParameterSetName='Configure')][switch]$ConfigureThunderstore,
    [Parameter(ParameterSetName='Publish')][switch]$Archive,
    [Parameter(ParameterSetName='Prepare')][string]$GameDir=$env:NUCLEAR_OPTION_DIR,
    [Parameter(ParameterSetName='Prepare')][string]$BepInExDir,
    [Parameter(ParameterSetName='Prepare')][string]$Profile='Default',
    [Parameter(ParameterSetName='Prepare')][string]$Pnpm='pnpm',
    [Parameter(ParameterSetName='DryRun')]
    [Parameter(Mandatory,ParameterSetName='Prepare')]
    [Parameter(Mandatory,ParameterSetName='Publish')]
    [Parameter(Mandatory,ParameterSetName='Verify')]
    [Parameter(Mandatory,ParameterSetName='CheckCatalog')]
    [string]$Version
)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
if ($PSCmdlet.ParameterSetName -ne 'DryRun' -and !($Prepare -or $Publish -or $Verify -or $CheckCatalog -or $ConfigureThunderstore)) {
    throw 'Specify an enabled release action.'
}
if ($PSCmdlet.ParameterSetName -eq 'Configure') {
    if ($PSVersionTable.PSEdition -eq 'Core' -and !$IsWindows) { throw 'Local token storage requires Windows.' }
    $value=Read-Host 'Thunderstore service token for ToxIgor' -AsSecureString
    if (!$value.Length) { throw 'Empty token' }
    try {
        $dir=New-Item -ItemType Directory -Path (Join-Path $env:LOCALAPPDATA 'NuclearOptionCompanion') -Force
        ConvertFrom-SecureString $value | Set-Content -LiteralPath (Join-Path $dir 'ToxIgor.dpapi') -Encoding ascii
    } finally { $value.Dispose() }
    Write-Host 'Saved for the current Windows user. No upload performed.'
    return
}
function Find-CompanionGame {
    $steam=(Get-ItemProperty -LiteralPath 'HKCU:/Software/Valve/Steam' -ErrorAction SilentlyContinue).SteamPath
    if (!$steam) { return }
    $libraries=Get-Content -LiteralPath (Join-Path $steam 'steamapps/libraryfolders.vdf') -Raw
    foreach ($match in [regex]::Matches($libraries,'(?m)^\s*"path"\s*"([^"]+)"')) {
        $base=$match.Groups[1].Value.Replace('\\','\')
        $manifest=Join-Path $base 'steamapps/appmanifest_2168680.acf'
        if (Test-Path -LiteralPath $manifest) {
            $dir=[regex]::Match((Get-Content -LiteralPath $manifest -Raw),'"installdir"\s*"([^"]+)"').Groups[1].Value
            $game=Join-Path $base "steamapps/common/$dir"
            if (Test-Path -LiteralPath (Join-Path $game 'NuclearOption_Data/Managed/Assembly-CSharp.dll')) { return $game }
        }
    }
}
$originalPath=$env:Path
Push-Location $root
try {
    # The token prompt and offline checks run natively in Windows PowerShell.
    # Only the build and publisher need the PowerShell 7 child process.
    if ($Prepare -or $Publish) {
        $pathFile=Join-Path $root '.local/release-paths.txt'
        if (Test-Path -LiteralPath $pathFile) {
            foreach ($dir in (Get-Content -LiteralPath $pathFile -Encoding UTF8)) {
                if ([IO.Path]::IsPathRooted($dir) -and (Test-Path -LiteralPath $dir -PathType Container)) {
                    $env:Path += [IO.Path]::PathSeparator + $dir
                }
            }
        }
        $pwsh=Get-Command pwsh.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if (!$pwsh -or $pwsh.Version -lt [version]'7.2') {
            throw 'PowerShell 7.2+ (pwsh.exe) is required for build and upload. See BUILDING.md.'
        }
    }
    $options=@($PSCmdlet.ParameterSetName)
    if ($Version) { $options+=@('--version',$Version) }
    if ($RetryStore) { $options+='--retry-store' }
    if ($Archive) { $options+='--archive' }
    if ($Prepare) {
        if (!$GameDir) { $GameDir=Find-CompanionGame }
        if (!$GameDir) { throw 'Set NUCLEAR_OPTION_DIR or pass -GameDir.' }
        $options+=@('--game', $GameDir, '--profile', $Profile, '--pnpm', $Pnpm)
        if ($BepInExDir) { $options+=@('--bepinex',$BepInExDir) }
    }
    & python -I -B -X utf8 tools/release.py @options
    if ($LASTEXITCODE -ne 0) { throw "Release $($PSCmdlet.ParameterSetName) failed." }
} finally {
    $env:Path=$originalPath
    Pop-Location
}
