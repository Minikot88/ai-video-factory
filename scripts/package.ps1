$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dist = Join-Path $root 'dist'
[void](New-Item -Path $dist -ItemType Directory -Force)
$stage = Join-Path $dist ('build-' + [guid]::NewGuid().ToString('N'))
$bundle = Join-Path $stage 'ai-video-factory'
[void](New-Item -Path $bundle -ItemType Directory)
try {
    foreach ($name in @('SKILL.md','README.md','CHANGELOG.md','LICENSE','THIRD_PARTY_NOTICES.md',
        '.env.example','.gitignore','config.json','package.json','package-lock.json',
        'core','docs','schemas','scripts','templates','tests')) {
        Copy-Item -LiteralPath (Join-Path $root $name) -Destination $bundle -Recurse
    }
    $files = Get-ChildItem -LiteralPath $bundle -Recurse -Force -File | Sort-Object FullName
    $manifest = foreach ($file in $files) {
        if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked file in release bundle" }
        $relative = [IO.Path]::GetRelativePath($bundle, $file.FullName).Replace('\','/')
        $sum = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        "$sum  $relative"
    }
    $manifest | Set-Content -LiteralPath (Join-Path $bundle 'SHA256SUMS') -Encoding utf8
    $candidate = Join-Path $stage 'ai-video-factory.zip'
    tar.exe -a -cf $candidate -C $stage ai-video-factory
    if ($LASTEXITCODE -ne 0) { throw "ZIP creation failed" }
    $target = Join-Path $dist 'ai-video-factory.zip'
    [IO.File]::Move($candidate, $target, $true)
    $file = Get-Item -LiteralPath $target
    [pscustomobject]@{path=$file.FullName; bytes=$file.Length; sha256=(Get-FileHash -LiteralPath $target).Hash} | ConvertTo-Json
} finally {
    $resolved = (Resolve-Path -LiteralPath $stage).Path
    if ([IO.Path]::GetDirectoryName($resolved) -ne $dist) { throw "Unsafe temporary release path" }
    Remove-Item -LiteralPath $resolved -Recurse -Force
}
