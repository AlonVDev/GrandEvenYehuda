import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GROUND_CLASSES, groundClasses } from './groundcls.ts';

test('ground classes: every cell has a known class; roads, sidewalks and lawns appear on a town tile', () => {
  const t = JSON.parse(readFileSync(new URL('../../data/chunks/c_3_0.json', import.meta.url), 'utf8'));
  const c = groundClasses(t);
  assert.equal(c.length, 256 * 256);
  const seen = new Set(c);
  for (const id of seen) assert.ok(id < GROUND_CLASSES.length);
  const name = (n: string) => GROUND_CLASSES.findIndex((x) => x.name === n);
  for (const n of ['road', 'sidewalk', 'lawn']) assert.ok(seen.has(name(n)), n);
});
