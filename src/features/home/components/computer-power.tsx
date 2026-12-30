"use client";

export const COMPUTER_STARTUP_DELAY = 1000;
export const COMPUTER_SHUTDOWN_DELAY = 1200;

export function ComputerShutdownButton({ onShutdown }: { onShutdown: () => void }) {
  return <button className="computer-shutdown" onClick={onShutdown} aria-label="Shut down computer" title="Shut down computer">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 3v9M7.5 5.5a8 8 0 1 0 9 0" /></svg>
  </button>;
}

export function ComputerPowerScreen({ phase }: { phase: "starting" | "shutting-down" }) {
  return <section className="screen-interface computer-power-screen" aria-label={phase === "starting" ? "Computer starting" : "Computer shutting down"} aria-busy="true">
    {phase === "shutting-down" ? <div className="computer-power-status" role="status">
      <svg className="computer-power-spinner" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="19" stroke="currentColor" strokeOpacity=".18" strokeWidth="3" />
        <circle cx="24" cy="24" r="19" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray="76 44" />
      </svg>
      <p>Shutting down</p>
    </div> : <span className="typing-sr-only" role="status">Starting computer</span>}
  </section>;
}
