Write-Host "======================================================" -ForegroundColor Green
Write-Host "   CLSEND - DONG GOI TAURI V2 WINDOWS (.EXE SIEU NHE) " -ForegroundColor Green
Write-Host "======================================================" -ForegroundColor Green

Write-Host "[1/4] Kiem tra Node.js..." -ForegroundColor Cyan
if (!(Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[LOI] Khong tim thay Node.js! Cai tai https://nodejs.org/" -ForegroundColor Red
    Pause
    exit 1
}

Write-Host "[2/4] Kiem tra Rust/Cargo..." -ForegroundColor Cyan
if (!(Get-Command cargo -ErrorAction SilentlyContinue)) {
    $cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
    if (Test-Path (Join-Path $cargoBin "cargo.exe")) {
        $env:PATH = "$env:PATH;$cargoBin"
    } else {
        Write-Host "[LOI] Chua cai Rust! Hay chay: winget install Rustlang.Rustup" -ForegroundColor Red
        Pause
        exit 1
    }
}

Write-Host "[3/4] Dang chay npm install..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "[LOI] npm install that bai." -ForegroundColor Red
    Pause
    exit 1
}

Write-Host "[4/4] Dang build Tauri v2 (npm run tauri:build)..." -ForegroundColor Cyan
npm run tauri:build
if ($LASTEXITCODE -ne 0) {
    Write-Host "[LOI] tauri build that bai." -ForegroundColor Red
    Pause
    exit 1
}

$exePath = "src-tauri\target\release\clsend.exe"
$portableDir = "src-tauri\target\release\bundle\portable"
if (Test-Path $exePath) {
    if (!(Test-Path $portableDir)) { New-Item -ItemType Directory -Path $portableDir -Force | Out-Null }
    Copy-Item -Path $exePath -Destination (Join-Path $portableDir "ClSend-Portable.exe") -Force
}

Write-Host "======================================================" -ForegroundColor Green
Write-Host " THANH CONG! BAN PORTABLE & CAI DAT DA SAN SANG!      " -ForegroundColor Green
Write-Host "======================================================" -ForegroundColor Green
$bundleDir = "src-tauri\target\release\bundle"
if (Test-Path $bundleDir) {
    Start-Process $bundleDir
}
Pause
