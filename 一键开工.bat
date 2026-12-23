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

if not exist ".git\HEAD" goto :init_repo
echo [1/4] 本地仓库已存在。
goto :check_remote

:init_repo
echo [1/4] 首次使用，正在初始化本地仓库...
git init -b main
if errorlevel 1 (
    echo [错误] Git 初始化失败。
    pause
    exit /b 1
)
set "FIRST_INIT=1"

:check_remote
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
set "REMOTE_CHECK=%TEMP%\furniture-scene-studio-remote-%RANDOM%-%RANDOM%.txt"
%GIT_NET% ls-remote --heads origin >"%REMOTE_CHECK%" 2>&1
if errorlevel 1 (
    echo [错误] 无法访问远程仓库。请检查网络、GitHub 登录或仓库权限。
    type "%REMOTE_CHECK%"
    del /q "%REMOTE_CHECK%" >nul 2>&1
    pause
    exit /b 1
)
set "HAS_REMOTE=0"
for /f "usebackq delims=" %%R in ("%REMOTE_CHECK%") do set "HAS_REMOTE=1"
del /q "%REMOTE_CHECK%" >nul 2>&1

if "%HAS_REMOTE%"=="0" goto :empty_remote
if "%FIRST_INIT%"=="1" goto :first_init_sync

set "STATUS_FILE=%TEMP%\furniture-scene-studio-status-%RANDOM%-%RANDOM%.txt"
git status --porcelain >"%STATUS_FILE%"
set "DIRTY=0"
for /f "usebackq delims=" %%S in ("%STATUS_FILE%") do set "DIRTY=1"
del /q "%STATUS_FILE%" >nul 2>&1
if "%DIRTY%"=="1" goto :dirty_tree

echo        工作区干净，正在同步远程 main（必要时自动 rebase 本地未推送提交）...
%GIT_NET% pull --rebase origin main
if errorlevel 1 goto :pull_failed
goto :done

:dirty_tree
echo [提示] 当前目录有未提交改动，为避免覆盖或冲突，本次未拉取远程：
git status --short
echo        请先运行「一键收工.bat」提交并推送本地改动，再回来运行开工。
pause
exit /b 0

:first_init_sync
echo        正在接入远程 main 历史，并保留当前目录文件...
%GIT_NET% fetch origin main
if errorlevel 1 goto :pull_failed
git reset --mixed origin/main
if errorlevel 1 (
    echo [错误] 接入远程历史失败。当前文件未删除，请保留现场后重试。
    pause
    exit /b 1
)
echo        已接入 origin/main，本地文件保留为待提交改动。
goto :done

:empty_remote
echo [4/4] 远程仓库为空或尚无分支，保留本地仓库，完成后可直接收工推送。
echo        现在可以开始干活了。
pause
exit /b 0

:pull_failed
echo.
echo [错误] 同步失败。本地提交和文件都已保留，没有强制覆盖。
echo        若是合并冲突，请让 WorkBuddy 或人工解决冲突后继续 rebase；
echo        若要放弃本次 rebase 回到拉取前，可执行 git rebase --abort。
pause
exit /b 1

:done
echo [4/4] 完成！当前提交：
git log -1 --oneline
echo 现在可以开始干活了。改完请运行「一键收工.bat」，收工后确认无未推送提交。
echo.
pause
endlocal
