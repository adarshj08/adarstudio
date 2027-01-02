// Keep the three-pixel pitch and extend the shaft for longer labels.
export function arrowPixels(columns:number) {
  return Array.from({length:21},(_,row)=>{
    const offset=Math.abs(row-10);
    const end=offset<=5 ? columns : 12;
    const start=Math.round(offset*1.1);
    return Array.from({length:end-start},(_,col)=>
      `M${(start+col)*3} ${row*3}h2.45v2.45h-2.45Z`).join("");
  }).join("");
}

const grids=new Map([42,46,50,54,66].map(n=>[n,arrowPixels(n)]));
export function LedArrow({label,left=label==="Music"}:{label:string;left?:boolean}) {
  const columns=Math.max(42,14+4*label.length);
  const width=3*columns;

  return <svg viewBox={`0 0 ${width} 63`} aria-hidden="true" className="led-arrow">
    <path d={grids.get(columns) ?? arrowPixels(columns)} transform={left ? undefined : `translate(${width} 0) scale(-1 1)`}/>
    <text x={width/2+(left?18:-18)} y="37" textAnchor="middle">{label}</text>
  </svg>;
}
