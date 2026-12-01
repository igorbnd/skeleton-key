// Native HEIC capability sample (Req 14.15): a 16x16 flat grey HEIC, 458 bytes (under 2 KiB), no metadata.
// Produced on macOS with: `sips -s format heic -s formatOptions 10 gray16.png --out sample.heic`, where
// gray16.png is `ffmpeg -f lavfi -i color=c=gray:s=16x16 -frames:v 1 gray16.png`.
// It is embedded here (not fetched from an app's `public/`) so the kit works without app assets and the
// probe makes no request. It becomes a same-origin blob URL for one throwaway `<img>` decode.
export const HEIC_SAMPLE_BASE64 =
  'AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAABjG1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAOxpcHJwAAAAy2lwY28AAAATY29scm5jbHgAAgACAAaAAAAADGNsbGkAywBAAAAAFGlzcGUAAAAAAAAAEAAAABAAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgIAAAAd2h2Y0MBAWAAAACwAAAAAAAe8AD8/fj4AAAPA6AAAQAXQAEMAf//AWAAAAMAsAAAAwAAAwAeLAmhAAEAIUIBAQFgAAADALAAAAMAAAMAHqCIRZy5JEpJcTcCAgYAgKIAAQARRAHAYeJMBOkRESRJEkSRKkAAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAAcAAAAAKAAAAAW1kYXQAAAAAAAAAGgAAAAYmAa3A3M8=';

export function heicSampleBytes(): Uint8Array<ArrayBuffer> {
  const bin = atob(HEIC_SAMPLE_BASE64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
