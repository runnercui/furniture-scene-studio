@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 家具场景工坊 - 一键开工

echo ============================================
echo   家具场景工坊 - 一键开工（拉取远程最新）
echo ============================================
echo.

REM 1. 首次使用先初始化本地仓库
if not exist ".git" (
    echo [1/4] 首次使用，正在初始化本地仓库...
    git init -b main
    if errorlevel 1 (
        echo [错误] git 初始化失败。请先确认已安装 Git。
        pause
        exit /b 1
    )
) else (
    echo [1/4] 本地仓库已存在，跳过初始化。
)

REM 2. 关联远程仓库（已关联则跳过）
git remote get-url origin >nul 2>&1
if errorlevel 1 (
    echo [2/4] 正在关联远程仓库...
    git remote add origin https://github.com/runnercui/furniture-scene-studio.git
) else (
    echo [2/4] 远程仓库已关联。
)

REM 3. 拉取远程改动；远程为空时跳过（空仓库首次推送由收工脚本完成）
echo [3/4] 正在检查远程分支...
git ls-remote --heads origin 2>nul | findstr /r "." >nul
if errorlevel 1 (
    echo        远程仓库为空，跳过拉取。首次推送请运行「一键收工.bat」。
) else (
    echo        正在拉取远程最新改动...
    git pull origin main --allow-unrelated-histories
    if errorlevel 1 (
        echo.
        echo [提示] 自动拉取未成功。可能原因：
        echo   - 远程分支名不是 main
        echo   - 本地改动与远程冲突，需要手动合并
        echo 本地文件不会被删除，请手动处理后重试。
        pause
        exit /b 1
    )
)

echo [4/4] 完成！
echo.
echo 现在可以开始干活了。改完记得运行「一键收工.bat」推送。
echo.
pause
