@echo off
title Ponte do sorter para o site (Hub CGE)
cd /d "%~dp0"
where node 1>NUL 2>NUL || (echo Node.js nao encontrado. Instale com: winget install OpenJS.NodeJS.LTS & pause & exit /b 1)
set TS="%ProgramFiles%\Tailscale\tailscale.exe"
if exist %TS% %TS% serve --bg 8790 1>NUL 2>NUL
:loop
node ponte-site.mjs
echo A ponte parou. Reiniciando em 5 segundos... (feche a janela para encerrar)
timeout /t 5 1>NUL
goto loop
