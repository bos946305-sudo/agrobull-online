#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"; then
  echo 'Установите Node.js 20 или новее с https://nodejs.org и запустите ещё раз.'
  exit 1
fi
if [ ! -f node_modules/.package-lock.json ]; then
  npm ci --no-audit --no-fund
fi
echo "После проверки и запуска сервера откройте http://localhost:${PORT:-3000} в браузере. Для остановки нажмите Ctrl+C."
exec npm start
