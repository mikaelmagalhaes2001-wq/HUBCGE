@echo off
rem Gera os dois aplicativos com o compilador que já vem no Windows (.NET Framework 4).
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
set "OPC=/nologo /target:winexe /codepage:65001 /optimize+ /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll"
if not exist "%~dp0..\APPS" mkdir "%~dp0..\APPS"
"%CSC%" %OPC% /define:EMPRESA /out:"%~dp0..\APPS\PonteSorterEmpresa.exe" "%~dp0PonteSorterApp.cs"
"%CSC%" %OPC% /out:"%~dp0..\APPS\PonteSorterCasa.exe" "%~dp0PonteSorterApp.cs"
