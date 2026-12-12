@echo off
cd /d "%~dp0"
echo Starting SONORA local server...
start "" "http://127.0.0.1:4173"
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
