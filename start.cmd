@echo off
rem Start Digital Saathi with accounts on this computer.
rem Keep this window open while you use the site.
setlocal
cd /d "%~dp0"
set PORT=4173,4180
if exist "%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe" (
  "%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe" run server.ts
) else (
  bun run server.ts
)
pause
