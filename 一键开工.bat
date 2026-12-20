@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"
title 家具场景工坊 - 一键开工
set "REMOTE_URL=https://github.com/runnercui/furniture-scene-studio.git"
set "GIT_NET=git -c http.sslBackend=openssl"
set "FIRST_INIT=0"

echo ============================================
echo   家具场景工坊 - 一键开工（同步远程）
echo ============================================
echo.

where git >nul 2>&1
if errorlevel 1 (
    echo [错误] 找不到 Git。请先安装 Git for Windows。
    pause
    exit /b 1
)

if not exist ".git\HEAD" (
    echo [1/4] 首次使用，正在初始化本地仓库...
    git init -b main
    if errorlevel 1 (
        echo [错误] Git 初始化失败。
        pause
        exit /b 1
    )
    set "FIRST_INIT=1"
) else (
    echo [1/4] 本地仓库已存在。
)

git remote get-url origin >nul 2>&1
if errorlevel 1 (
    echo [2/4] 正在关联远程仓库...
    git remote add origin "%REMOTE_URL%"
    if errorlevel 1 (
        echo [错误] 远程仓库关联失败。
        pause
        exit /b 1
    )
) else (
    echo [2/4] 远程仓库已关联。
)

echo [3/4] 正在检查远程仓库...
set "REMOTE_CHECK=%TEMP%\furniture-scene-studio-remote-%RANDOM%.txt"
%GIT_NET% ls-remote --heads origin >"%REMOTE_CHECK%" 2>&1
if errorlevel 1 (
    echo [错误] 无法访问远程仓库：%REMOTE_URL%
    type "%REMOTE_CHECK%"
    del /q "%REMOTE_CHECK%" >nul 2>&1
    echo.
    echo 请先完成 GitHub 登录或配置 Personal Access Token。
    pause
    exit /b 1
)
set "HAS_REMOTE=0"
for /f "usebackq delims=" %%R in ("%REMOTE_CHECK%") do set "HAS_REMOTE=1"
del /q "%REMOTE_CHECK%" >nul 2>&1

if "%HAS_REMOTE%"=="0" (
    echo        远程仓库为空，保留本地仓库，稍后可直接收工推送。
) else if "%FIRST_INIT%"=="1" (
    echo        正在接入远程 main 历史，并保留当前目录文件...
    %GIT_NET% fetch origin main
    if errorlevel 1 (
        echo [错误] 远程历史拉取失败。
        pause
        exit /b 1
    )
    git reset --mixed origin/main
    if errorlevel 1 (
        echo [错误] 接入远程历史失败。当前文件未删除，请保留现场后重试。
        pause
        exit /b 1
    )
    echo        已接入 origin/main，本地文件保留为待提交改动。
) else (
    set "STATUS_FILE=%TEMP%\furniture-scene-studio-status-%RANDOM%.txt"
    git status --porcelain >"%STATUS_FILE%"
    set "DIRTY=0"
    for /f "usebackq delims=" %%S in ("%STATUS_FILE%") do set "DIRTY=1"
    del /q "%STATUS_FILE%" >nul 2>&1
    if "%DIRTY%"=="1" (
        echo [提示] 当前目录有本地改动，为避免覆盖文件，本次不自动拉取。
        echo        请先运行「一键收工.bat」提交本地改动。
        pause
        exit /b 0
    )
    echo        正在拉取远程 main 最新改动...
    %GIT_NET% pull --ff-only origin main
    if errorlevel 1 (
        echo [错误] 自动同步失败。请检查分支或手动处理冲突。
        pause
        exit /b 1
    )
)

echo [4/4] 完成！
echo 现在可以开始干活了。改完请运行「一键收工.bat」。
echo.
pause
endlocal
