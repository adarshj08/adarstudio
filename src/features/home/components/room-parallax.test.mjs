import assert from "node:assert/strict";
import test from "node:test";
import { parallaxAxis } from "./room-parallax.ts";

test("pointer entry, exit and a long frame ease smoothly without overshoot", () => {
  const ease = parallaxAxis();
  const first = ease(1,1/60);
  assert.ok(first>0 && first<.01);
  let last = first;
  for (let i=0;i<90;i++) {
    const next = ease(1,1/60);
    assert.ok(next>=last && next<=1);
    last=next;
  }
  assert.equal(last,1);
  last = ease(0,10);
  assert.ok(last>.93 && last<1);
  for (let i=0;i<90;i++) {
    const next = ease(0,1/60);
    assert.ok(next<=last && next>=0);
    last=next;
  }
  assert.equal(last,0);
  assert.equal(ease(-1,1/30,true),0);
});

test("parallax travel is consistent across refresh rates", () => {
  const sample = fps => {
    const ease = parallaxAxis();
    let position = 0;
    for(let i=0;i<fps/2;i++) position = ease(-1,1/fps);
    return position;
  };
  assert.ok(Math.abs(sample(30)-sample(144))<1e-8);
});
