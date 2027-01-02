"use client";

export const COMPUTER_STARTUP_DELAY = 1000;
export const COMPUTER_SHUTDOWN_DELAY = 1200;

export function ComputerShutdownButton({ onShutdown }: { onShutdown: () => void }) {
  return <button className="computer-shutdown" onClick={onShutdown} aria-label="Shut down computer" title="Shut down computer">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 3v9M7.5 5.5a8 8 0 1 0 9 0" /></svg>
  </button>;
}

export function LedLoadingBar({label}:{label:string}){
  return <div role="status" className="led-loading">
    <span>{label}</span>
    <div className="led-track" aria-hidden="true"><div /></div>
    <span className="led-percent" aria-hidden="true" />
  </div>;
}

// The lower half of the CRT bows down slightly. Widen the phosphor
// strips near the optical center and taper their height toward the rim.
const strips=Array.from({length:50},(_,index)=>{
  const u=(index+.5)/25-1;
  const bulge=1-u*u;
  const x=250+242*u*(1+.045*bulge);
  const width=4.7+.7*bulge;
  const top=8+bulge;
  const height=17+7*bulge;
  return `M${(x-width/2).toFixed(2)} ${top.toFixed(2)}h${width.toFixed(2)}v${height.toFixed(2)}h-${width.toFixed(2)}Z`;
}).join("");

export function ComputerPowerScreen({ phase }: { phase: "starting" | "shutting-down" }) {
  const starting=phase==="starting";
  return <section className="screen-interface computer-power-screen" aria-label={starting ? "Computer starting" : "Computer shutting down"} aria-busy="true">
    <div role="status" className="crt-meter"
      style={{animationDuration:(starting?COMPUTER_STARTUP_DELAY:COMPUTER_SHUTDOWN_DELAY)*.86+"ms"}}>
      <span className="typing-sr-only">{starting?"Starting computer":"Shutting down"}</span>
      <span className="led-percent" aria-hidden="true" />
      <svg className="crt-track" viewBox="0 0 500 42" aria-hidden="true">
        <path d="M2 2 Q250 4 498 2 V31 Q250 47 2 31Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path className="crt-strips" d={strips} fill="currentColor" />
      </svg>
    </div>
  </section>;
}
