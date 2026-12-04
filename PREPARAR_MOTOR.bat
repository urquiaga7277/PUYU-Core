@echo off
setlocal
cd /d "%~dp0"
echo Preparacion local del motor Garua para PUYU. No modifica Garua global.
echo Se necesita internet solo si faltan dependencias de Python.
python -m venv --system-site-packages .venv-puyu
if errorlevel 1 goto fail
".venv-puyu\Scripts\python.exe" -m pip install "beautifulsoup4>=4.12.3" "zendriver>=0.15.3" "pydantic>=2.13.4" "rich>=15.0.0" "requests>=2.34.2" "packaging>=24.0,<27"
if errorlevel 1 goto fail
set "PYTHONPATH=%CD%\third_party\garua_engine\src"
".venv-puyu\Scripts\python.exe" -B -c "import garua.scraping.scraper; from garua.settings import VERSION; print('Motor local:', VERSION)"
if errorlevel 1 goto fail
echo Motor preparado. Ejecuta INICIAR_PUYU.bat.
pause
exit /b 0
:fail
echo No se pudo preparar el motor. No se cambio Garua global. Conserva el mensaje para diagnostico.
pause
exit /b 1
