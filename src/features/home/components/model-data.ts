// Some CDNs strip Content-Encoding from .glb.gz files. Fetch already
// decodes correctly labelled responses, so check the bytes before inflating.
export async function modelData(response: Response) {
  if (!response.ok) throw new Error(`Model request failed (${response.status}): ${response.url}`);
  const data = await response.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return data;
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}
