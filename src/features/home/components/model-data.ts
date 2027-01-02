// Some CDNs strip Content-Encoding from .glb.gz files. Fetch already
// decodes correctly labelled responses, so check the bytes before inflating.
export async function modelData(response: Response, onProgress?:(fraction:number)=>void) {
  if (!response.ok) throw new Error(`Model request failed (${response.status}): ${response.url}`);
  let body=response;
  if(onProgress && response.body){
    // Fetch can expose decoded bytes alongside a compressed Content-Length.
    // Read the GLB header for the decoded length, even across split chunks.
    const header=new Uint8Array(12);
    let received=0, total=0;
    body=new Response(response.body.pipeThrough(new TransformStream({
      transform(chunk:Uint8Array,controller){
        if(received<header.length){
          header.set(chunk.subarray(0,header.length-received),received);
          if(received+chunk.length>=header.length){
            total=header[0]===0x1f && header[1]===0x8b
              ? Number(response.headers.get("Content-Length"))
              : new DataView(header.buffer).getUint32(8,true);
          }
        }
        received+=chunk.length;
        if(total>0) onProgress(Math.min(1,received/total));
        controller.enqueue(chunk);
      }
    })));
  }
  const data = await body.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return data;
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}
