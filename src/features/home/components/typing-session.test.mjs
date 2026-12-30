import assert from "node:assert/strict";
import test from "node:test";
import { getTypingResult, TYPING_DURATION, typingPassage } from "./typing-session.ts";

test("a fresh round has no speed or errors", () => {
  const result = getTypingResult("", 0, 0, TYPING_DURATION);
  assert.equal(result.wpm, 0);
  assert.equal(result.rawWpm, 0);
  assert.equal(result.accuracy, 100);
  assert.equal(result.correct, 0);
  assert.equal(result.seconds, 30);
});

test("speed counts correct characters using the five-character word convention", () => {
  const result = getTypingResult(typingPassage.slice(0, 100), 100, 0, 30);
  assert.equal(result.wpm, 40);
  assert.equal(result.rawWpm, 40);
  assert.equal(result.accuracy, 100);
  assert.equal(result.correct, 100);
});

test("correcting a mistake retains it in accuracy and raw keystrokes", () => {
  const result = getTypingResult(typingPassage.slice(0, 25), 40, 15, 30);
  assert.equal(result.correct, 25);
  assert.equal(result.errors, 15);
  assert.equal(result.keystrokes, 40);
  assert.equal(result.accuracy, 63);
  assert.equal(result.wpm, 10);
  assert.equal(result.rawWpm, 16);
});

test("uncorrected mistakes do not contribute to correct characters", () => {
  const result = getTypingResult("x" + typingPassage.slice(1, 100), 100, 1, 30);
  assert.equal(result.correct, 99);
  assert.equal(result.accuracy, 99);
});

test("a reset round cannot inherit a previous score and zero time cannot divide by zero", () => {
  getTypingResult(typingPassage.slice(0, 100), 100, 0, 30);
  const reset = getTypingResult("", 0, 0, 0);
  assert.equal(reset.wpm, 0);
  assert.equal(reset.rawWpm, 0);
  assert.equal(reset.keystrokes, 0);
});
