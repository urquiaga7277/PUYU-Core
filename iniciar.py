"""Start PUYU using a verified, reusable local Python environment."""
import os
import subprocess
import sys
import venv
from pathlib import Path
import conector

ROOT = Path(__file__).resolve().parent
REQ = ['beautifulsoup4>=4.12.3', 'zendriver>=0.15.3', 'pydantic>=2.13.4', 'rich>=15.0.0', 'requests>=2.34.2', 'packaging>=24.0,<27']

def main():
    cache = Path(os.environ.get('LOCALAPPDATA') or Path.home() / '.local' / 'share') / 'PUYU' / ('motor-py%d%d' % sys.version_info[:2])
    cached = cache / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    def ready(exe):
        if not Path(exe).is_file():
            return False
        try:
            check = subprocess.run([str(exe), '-B', '-c', 'import conector; print(conector.motor_command()[0])'], cwd=ROOT, capture_output=True, text=True, timeout=90)
            if check.returncode == 0:
                actual = check.stdout.strip().splitlines()[-1]
                if Path(actual).is_file():
                    return actual
        except (OSError, subprocess.SubprocessError, IndexError):
            pass
        return False
    print('PUYU: comprobando motor existente...', flush=True)
    python = ready(sys.executable) or ready(cached)
    if not python:
        print('Primera preparacion o dependencias faltantes. Se reutilizara este entorno en futuras versiones.', flush=True)
        if not cached.is_file():
            cache.parent.mkdir(parents=True, exist_ok=True)
            venv.EnvBuilder(with_pip=True, system_site_packages=True).create(cache)
        subprocess.run([str(cached), '-m', 'pip', 'install', '--disable-pip-version-check', *REQ], check=True)
        python = ready(cached)
        if not python:
            subprocess.run([str(cached), '-B', '-c', 'import conector; print(conector.motor_command())'], cwd=ROOT, check=True)
            raise RuntimeError('El motor no supero la comprobacion.')
    print('Motor disponible. No se requieren actualizaciones.', flush=True)
    return subprocess.call([python, '-B', str(ROOT / 'conector.py'), '--open'], cwd=ROOT)

if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
        print('No se pudo iniciar PUYU:', exc, file=sys.stderr)
        sys.exit(1)
