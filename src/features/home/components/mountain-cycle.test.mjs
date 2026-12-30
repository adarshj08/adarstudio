import assert from "node:assert/strict";
import test from "node:test";
import { mountainPhase, renderMountainCycle } from "./mountain-cycle.ts";

test("mountain lighting holds each source and loops continuously from night to dawn", () => {
  for (let phase = 0; phase < 4; phase++) {
    assert.deepEqual(mountainPhase(phase * 18), { current: phase, next: (phase + 1) % 4, mix: 0 });
    assert.equal(mountainPhase(phase * 18 + 6).mix, 0);
    assert.ok(mountainPhase(phase * 18 + 17.999).mix > .999);
  }
  assert.deepEqual(mountainPhase(72), mountainPhase(0));
});

test("unanimated held frames reproduce provided pixels and midpoint colors interpolate", () => {
  const frames = [20, 100, 180, 0].map(value => new Uint8ClampedArray([value, value + 10, value + 20, 255]));
  const output = new Uint8ClampedArray(4);
  for (let phase = 0; phase < 4; phase++) {
    renderMountainCycle(frames, new Uint8Array(1), output, 1, 1, phase * 18, false);
    assert.deepEqual(output, frames[phase]);
  }
  renderMountainCycle(frames, new Uint8Array(1), output, 1, 1, 12.5, false);
  assert.deepEqual([...output], [60, 70, 80, 255]);
});

test("water effects do not move or recolor terrain outside the animation mask", () => {
  const frames = Array.from({ length: 4 }, () => new Uint8ClampedArray([20, 40, 60, 255, 80, 100, 120, 255]));
  const output = new Uint8ClampedArray(8);
  renderMountainCycle(frames, new Uint8Array([0, 1]), output, 2, 1, 2, true);
  assert.deepEqual([...output.slice(0, 4)], [...frames[0].slice(0, 4)]);
  assert.notDeepEqual([...output.slice(4)], [...frames[0].slice(4)]);
  assert.equal(output[7], 255);
});
