@echo off
rem Runs the API in a Linux container, so Windows never has to load a locally built .dll.
rem Uses Podman if present, otherwise Docker. The API ends up on http://localhost:5080, same as "dotnet run".
cd /d "%~dp0"
set ENGINE=
where podman >nul 2>nul && set ENGINE=podman
if not defined ENGINE where docker >nul 2>nul && set ENGINE=docker
if not defined ENGINE (echo Neither Podman nor Docker was found. & pause & exit /b 1)
if "%ENGINE%"=="podman" podman machine start >nul 2>nul
%ENGINE% build -t tomteplan-api api || (echo Build failed. & pause & exit /b 1)
%ENGINE% run --rm -it -p 5080:8080 -e RENDER_ENABLE_FAKE=true -v tomteplan-data:/data tomteplan-api
pause
