@echo off
title Sincronizar o Painel CGE com o GitHub
rem Deixe esta janela aberta: tudo que mudar na pasta do Painel CGE sobe sozinho para o GitHub (ramo local/painelcge).
rem Primeira vez: aparece o login do GitHub no navegador. Para abrir sozinho com o Windows: SINCRONIZAR-GIT.cmd instalar
cd /d "%~dp0"
if /i "%~1"=="instalar" (powershell -NoProfile -ExecutionPolicy Bypass -File "sync-local.ps1" -Instalar & pause & exit /b)
if /i "%~1"=="remover" (powershell -NoProfile -ExecutionPolicy Bypass -File "sync-local.ps1" -Remover & pause & exit /b)
powershell -NoProfile -ExecutionPolicy Bypass -File "sync-local.ps1"
echo.
pause
