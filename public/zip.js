/* v5.5 */
// Lecture minimale d'un zip (stocké ou deflate).
export async function unzip(blob) {
  const buf = await blob.arrayBuffer();
  const v = new DataView(buf);
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Ce fichier n’est pas un zip');
  const files = new Map();
  let p = v.getUint32(end + 16, true);
  const dec = new TextDecoder();
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const skip = v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    let data = new Blob([new Uint8Array(buf, start, size)]);
    if (method === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    files.set(name, data);
    p += 46 + nameLen + skip;
  }
  return files;
}
