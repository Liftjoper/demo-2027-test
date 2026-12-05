import { statSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { loadSolution, tables } from './postgres.js';

test.describe('Модуль 1. База данных', () => {
  test('1. В решении есть ER-диаграмма', () => {
    expect(statSync(new URL('../../Решение/erd.pdf', import.meta.url), { throwIfNoEntry: false })?.isFile(), 'Ожидается файл erd.pdf').toBe(true);
  });

  test('2. database.sql загружается в пустую базу и создаёт таблицы', () => {
    const query = loadSolution();
    expect(tables(query).length, 'Дамп должен создать хотя бы одну таблицу').toBeGreaterThan(0);
  });

  test('3. Таблицы содержат данные из файлов импорта', async () => {
    const query = loadSolution();
    const available = tables(query);
    const samples = [
      {
        name: 'products', counts: [31],
        values: ['Кроссовки детские «Звёздочка» экокожа',
          'Кроссовки детские «Звёздочка» экокожа. Производитель: ООО «Малыш-Спорт», г. Смоленск'],
      },
      { name: 'users', counts: [20], values: ['Иванов', 'isivanov'] },
      { name: 'orders', counts: [10, 30], values: ['1', '2026-04-02'] },
    ];

    for (const { name, counts, values } of samples) {
      await test.step(name, () => {
        const candidates = available.filter(table => table.name === name);
        const observations = [];
        const matches = candidates.some(table => {
          const rows = JSON.parse(query(`SELECT coalesce(json_agg(r), '[]') FROM ${table.qualified} AS r`));
          const found = rows.some(row => {
            // В выгрузке Excel дата заказа встречается также в формате M/D/YY.
            const fields = Object.values(row).map(value =>
              name === 'orders' && value === '4/2/26' ? '2026-04-02' : String(value)
            );
            return values.every(value => fields.includes(value));
          });
          observations.push(`${table.qualified}: строк ${rows.length}, контрольная запись ${found ? 'найдена' : 'отсутствует'}`);
          return counts.includes(rows.length) && found;
        });
        expect.soft(matches, `${name}: ожидается ${counts.join(' или ')} строк и запись ${values.join(' · ')}. ${observations.join('; ') || 'Таблица отсутствует'}`).toBe(true);
      });
    }
  });
});
