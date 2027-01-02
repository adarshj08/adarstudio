// Rasterize the interface once on departure. The 3D glass composites this
// transparent layer over the animated wallpaper, including during re-entry.
export async function desktopImprint(source:HTMLElement){
  const clone=source.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("canvas,.rain-wallpaper").forEach(element=>element.remove());
  const values=source.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>("input,textarea");
  clone.querySelectorAll("input,textarea").forEach((field,i)=>{
    if(field instanceof HTMLTextAreaElement) field.textContent=values[i].value;
    else field.setAttribute("value",values[i].value);
  });
  const photos=source.querySelectorAll("img");
  clone.querySelectorAll("img").forEach((img,i)=>{
    const photo=photos[i];
    img.removeAttribute("srcset");
    img.removeAttribute("src");
    if(!photo.naturalWidth || new URL(photo.src).origin!==location.origin) return;
    const canvas=document.createElement("canvas");
    canvas.width=Math.min(640,photo.naturalWidth);
    canvas.height=Math.round(canvas.width*photo.naturalHeight/photo.naturalWidth);
    canvas.getContext("2d")!.drawImage(photo,0,0,canvas.width,canvas.height);
    img.src=canvas.toDataURL();
  });
  const wrapper=document.createElement("div");
  wrapper.style.cssText="width:100%;height:100%;container-type:inline-size";
  const style=document.createElement("style");
  const rules=[];
  for(const sheet of document.styleSheets){
    if(sheet.href && new URL(sheet.href).origin!==location.origin) continue;
    for(const rule of sheet.cssRules){
      if(rule instanceof CSSStyleRule && !rule.cssText.includes("url(")) rules.push(rule.cssText);
    }
  }
  style.textContent=rules.join("\n")+"\n.mac-desktop-area{background:transparent!important} *{animation:none!important}";
  wrapper.append(style,clone);
  const markup=new XMLSerializer().serializeToString(wrapper);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><foreignObject width="800" height="600">${markup}</foreignObject></svg>`;
  const image=new Image();
  image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
  await image.decode();
  // Isolate browser restrictions on foreignObject from the WebGL texture.
  const layer=document.createElement("canvas");
  layer.width=800;
  layer.height=600;
  const ctx=layer.getContext("2d")!;
  ctx.drawImage(image,0,0);
  ctx.getImageData(0,0,1,1);
  return layer;
}
