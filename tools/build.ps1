param(
    [Parameter(Mandatory)][string]$GameDir,
    [string]$Profile = 'Default',
    [string]$BepInExDir,
    [string]$Pnpm = 'pnpm'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$managed = Join-Path $GameDir 'NuclearOption_Data\Managed'
if (!$BepInExDir) {
    $BepInExDir = Join-Path $env:APPDATA "Thunderstore Mod Manager\DataFolder\NuclearOption\profiles\$Profile\BepInEx"
}
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$refs = @('mscorlib','System','System.Core','netstandard','UnityEngine','UnityEngine.CoreModule',
    'UnityEngine.PhysicsModule','UnityEngine.ImageConversionModule','UnityEngine.UI','UnityEngine.UIModule',
    'Mirage','Mirage.SocketLayer','Newtonsoft.Json','Assembly-CSharp') |
    ForEach-Object { (Resolve-Path -LiteralPath "$managed\$_.dll").Path }
$refs += (Resolve-Path -LiteralPath "$BepInExDir\core\BepInEx.dll").Path

Push-Location $root
try {
    if ($Pnpm.EndsWith('.cjs')) { & node $Pnpm --dir panel run build }
    else { & $Pnpm --dir panel run build }
    if ($LASTEXITCODE -ne 0) { throw "Panel build failed" }
    & node tools/preview.mjs
    if ($LASTEXITCODE -ne 0) { throw "Offline preview failed" }

    $manifest = Get-Content package\manifest.json -Raw | ConvertFrom-Json
    $version = $manifest.version_number
    $stage = New-Item -ItemType Directory -Force -Path "dist\$version"
    $bin = New-Item -ItemType Directory -Force -Path "$stage\plugins"
    $name = $manifest.name
    $out = "$bin\$name.dll"
    $source = "using System.Reflection; [assembly: AssemblyVersion(""$version.0"")] internal static class BuildInfo { public const string Version = ""$version""; }"
    Set-Content -LiteralPath "$stage\BuildInfo.cs" -Value $source -Encoding ASCII
    $resources = foreach ($file in Get-ChildItem panel\dist -File -Recurse) {
        $rel = $file.FullName.Substring("$root\panel\dist\".Length).Replace('\','/')
        if ($rel -notmatch '^(index\.html|assets/[a-zA-Z0-9_.-]+\.(js|css))$') { throw "Unexpected asset: $rel" }
        "/resource:$($file.FullName),public/$rel"
    }
    $references = $refs | ForEach-Object { "/reference:$_" }
    $sources = (Get-ChildItem bridge\*.cs).FullName
    & $compiler /nologo /noconfig /nostdlib+ /target:library /optimize+ /warn:4 /nowarn:1701 "/out:$out" $references $resources $sources "$stage\BuildInfo.cs"
    if ($LASTEXITCODE -ne 0) { throw "Bridge compilation failed" }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = "$root\dist\$name-$version.zip"
    $stream = [IO.File]::Create($zip)
    try {
        $archive = New-Object IO.Compression.ZipArchive($stream, [IO.Compression.ZipArchiveMode]::Create)
        try {
            foreach ($file in 'manifest.json','README.md','icon.png') {
                [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,"$root\package\$file",$file)
            }
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$out,"plugins/$name.dll")
        } finally { $archive.Dispose() }
    } finally { $stream.Dispose() }
    Write-Host "Built $zip"
} finally { Pop-Location }
