export const TYPING_DURATION = 30;
export const typingPassage = "make yourself at home in this little corner of the internet. every idea begins with a single keystroke. slow down and find your rhythm. build something small, stay curious, and let your thoughts take shape. ".repeat(10);

export type TypingResult = {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  correct: number;
  errors: number;
  keystrokes: number;
  seconds: number;
};

export function getTypingResult(typed: string, attempts: number, mistakes: number, seconds: number): TypingResult {
  const correct = [...typed].filter((char, index) => char === typingPassage[index]).length;
  const minutes = seconds / 60;
  return {
    wpm: minutes > 0 ? Math.round(correct / 5 / minutes) : 0,
    rawWpm: minutes > 0 ? Math.round(attempts / 5 / minutes) : 0,
    accuracy: attempts ? Math.round((attempts - mistakes) / attempts * 100) : 100,
    correct,
    errors: mistakes,
    keystrokes: attempts,
    seconds: Math.round(seconds),
  };
}
