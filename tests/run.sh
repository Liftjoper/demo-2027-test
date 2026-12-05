#!/bin/sh
set -eu

# Прописываем пути к PostgreSQL для Node.js (чтобы он нашел psql)
export PATH="/c/Program Files/PostgreSQL/19/bin:/c/Program Files/nodejs:$PATH"

# А для Bash используем прямые пути к утилитам, чтобы обойти проблему с пробелами
INITDB="/c/Program Files/PostgreSQL/19/bin/initdb.exe"
PGCTL="/c/Program Files/PostgreSQL/19/bin/pg_ctl.exe"

# Переходим в каталог тестов
cd "$(dirname "$0")"

# Создаём временный каталог.
workdir=$(mktemp -d /tmp/demo-exam.XXXXXXXX)

if [ "$(id -u)" = 0 ]; then
    chown postgres "$workdir"
fi

as_server_user() {
    if [ "$(id -u)" = 0 ]; then
        runuser -u postgres -- "$@"
    else
        "$@"
    fi
}

cleanup() {
    if [ -f "$workdir/data/postmaster.pid" ]; then
        as_server_user "$PGCTL" -D "$workdir/data" -m immediate -w stop
    fi
    rm -rf "$workdir"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

echo "Запуск initdb..."
as_server_user "$INITDB" -D "$workdir/data" -U exam -A trust -E UTF8 --no-locale > /dev/null

echo "Запуск сервера..."
as_server_user "$PGCTL" -D "$workdir/data" -l "$workdir/server.log" \
    -o "-k $workdir -c listen_addresses=''" -w start

echo "Запуск тестов..."
EXAM_POSTGRES_SOCKET="$workdir" npm test -- "$@"