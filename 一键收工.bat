@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"
title 家具场景工坊 - 一键收工
set "REMOTE_URL=https://github.com/runnercui/furniture-scene-studio.git"
set "GIT_NET=git -c http.sslBackend=openssl"
set "FIRST_INIT=0"

echo ============================================
echo   家具场景工坊 - 一键收工（提交并推送）
echo ============================================
echo.

where git >nul 2>&1
if errorlevel 1 (
    echo [错误] 找不到 Git。请先安装 Git for Windows。
    pause
    exit /b 1
)

if not exist ".git\HEAD" (
    echo [初始化] 当前目录还没有本地 Git 仓库，正在初始化...
    git init -b main
    if errorlevel 1 (
        echo [错误] Git 初始化失败。
        pause
        exit /b 1
    )
    set "FIRST_INIT=1"
)

git remote get-url origin >nul 2>&1
if errorlevel 1 (
    git remote add origin "%REMOTE_URL%"
    if errorlevel 1 (
        echo [错误] 远程仓库关联失败。
        pause
        exit /b 1
    )
)

echo [1/4] 正在检查远程仓库...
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

if "%HAS_REMOTE%"=="1" if "%FIRST_INIT%"=="1" (
    echo [初始化] 正在接入远程 main 历史，并保留当前目录文件...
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
)

echo [2/4] 正在暂存全部改动...
git add -A
if errorlevel 1 (
    echo [错误] 暂存改动失败。请检查 Git 状态和文件权限。
    pause
    exit /b 1
)

git diff --cached --quiet
if not errorlevel 1 (
    echo [提示] 没有需要提交的改动。
    echo.
    pause
    exit /b 0
)

echo [3/4] 请输入本次改动说明，然后回车：
set "MSG="
set /p "MSG="
if not defined MSG set "MSG=update: %date% %time%"

git commit -m "%MSG%"
if errorlevel 1 (
    echo [错误] 提交失败，未推送。本地改动仍在。
    pause
    exit /b 1
)

echo [4/4] 正在推送到远程...
%GIT_NET% push -u origin HEAD
if errorlevel 1 (
    echo.
    echo [提示] 推送失败。
    echo   - GitHub 尚未登录或没有可用的 Personal Access Token
    echo   - 远程有更新的改动，需要先运行「一键开工.bat」
    echo   - 当前账号没有该仓库的写入权限
    echo 本地提交已保存，不会丢失。
    pause
    exit /b 1
)

echo.
echo 完成！改动已推送到 GitHub。
echo.
pause
endlocal
