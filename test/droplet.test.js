import test from 'node:test';
import assert from 'node:assert/strict';
import { nearest, follow } from '../src/lib/droplet.js';

const boxes = [0, 70, 140, 210, 280].map((left) => ({ left, width: 70 }));

test('a gota escolhe a aba com o centro mais perto do dedo', () => {
  assert.equal(nearest(boxes, 10), 0);
  assert.equal(nearest(boxes, 176), 2);
  assert.equal(nearest(boxes, 900), 4);
  assert.equal(nearest([], 10), -1);
});

test('a gota acompanha o dedo sem sair da barra', () => {
  assert.equal(follow(boxes, 175, 70), 140);
  assert.equal(follow(boxes, -40, 70), 0);
  assert.equal(follow(boxes, 999, 70), 280);
});
