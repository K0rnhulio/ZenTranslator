$ErrorActionPreference = 'Stop'

$extRoot = Split-Path -Parent $PSScriptRoot
$distDir = Join-Path $extRoot 'dist'
$outFile = Join-Path $distDir 'zen-ultrafast-translator.xpi'

if (-not (Test-Path $distDir)) {
    New-Item -ItemType Directory -Path $distDir | Out-Null
}
if (Test-Path $outFile) {
    Remove-Item $outFile -Force
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$zip = [System.IO.Compression.ZipFile]::Open($outFile, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    $includePaths = @('manifest.json', 'icons', 'src')
    foreach ($rel in $includePaths) {
        $full = Join-Path $extRoot $rel
        if (Test-Path $full -PathType Leaf) {
            $entryName = $rel.Replace('\', '/')
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $full, $entryName, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
        } elseif (Test-Path $full -PathType Container) {
            $files = Get-ChildItem -Path $full -Recurse -File
            foreach ($f in $files) {
                $relFile = $f.FullName.Substring($extRoot.Length + 1).Replace('\', '/')
                [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $relFile, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
            }
        }
    }
} finally {
    $zip.Dispose()
}

$sizeKb = [Math]::Round((Get-Item $outFile).Length / 1024, 1)
Write-Host "Packaged $outFile ($sizeKb KB)"
