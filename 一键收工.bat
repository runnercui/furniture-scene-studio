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

if not exist ".git\HEAD" goto :init_repo
goto :check_remote

:init_repo
echo [初始化] 当前目录还没有本地 Git 仓库，正在初始化...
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
    git remote add origin "%REMOTE_URL%"
    if errorlevel 1 (
        echo [错误] 远程仓库关联失败。
        pause
        exit /b 1
    )
)

echo [1/5] 正在检查远程仓库...
set "REMOTE_CHECK=%TEMP%\furniture-scene-studio-remote-%RANDOM%-%RANDOM%.txt"
%GIT_NET% ls-remote --heads origin >"%REMOTE_CHECK%" 2>&1
if errorlevel 1 (
    echo [错误] 无法访问远程仓库，尚未暂存或提交本地文件。
    type "%REMOTE_CHECK%"
    del /q "%REMOTE_CHECK%" >nul 2>&1
    echo        请检查网络、GitHub 登录或仓库写权限后再试。
    pause
    exit /b 1
)
set "HAS_REMOTE=0"
for /f "usebackq delims=" %%R in ("%REMOTE_CHECK%") do set "HAS_REMOTE=1"
del /q "%REMOTE_CHECK%" >nul 2>&1

if not "%HAS_REMOTE%"=="1" goto :stage_changes
if not "%FIRST_INIT%"=="1" goto :stage_changes

echo [初始化] 正在接入远程 main 历史，并保留当前目录文件...
%GIT_NET% fetch origin main
if errorlevel 1 goto :sync_failed
git reset --mixed origin/main
if errorlevel 1 (
    echo [错误] 接入远程历史失败。本地文件未删除，请保留现场后重试。
    pause
    exit /b 1
)

:stage_changes
if exist ".git\rebase-merge" goto :rebase_in_progress
if exist ".git\rebase-apply" goto :rebase_in_progress
echo [2/5] 正在暂存全部改动（不含 .gitignore 已忽略文件）...
git add -A
if errorlevel 1 (
    echo [错误] 暂存改动失败。请检查 Git 状态和文件权限。
    pause
    exit /b 1
)

git diff --cached --quiet
if errorlevel 1 goto :commit_changes
echo [提示] 没有新的待提交改动，继续检查是否有未推送提交并同步远程...
goto :sync_before_push

:commit_changes
echo [3/5] 请输入本次改动说明，然后回车：
set "MSG="
set /p "MSG="
if not defined MSG set "MSG=update: %date% %time%"
git commit -m "%MSG%"
if errorlevel 1 (
    echo [错误] 提交失败，未推送。本地改动仍在工作区。
    pause
    exit /b 1
)

:sync_before_push
if "%HAS_REMOTE%"=="0" goto :push_now

echo [4/5] 正在拉取远程最新状态并变基本地提交（git pull --rebase）...
%GIT_NET% fetch origin main
if errorlevel 1 goto :sync_failed
%GIT_NET% pull --rebase origin main
if errorlevel 1 goto :sync_failed

:push_now
echo [5/5] 正在推送到远程...
%GIT_NET% push -u origin HEAD:main
if errorlevel 1 (
    echo.
    echo [提示] 推送未完成，本地提交已安全保留。
    echo        若是刚才有其他人同时推送，请再运行一次「一键收工.bat」自动先 rebase 再推。
    echo        若是权限问题，请检查 GitHub 登录账号是否有该仓库写权限。
    pause
    exit /b 1
)

echo.
echo 完成！已推送。正在做闭环确认...
git status --short
git log origin/main..HEAD --oneline
echo 上方 status / 未推送提交列表若均为空，即代表本地干净且全部提交已同步到 GitHub。
pause
endlocal
exit /b 0

:rebase_in_progress
echo [提示] 检测到上次尚未完成的 git rebase。为避免把冲突现场误提交为新 commit，本脚本已停止。
echo        请先解决冲突并执行 git rebase --continue，或执行 git rebase --abort 取消后再运行收工。
pause
exit /b 1

:sync_failed
echo.
echo [错误] 同步远程失败（本地提交未丢失，尚未强推覆盖）。
echo        若处于 rebase 冲突中，可让 WorkBuddy 协助解决后 git rebase --continue；
echo        若要取消本次 rebase 回到执行前，可执行 git rebase --abort。
echo        若只是网络中断，网络恢复后重新运行本脚本即可继续推送未推送提交。
pause
exit /b 1
