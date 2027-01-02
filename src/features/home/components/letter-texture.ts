// The stock is pale even in the grooves. Use dark ink as a height mask,
// then shade the recessed upper lip and the raised paper just below it.
export function impressInk(data:Uint8ClampedArray,width:number,height:number){
  const depth=new Float32Array(width*height);
  for(let i=0;i<depth.length;i++) depth[i]=Math.max(0,Math.min(1,(164-data[i*4])/114));
  const step=width+1;
  for(let y=2;y<height-2;y++){
    for(let x=2;x<width-2;x++){
      const i=y*width+x;
      const slope=.4*(depth[i-step]-depth[i+step])+.6*(depth[i-2*step]-depth[i+2*step]);
      if(!slope) continue;
      const light=slope>0 ? 39*slope : 16*slope;
      const shade=1+Math.min(0,slope)*.38*depth[i];
      for(let c=i*4;c<i*4+3;c++) data[c]=data[c]*shade+light;
    }
  }
}

export const letterLines=[
  "I made this website to test my creative skills.",
  "Feel free to explore.",
  "Have a suggestion or a message for me?",
];
export const visitor="M2 0h1v1H2zM10 0h1v1h-1zM3 1h1v1H3zM9 1h1v1H9zM3 2h7v1h2v2h1v3h-1V6h-1v2H2V6H1v2H0V5h1V3h2zM3 4v1h2V4zM8 4v1h2V4zM3 8h1v1h2v1H3zM9 8h1v2H7V9h2z";

// Preview switch for both the interactive sheets and their baked desk image.
export const letterpress=true;

export async function letterTexture(){
  if(letterpress){
    const print=new Image();
    print.src="/stationery/letterpress.webp";
    try {
      await print.decode();
      return print;
    } catch {
      // Keep the note visible even when the baked asset is unavailable.
    }
  }
  return drawLetter();
}

// Mirror the close-up typography on the desk mesh in hundredths of the page width.
async function drawLetter(){
  await document.fonts.load('600 32px "Pixelify Sans"').catch(()=>[]);
  const page=document.createElement("canvas");
  page.width=1280;
  page.height=840;
  const ctx=page.getContext("2d")!;
  ctx.scale(12.8,12.8);
  ctx.fillStyle="#faf8f0";
  ctx.fillRect(0,0,100,66);
  ctx.textBaseline="middle";
  ctx.fillStyle="#194579";
  ctx.font='600 2.62px "Pixelify Sans", monospace';
  ctx.fillText("Hello there,",10,10.7);
  ctx.font='600 4.24px "Pixelify Sans", monospace';
  ctx.fillText("I’m",10,16.3);
  ctx.fillStyle="#212b37";
  const x=10+ctx.measureText("I’m ").width;
  ctx.fillText("Adarsh Jha",x,16.3);
  ctx.fillStyle="#194579";
  ctx.fillRect(x,18.9,ctx.measureText("Adarsh Jha").width,.14);
  ctx.font='normal 2.22px "Courier New", monospace';
  letterLines.forEach((line,i)=>ctx.fillText(line,10,[26.9,30.5,37.7][i]));
  ctx.font='600 3.25px "Pixelify Sans", monospace';
  ctx.textAlign="center";
  ctx.fillText("Email me",76.4,50.15);
  ctx.fillRect(69.7,52.4,13.4,.17);
  ctx.translate(83,9);
  ctx.scale(.46,.46);
  ctx.fill(new Path2D(visitor),"evenodd");
  const scan=ctx.getImageData(0,0,page.width,page.height);
  impressInk(scan.data,page.width,page.height);
  ctx.putImageData(scan,0,0);
  return page;
}
