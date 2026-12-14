@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Dong goi ung dung ClSend Tauri v2
color 0A

echo ======================================================================
echo       CLSEND - DONG GOI WINDOWS (.EXE) KEM CHU KY CAP NHAT
echo ======================================================================
echo.

echo [1/2] Dang nap cong cu C++ (MSVC) va khoa ky so...
set PATH=C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\VC\Tools\MSVC\14.44.35207\bin\HostX64\x64;C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64;%PATH%
set LIB=C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\VC\Tools\MSVC\14.44.35207\lib\x64;C:\Program Files (x86)\Windows Kits\10\Lib\10.0.26100.0\ucrt\x64;C:\Program Files (x86)\Windows Kits\10\Lib\10.0.26100.0\um\x64;%LIB%
set INCLUDE=C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\VC\Tools\MSVC\14.44.35207\include;C:\Program Files (x86)\Windows Kits\10\Include\10.0.26100.0\ucrt;C:\Program Files (x86)\Windows Kits\10\Include\10.0.26100.0\um;C:\Program Files (x86)\Windows Kits\10\Include\10.0.26100.0\shared;%INCLUDE%
set CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER=C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\VC\Tools\MSVC\14.44.35207\bin\HostX64\x64\link.exe
set TAURI_BUNDLER_TARGETS=nsis
set TAURI_BUNDLER_WINDOWS_WEBVIEW2_INSTALL_MODE=skip
set CARGO_BUILD_JOBS=2
set TAURI_SIGNING_PRIVATE_KEY=C:\Users\Admin\.tauri\myapp.key

echo [2/2] Dang dong goi ClSend bang Tauri v2...
call npm run tauri build
if %errorlevel% neq 0 (
    color 0C
    echo.
    echo [LOI] Dong goi that bai! Hay kiem tra thong bao loi phia tren.
    goto END
)

echo.
echo ======================================================================
echo   THANH CONG! FILE SETUP.EXE VA FILE CHU KY (.SIG) DA SAN SANG!
echo ======================================================================
if exist "src-tauri\target\release\bundle\nsis" (
    start "" "%~dp0src-tauri\target\release\bundle\nsis"
)

:END
echo.
pause
