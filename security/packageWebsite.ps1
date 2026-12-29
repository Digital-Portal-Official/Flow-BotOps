$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dir = Join-Path $root 'release'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$archive = Join-Path $dir ('Flow-BotOps-Website-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.zip')
$items = @(
    'docs/Website.md','security/gateway.conf','security/flow-showcase.service',
    'backend/package.json','backend/package-lock.json','backend/build.js','backend/configureWebsite.js',
    'backend/src/server.js','backend/src/ops.js','backend/src/sampleView.js','backend/src/sample.json',
    'backend/src/config/site.js','backend/src/config/database.js','backend/src/config/redis.js','backend/src/config/permissions.js',
    'backend/src/controllers/authController.js','backend/src/middleware/authMiddleware.js','backend/src/models/User.js',
    'backend/src/routes/authRoutes.js','backend/src/routes/factor.js',
    'render.yaml','Dockerfile','.dockerignore','backend/src/services/showcaseAccount.js',
    'backend/src/services/passwordService.js','backend/src/services/tokenService.js','backend/src/services/mfaService.js',
    'backend/src/services/mfaVerification.js','backend/src/services/mfaEncryption.js',
    'frontend/Signup.jsx','frontend/signup.css','frontend/Overview.jsx','frontend/metrics.mjs',
    'frontend/Guide.jsx','frontend/guide.css','frontend/dist/product/index.html','frontend/dist/help/index.html',
    'frontend/Identity.jsx','frontend/main.jsx','frontend/theme.css','frontend/style.css',
    'frontend/dist/app.css','frontend/dist/app.js','frontend/dist/index.html','frontend/dist/Inter-LICENSE.txt'
)
$fonts = Get-ChildItem -LiteralPath (Join-Path $root 'frontend/dist') -Filter 'inter-latin-wght-normal-*.woff2' -File
if (!$fonts) { throw 'Build the frontend first' }
foreach ($font in $fonts) { $items += 'frontend/dist/' + $font.Name }
foreach ($name in $items) {
    $file=Get-Item -LiteralPath (Join-Path $root $name)
    if (!$file.Length -or $file.LinkType) {throw "Invalid package entry $name"}
}
$zip=[IO.Compression.ZipFile]::Open($archive,'Create')
try {
    foreach ($name in $items) {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $root $name),$name) | Out-Null
    }
} finally { $zip.Dispose() }
$zip=[IO.Compression.ZipFile]::OpenRead($archive)
try {
    if ($zip.Entries.Count -ne $items.Count) {throw 'Incomplete archive'}
    foreach ($entry in $zip.Entries) {
        if ($entry.FullName -notin $items -or $entry.FullName -match '(\.env|\.pem|\.key|\.xml|node_modules|worker/|routes/operations)') {throw 'Unexpected archive entry'}
    }
} finally { $zip.Dispose() }
Write-Output $archive
