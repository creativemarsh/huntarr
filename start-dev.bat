@echo off
cd /d "%~dp0"

start "huntarr-backend" cmd /k "call .venv\Scripts\activate.bat && cd backend && uvicorn main:app --reload"
start "huntarr-frontend" cmd /k "cd frontend && pnpm dev"
