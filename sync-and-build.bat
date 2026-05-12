@echo off
chcp 65001 >nul
echo ===================================
echo   Obsidian → Blog 同步 + 构建
echo ===================================
echo.

echo [1/3] 从 Vault 同步笔记...
node scripts/sync.js
if %errorlevel% neq 0 (
    echo ❌ 同步失败！
    pause
    exit /b %errorlevel%
)
echo.

echo [2/3] 构建 Quartz 网站...
npx quartz build
if %errorlevel% neq 0 (
    echo ❌ 构建失败！
    pause
    exit /b %errorlevel%
)
echo.

echo [3/3] ✅ 完成！
echo.
echo 本地预览：npx quartz build --serve
echo 部署到 GitHub：git add . ^&^& git commit -m "update" ^&^& git push
echo.
pause
