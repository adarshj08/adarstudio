// Produce standard EXT_meshopt_compression GLBs, without quantizing or
// reordering vertices. Originals stay intact for editing and regression tests.
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import sharp from "sharp";
import {MeshoptEncoder as encoder} from "meshoptimizer/encoder";
import {MeshoptDecoder as decoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";

await Promise.all([encoder.ready,decoder.ready]);
const extension="EXT_meshopt_compression";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex").slice(0,16);
const align=n=>Math.ceil(n/4)*4;
async function smallerImage(bytes){
  const source=sharp(bytes);
  const meta=await source.metadata();
  if(meta.hasProfile || meta.depth!=="uchar") return bytes;
  const webp=await source.webp({lossless:true,effort:4}).toBuffer();
  if(webp.length>=bytes.length) return bytes;
  const pixels=data=>sharp(data).ensureAlpha().raw().toBuffer();
  return (await pixels(bytes)).equals(await pixels(webp)) ? webp : bytes;
}

async function pack(bytes){
  const end=20+bytes.readUInt32LE(12);
  const g=JSON.parse(bytes.toString("utf8",20,end));
  const bin=bytes.subarray(end+8);
  const images=new Map(g.images.map(i=>[i.bufferView,i]));
  const accessors=new Map(g.accessors.map(a=>[a.bufferView,a]));
  // installCloth supplies both the color and surface of this floor. Keep
  // the original indices stable by pointing its unused slots at one tiny PNG.
  const carpet=g.materials.find(m=>m.name==="Carpet • moss fibers");
  if(carpet){
    delete carpet.normalTexture;
    delete carpet.pbrMetallicRoughness.baseColorTexture;
  }
  let offset=0,unpacked=0;
  const blocks=[], offsets=new Map();
  function append(data){
    const key=hash(data);
    if(!offsets.has(key)){
      offsets.set(key,offset);
      blocks.push(data,Buffer.alloc(align(data.length)-data.length));
      offset+=align(data.length);
    }
    return {buffer:0,byteOffset:offsets.get(key),byteLength:data.length};
  }
  for(const [index,view] of g.bufferViews.entries()){
    const start=view.byteOffset??0;
    const data=bin.subarray(start,start+view.byteLength);
    const a=accessors.get(index),image=images.get(index);
    if(image){
      if(carpet && /^Carpet-moss-(normal|color)$/.test(image.name)){
        Object.assign(view,append(await sharp({create:{width:1,height:1,channels:3,background:"white"}}).png().toBuffer()));
        continue;
      }
      const optimized=await smallerImage(data);
      if(optimized!==data) image.mimeType="image/webp";
      Object.assign(view,append(optimized));
      continue;
    }
    if(!a || data.length<1024 || view.byteStride || a.byteOffset){
      Object.assign(view,append(data));
      continue;
    }
    const count=a.count, stride=data.length/count;
    const mode=view.target===34963?"INDICES":"ATTRIBUTES";
    const encoded=encoder.encodeGltfBuffer(data,count,stride,mode);
    const check=Buffer.alloc(data.length);
    decoder.decodeGltfBuffer(check,count,stride,encoded,mode);
    if(!check.equals(data)) throw Error("Lossy mesh encoding at view "+index);
    if(encoded.length+80>=data.length){
      Object.assign(view,append(data));
      continue;
    }
    view.buffer=1;
    view.byteOffset=unpacked;
    unpacked+=align(data.length);
    view.extensions={[extension]:{...append(encoded),count,byteStride:stride,mode}};
  }
  g.buffers=[{byteLength:offset},{byteLength:unpacked,extensions:{[extension]:{fallback:true}}}];
  (g.extensionsUsed??=[]).push(extension);
  (g.extensionsRequired??=[]).push(extension);
  const json=Buffer.from(JSON.stringify(g));
  const header=Buffer.alloc(20),tail=Buffer.alloc(8);
  header.write("glTF");header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+align(json.length)+offset,8);
  header.writeUInt32LE(align(json.length),12);header.write("JSON",16);
  tail.writeUInt32LE(offset);tail.write("BIN",4);
  return Buffer.concat([header,json,Buffer.alloc(align(json.length)-json.length,32),tail,...blocks]);
}

const env={};
// Avoid invalidating the room cache when unrelated dependencies change.
const {packages}=JSON.parse(readFileSync("package-lock.json","utf8"));
const codecs=["sharp","meshoptimizer","three"].map(name=>packages["node_modules/"+name].version);
const version=hash(Buffer.concat([readFileSync(new URL(import.meta.url)),Buffer.from(codecs.join("/"))]));
// Keep the source PNG whenever a conversion would change even one channel.
const pictures={
  DIFFUSE:"workspace/room-diffuse", RAIN:"workspace/psychedelic-rain",
  WINTER:"wallpapers/winter-forest-lake-v2", WATER:"wallpapers/blue-white-water",
  DAWN:"wallpapers/mountain-cycle/dawn", DAY:"wallpapers/mountain-cycle/day",
  DUSK:"wallpapers/mountain-cycle/dusk", NIGHT:"wallpapers/mountain-cycle/night"
};
for(const [key,path] of Object.entries(pictures)){
  const bytes=readFileSync("public/"+path+".png");
  const root="/workspace/"+key.toLowerCase()+"-"+hash(bytes)+"-"+version;
  if(!existsSync("public"+root+".webp") && !existsSync("public"+root+".png")){
    const image=await smallerImage(bytes);
    writeFileSync("public"+root+(image===bytes?".png":".webp"),image);
  }
  env[key]=root+(existsSync("public"+root+".webp")?".webp":".png");
}
for(const [key,name] of Object.entries({ROOM_MODEL:"Light_On",BALLOON_MODEL:"helium-balloon",PLAYER_MODEL:"music-player"})){
  const bytes=readFileSync("public/workspace/"+name+".glb");
  const url="/workspace/"+name+"-"+hash(bytes)+"-"+version+".glb.gz";
  if(!existsSync("public"+url)) writeFileSync("public"+url,gzipSync(await pack(bytes),{level:9}));
  env[key]=url;
}
process.stdout.write(JSON.stringify(env));
