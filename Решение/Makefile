.PHONY: install test test-module1

# Предпочитаем PostgreSQL 18 для дампов pgAdmin из экзаменационной среды.
PG18_DIRS := /Library/PostgreSQL/18/bin /opt/homebrew/opt/postgresql@18/bin /usr/local/opt/postgresql@18/bin /usr/lib/postgresql/18/bin
PG_BINDIR = $(or $(patsubst %/initdb,%,$(firstword $(wildcard $(addsuffix /initdb,$(PG18_DIRS))))),$(shell pg_config --bindir 2>/dev/null))

install:
	@if PATH="$(PG_BINDIR):$$PATH" sh -c 'command -v initdb && command -v pg_ctl && command -v psql' >/dev/null; then \
		echo "PostgreSQL уже установлен"; \
	elif command -v brew >/dev/null; then \
		brew install postgresql@18; \
	elif command -v apt-get >/dev/null; then \
		sudo apt-get update && sudo apt-get install -y postgresql libpq-dev; \
	else \
		echo "Установите PostgreSQL с утилитами initdb, pg_ctl и psql" >&2; exit 1; \
	fi
	npm --prefix ../tests ci

test:
	PATH="$(PG_BINDIR):$$PATH" sh ../tests/run.sh

test-module1:
	PATH="$(PG_BINDIR):$$PATH" sh ../tests/run.sh module1
