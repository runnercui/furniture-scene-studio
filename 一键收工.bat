@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 家具场景工坊 - 一键收工

echo ============================================
echo   家具场景工坊 - 一键收工（提交并推送）
echo ============================================
echo.

REM 1. 确认是 git 仓库
git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
    echo [错误] 当前目录还不是 git 仓库。
    echo 请先运行「一键开工.bat」初始化。
    pause
    exit /b 1
)

REM 2. 暂存全部改动
echo [1/4] 正在暂存改动...
git add -A

REM 3. 检查是否有可提交的改动
git diff --cached --quiet
if not errorlevel 1 (
    echo [提示] 没有需要提交的改动，直接结束。
    echo.
    pause
    exit /b 0
)

REM 4. 输入提交说明
echo [2/4] 请输入本次改动说明，然后回车：
set "MSG="
set /p "MSG="
if not defined MSG set "MSG=update: %date% %time%"

echo [3/4] 正在提交...
git commit -m "%MSG%"
if errorlevel 1 (
    echo [错误] 提交失败，未推送。本地改动仍在。
    pause
    exit /b 1
)

REM 5. 推送（首次推送建立 main 分支的 upstream）
echo [4/4] 正在推送到远程...
git push -u origin main
if errorlevel 1 (
    echo.
    echo [提示] 推送失败。常见原因：
    echo   - 远程有更新的改动：先运行「一键开工.bat」拉取合并
    echo   - 网络或 GitHub 认证问题
    echo 本地提交已保存，不会丢失。处理后再运行本脚本即可。
    pause
    exit /b 1
)

echo.
echo 完成！改动已推送到 GitHub。
echo.
pause
