@echo off
title Hub CGE - sorter no site (este computador)
rem Use no computador onde voce abre o site (casa ou empresa), com o Tailscale ligado (PonteSorterCasa).
rem Nada muda na maquina da empresa: o sorter continua chegando pelo Tailscale em http://10.1.164.9.
rem O site fala com http://127.0.0.1:8790 (este PC) e este programa repassa ao sorter.
cd /d "%~dp0"
where node 1>NUL 2>NUL || (echo Node.js nao encontrado. Instale com: winget install OpenJS.NodeJS.LTS & pause & exit /b 1)
:loop
node ponte-site.mjs
echo Parou. Reiniciando em 5 segundos... (feche a janela para encerrar)
timeout /t 5 1>NUL
goto loop
