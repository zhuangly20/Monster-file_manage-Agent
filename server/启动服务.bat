@echo off
chcp 65001 >nul
title 文件整理助手 - 后端服务

echo ========================================
echo    文件整理助手 - 后端服务启动器
echo ========================================
echo.

cd /d "%~dp0"

echo [1/3] 正在安装依赖...
npm install
if %errorlevel% neq 0 (
    echo.
    echo [错误] 依赖安装失败！
    pause
    exit /b 1
)

echo.
echo [2/3] 检查环境配置...
if not exist ".env" (
    echo [警告] .env 文件不存在，正在创建...
    copy .env.example .env
    echo.
    echo [重要] 请编辑 .env 文件，填入你的 OpenAI API Key！
    echo 路径: %~dp0.env
    echo.
    notepad .env
)

echo.
echo [3/3] 启动服务...
echo.
echo ========================================
echo    服务地址: http://localhost:3001
echo ========================================
echo.
echo 按 Ctrl+C 可以停止服务
echo.

npm run dev
