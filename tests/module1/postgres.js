import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

function sql(database, input) {
  const args = ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', database];
  const socket = process.env.EXAM_POSTGRES_SOCKET;
  if (!socket) throw new Error('Для запуска на временной базе выполните make test-module1');
  return execFileSync('psql', ['-h', socket, '-U', 'exam', ...args], {
    input, encoding: 'utf8',
  }).trim();
}

// Каждый тест получает собственную базу внутри временного сервера.
export function loadSolution() {
  const dump = readFileSync(new URL('../../Решение/database.sql', import.meta.url), 'utf8');
  const database = 'exam_' + randomUUID().replaceAll('-', '');
  sql('postgres', 'CREATE DATABASE ' + database);
  sql(database, dump);
  return query => sql(database, query);
}

export function tables(query) {
  return JSON.parse(query(`
    SELECT coalesce(json_agg(json_build_object(
      'name', table_name, 'qualified', format('%I.%I', table_schema, table_name)
    )), '[]')
    FROM information_schema.tables
    WHERE table_type = 'BASE TABLE'
      AND table_schema NOT IN ('pg_catalog', 'information_schema')
  `));
}
