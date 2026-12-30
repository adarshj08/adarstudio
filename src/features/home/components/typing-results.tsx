"use client";

import { useEffect, useRef } from "react";
import { ComputerShutdownButton } from "./computer-power";
import type { TypingResult } from "./typing-session";

export function TypingResults({ result, onRetry, onComputer, onShutdown }: { result: TypingResult; onRetry: () => void; onComputer: () => void; onShutdown: () => void }) {
  const retry = useRef<HTMLButtonElement>(null);
  useEffect(() => { retry.current?.focus({ preventScroll: true }); }, []);

  return <section className="screen-interface typing-results" aria-labelledby="results-title">
    <div className="os-menubar"><ComputerShutdownButton onShutdown={onShutdown} /><span>Typing practice</span><button onClick={onComputer} aria-label="Open computer desktop">▣</button></div>
    <div className="results-content">
      <p className="results-kicker">SESSION COMPLETE / {result.seconds} SECONDS</p>
      <h1 id="results-title">Nice rhythm.</h1>
      <div className="results-primary"><div><strong>{result.wpm}</strong><span>WORDS PER MINUTE</span></div><div><strong>{result.accuracy}<small>%</small></strong><span>ACCURACY</span></div></div>
      <dl className="results-details"><div><dt>Raw speed</dt><dd>{result.rawWpm} WPM</dd></div><div><dt>Correct characters</dt><dd>{result.correct}</dd></div><div><dt>Errors made</dt><dd>{result.errors}</dd></div><div><dt>Total keystrokes</dt><dd>{result.keystrokes}</dd></div></dl>
      <div className="results-actions"><button ref={retry} className="results-retry" onClick={onRetry}>Try again ↗</button><button className="results-computer" onClick={onComputer}>Computer ▣</button></div>

    </div>
    <div className="os-taskbar"><span>● Results saved for this round</span><span>WORKSPACE 01</span></div>
  </section>;
}
