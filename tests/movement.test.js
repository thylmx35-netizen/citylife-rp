import test from 'node:test';
import assert from 'node:assert/strict';
import { getCameraRelativeMove } from '../src/game/movement.js';

const near = (actual, expected, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} should be near ${expected}`);

test('default camera orientation: W/S and A/D are correct', () => {
  const w = getCameraRelativeMove(1, 0, 0);
  const s = getCameraRelativeMove(-1, 0, 0);
  const a = getCameraRelativeMove(0, -1, 0);
  const d = getCameraRelativeMove(0, 1, 0);
  near(w.x, 0); near(w.z, -1);
  near(s.x, 0); near(s.z, 1);
  near(a.x, -1); near(a.z, 0);
  near(d.x, 1); near(d.z, 0);
});

test('movement rotates with the camera yaw', () => {
  const w = getCameraRelativeMove(1, 0, Math.PI / 2);
  const a = getCameraRelativeMove(0, -1, Math.PI / 2);
  const d = getCameraRelativeMove(0, 1, Math.PI / 2);
  near(w.x, -1); near(w.z, 0);
  near(a.x, 0); near(a.z, 1);
  near(d.x, 0); near(d.z, -1);
});

test('diagonal movement is normalized to the same maximum speed', () => {
  const diagonal = getCameraRelativeMove(1, 1, 0);
  near(Math.hypot(diagonal.x, diagonal.z), 1);
  near(diagonal.x, Math.SQRT1_2);
  near(diagonal.z, -Math.SQRT1_2);
});

test('no input produces no movement', () => {
  assert.deepEqual(getCameraRelativeMove(0, 0, 1.23), { x: 0, z: 0, length: 0 });
});
