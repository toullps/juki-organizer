@echo off
chcp 65001 >nul
cd /d "%~dp0"
where dotnet >nul 2>nul
if errorlevel 1 goto semdotnet
dotnet --list-sdks | findstr /b "10." >nul
if errorlevel 1 goto semdotnet
echo Testando...
dotnet run --project tests\Lume.Core.Tests
if errorlevel 1 goto erro
echo Gerando o Lume.exe...
dotnet publish src\Lume.App -c Release -r win-x64 --self-contained true -o publish\Lume
if errorlevel 1 goto erro
echo.
echo Pronto: %~dp0publish\Lume\Lume.exe
start "" "%~dp0publish\Lume"
pause
exit /b 0
:semdotnet
echo Falta o SDK do .NET 10. Instale com:
echo    winget install Microsoft.DotNet.SDK.10
echo Depois feche esta janela e rode compilar.cmd de novo.
pause
exit /b 1
:erro
echo.
echo Deu erro. Copie o texto acima e envie na conversa.
pause
exit /b 1
