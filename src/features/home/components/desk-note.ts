import * as THREE from "three";

const jokes = [
  ["My keyboard needs", "a break. I gave it", "some space."],
  ["I told my mouse", "a joke. It finally", "clicked."],
  ["My chair has a", "new job. It’s in", "rotation."],
  ["I lost my Escape", "key. Now I can’t", "get away."],
  ["I tried to quit", "my desk job. The", "chair pulled me in."],
  ["My computer’s cold.", "Someone left the", "Windows open."],
  ["I asked the clock", "for a second. It", "gave me a hand."],
  ["My files got into", "a fight. Now they’re", "in separate folders."],
];

export function deskNote(root: THREE.Object3D) {
  const paper = root.getObjectByName("Paper note • creased and tattered") as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  const original = paper.material.map!;
  const source = original.image as HTMLImageElement;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  // Reuse the blank margin of the original paper and keep its woven normal map.
  for (let row=0;row<8;row++) {
    ctx.drawImage(source,0,0,source.width,source.height/8,0,row*128,1024,128);
  }
  const blank = ctx.getImageData(0,0,1024,1024);
  const ink = new THREE.CanvasTexture(canvas);
  ink.flipY = false;
  ink.colorSpace = THREE.SRGBColorSpace;
  ink.anisotropy = original.anisotropy;
  paper.material.map = ink;
  original.dispose();
  let index = 0;
  let active = false;
  const font = '76px "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive';
  ctx.font = font;
  const startWidth = ctx.measureText("Start").width;
  let nextSong = "";
  function firstBullet() {
    if (!nextSong) return jokes[index];
    const lines = ["Next song"];
    let remaining = nextSong;
    while (remaining && lines.length<4) {
      let end = remaining.length;
      while (end>1 && ctx.measureText(remaining.slice(0,end)).width>830) end--;
      if (end<remaining.length) {
        const space = remaining.lastIndexOf(" ",end);
        if (space>0) end = space;
      }
      lines.push(remaining.slice(0,end));
      remaining = remaining.slice(end).trimStart();
    }
    if (remaining) lines[3] += "…";
    return lines;
  }
  function draw() {
    ctx.putImageData(blank,0,0);
    ctx.fillStyle = "#281e19";
    for (const y of [186,686]) {
      ctx.beginPath();
      ctx.arc(75,y,16,0,Math.PI*2);
      ctx.fill();
    }
    firstBullet().forEach((line,i)=>ctx.fillText(line,126,210+i*104,835));
    ctx.fillText("typing test",154+startWidth,710,775-startWidth);
    ctx.fillText("or press any key",126,824,825);
    ctx.strokeStyle = ctx.fillStyle = active ? "#00812e" : "#281e19";
    ctx.fillText("Start",126,710);
    ctx.lineWidth = active ? 10 : 5;
    ctx.beginPath();
    ctx.moveTo(125,732);
    ctx.lineTo(128+startWidth,726);
    ctx.stroke();
    ink.needsUpdate = true;
  }
  draw();
  // Map the ink rectangle to the note's local X/Z plane, then to the live view.
  const corners = [116,146+startWidth].flatMap(x=>[624,750].map(y=>
    new THREE.Vector3((x/1024-.5)*.18,.002,(y/1024-.5)*.195).applyMatrix4(paper.matrixWorld)));
  return {
    update(button:HTMLButtonElement|null,arrived:boolean,next="") {
      const hovered = !!button?.matches(":hover, :focus-visible");
      if (arrived) index = (index+1)%jokes.length;
      if (arrived || hovered !== active || nextSong!==next) {
        nextSong = next;
        active = hovered;
        draw();
      }
      return ink.version;
    },
    project(button:HTMLButtonElement,camera:THREE.Camera,width:number,height:number) {
      const bounds = new THREE.Box2();
      for (const corner of corners) {
        const p = corner.clone().project(camera);
        bounds.expandByPoint(new THREE.Vector2((p.x+1)*width/2,(1-p.y)*height/2));
      }
      const center = bounds.getCenter(new THREE.Vector2());
      const size = bounds.getSize(new THREE.Vector2());
      Object.assign(button.style,{left:center.x+"px",top:center.y+"px",
        width:Math.max(26,size.x)+"px",height:Math.max(22,size.y)+"px"});
      button.setAttribute("aria-description",nextSong ? "Next song "+nextSong : jokes[index].join(" "));
    },
  };
}
