#!/bin/sh
set -eu

# Переходим в каталог тестов
cd "$(dirname "$0")"
# Создаём временный каталог. При выходе останавливаем сервер и удаляем каталог.
workdir=$(mktemp -d /tmp/demo-exam.XXXXXXXX)
# В CI шаги выполняются от root, а сервер PostgreSQL запускается от postgres.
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
        as_server_user pg_ctl -D "$workdir/data" -m immediate -w stop
    fi
    rm -rf "$workdir"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

# Запускаем отдельный PostgreSQL с пустой базой для этого теста.
as_server_user initdb -D "$workdir/data" -U exam -A trust -E UTF8 --no-locale > /dev/null
as_server_user pg_ctl -D "$workdir/data" -l "$workdir/server.log" \
    -o "-k $workdir -c listen_addresses=''" -w start
EXAM_POSTGRES_SOCKET="$workdir" npm test -- "$@"