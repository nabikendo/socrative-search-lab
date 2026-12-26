import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockPlace, clockValue, dayKey, describe, monthDays, parseValue } from '../src/lib/date-field.js';

test('valor do campo: aceita data com ou sem hora e recusa o que não existe', () => {
  assert.deepEqual([dayKey(parseValue('2026-12-26T09:05').day), parseValue('2026-12-26T09:05').hour, parseValue('2026-12-26T09:05').minute], ['2026-12-26', 9, 5]);
  assert.equal(parseValue('2026-12-26').hour, null);
  assert.equal(dayKey(parseValue('2028-02-29').day), '2028-02-29');
  for (const wrong of ['', null, '2026-02-29', '2026-13-01', '2026-12-26T24:00', '2026-12-26T10:60', '26/12/2026']) assert.equal(parseValue(wrong), null, String(wrong));
});

test('texto do botão em português', () => {
  assert.equal(describe('2026-12-26T09:05'), 'sáb., 26 de dez. de 2026, 09:05');
  assert.equal(describe('2027-05-02'), 'dom., 2 de mai. de 2027');
  assert.equal(describe(''), '');
});

test('semanas do mês começam no domingo e estão completas', () => {
  for (let month = 0; month < 24; month++) {
    const cells = monthDays(2027, month);
    assert.equal(cells.length % 7, 0);
    cells.forEach((date, index) => { if (date) assert.equal(date.getDay(), index % 7); });
    assert.deepEqual(cells.filter(Boolean).map((date) => date.getDate()), Array.from({ length: new Date(2027, month + 1, 0).getDate() }, (_, i) => i + 1));
  }
});

test('relógio: tocar em cima de cada número escolhe esse número', () => {
  for (const [mode, total] of [['hour', 24], ['minute', 60]]) for (let value = 0; value < total; value++) {
    const { turn, inner } = clockPlace(value, mode);
    const reach = mode === 'hour' && inner ? 0.51 : 0.83; // onde o CSS desenha cada anel
    const angle = turn * 2 * Math.PI;
    assert.equal(clockValue(Math.sin(angle) * reach, -Math.cos(angle) * reach, mode), value, `${mode} ${value}`);
  }
});
