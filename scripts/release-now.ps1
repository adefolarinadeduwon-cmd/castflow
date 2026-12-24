# One-command CastFlow release pipeline (developer automation only).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/release-now.ps1 -Version 0.3.3 -Notes "Fixes ..."
param(
  [Parameter(Mandatory = $true)][string]$Version,
  [Parameter(Mandatory = $true)][string]$Notes,
  [switch]$SkipInstall,
  [switch]$SkipBuild
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $root

function Step($msg) { Write-Host "==> $msg" }

Step "Typecheck and build web receiver"
npx tsc
npm run build

Step "Set packaged desktop version to $Version"
$pkgPath = Join-Path $root "desktop\electron\package.json"
$raw = [IO.File]::ReadAllText($pkgPath)
$raw = [regex]::Replace($raw, '"version"\s*:\s*"[^"]+"', '"version": "' + $Version + '"')
[IO.File]::WriteAllText($pkgPath, $raw, (New-Object System.Text.UTF8Encoding($false)))

Step "Stop running CastFlow instances"
Get-Process CastFlow -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1
$exe = Join-Path $root "release-assets\CastFlow-Setup-$Version.exe"
if (-not $SkipBuild) {
  Remove-Item (Join-Path $root "release-assets\win-unpacked"), (Join-Path $root "release-assets\win-unpacked.tmp") -Recurse -Force -ErrorAction SilentlyContinue
  Step "Stage receiver and build Windows installer"
  node scripts/stage-electron.mjs
  Push-Location (Join-Path $root "desktop\electron")
  try {
    $attempt = 0
    do {
      $attempt++
      if ($attempt % 2 -eq 1) {
        Remove-Item (Join-Path $root "release-assets\win-unpacked"), (Join-Path $root "release-assets\win-unpacked.tmp") -Recurse -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
      }
      npm run dist
      if (Test-Path $exe) { break }
      Write-Host "Packaging hit a transient file lock; retrying ($attempt/6)..."
      Start-Sleep -Seconds 10
    } while ($attempt -lt 6)
  } finally { Pop-Location }
}
if (-not (Test-Path $exe)) { throw "Installer missing: $exe" }

Step "Verify installer (clean install in staging dir)"
$stage = Join-Path $env:TEMP "castflow-release-check"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force $stage | Out-Null
Start-Process $exe -ArgumentList "/S", "/D=$stage" -Wait
Remove-Item (Join-Path $env:USERPROFILE ".castflow\app-runtime") -Recurse -Force -ErrorAction SilentlyContinue
$env:CASTFLOW_HOST = "127.0.0.1"
$proc = Start-Process (Join-Path $stage "CastFlow.exe") -PassThru
Start-Sleep -Seconds 13
$proc.Refresh()
$alive = -not $proc.HasExited
$children = Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $proc.Id }
$pids = @($proc.Id) + @($children.ProcessId)
$ports = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $pids -contains $_.OwningProcess } | Select-Object -ExpandProperty LocalPort -Unique
$ok = $false
foreach ($port in $ports) {
  $code = curl.exe -k -s -o NUL -w "%{http_code}" --max-time 5 "https://127.0.0.1:$port/"
  if ($code -eq "200") { $ok = $true; break }
}
$title = $proc.MainWindowTitle
taskkill /PID $proc.Id /T /F 2>&1 | Out-Null
Remove-Item Env:\CASTFLOW_HOST
if (-not ($alive -and $ok -and $title -match "CastFlow")) {
  throw "Installed app smoke test failed (alive=$alive http=$ok title=$title)"
}
Step "Smoke test passed: $title / HTTPS 200"

if (-not $SkipInstall) {
  Step "Install latest CastFlow on this PC"
  Get-Process CastFlow -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  $installDir = Join-Path $env:LOCALAPPDATA "Programs\CastFlow"
  Start-Process $exe -ArgumentList "/S", "/D=$installDir" -Wait
  Start-Process (Join-Path $installDir "CastFlow.exe") | Out-Null
  Step "Installed and launched from $installDir"
}

Step "Commit and push"
git add -A
git commit -qm "Release $Version"
git push

Step "Create GitHub release v$Version"
$sum = (Get-FileHash $exe -Algorithm SHA256).Hash.ToLower() + "  " + (Split-Path $exe -Leaf)
$sumFile = Join-Path $root "release-assets\SHA256SUMS-$Version.txt"
$sum | Set-Content $sumFile -Encoding ascii
$tag = "v$Version"
$oldPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$null = gh release view $tag 2>$null
$ErrorActionPreference = $oldPref
if ($LASTEXITCODE -eq 0) {
  gh release upload $tag $exe $sumFile --clobber
} else {
  gh release create $tag $exe $sumFile --title "CastFlow $Version" --notes $Notes
}
Step "Done: https://github.com/adefolarinadeduwon-cmd/castflow/releases/tag/$tag"
