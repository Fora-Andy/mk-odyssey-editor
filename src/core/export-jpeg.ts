/**
 * 导出格式：JPEG（300 DPI）+ 正反面配对。
 *
 * 作者定的规则（2026-12-02）：
 *  - 所有导出图片写死为 JPG，不再输出 PNG；
 *  - 每张卡/每个 token 都有正反两面，导出时成对出现；
 *  - 数量 N 的条目导出 N 份，编号顺序连续、不区分副本；
 *  - 分辨率固定 300 DPI（写入 JFIF 密度，绝大多数排版/印刷软件会按它识别）。
 */

export const EXPORT_DPI = 300;
/** 高清但不至于让 ZIP 爆炸；canvas 的 JPEG 编码是 libjpeg 级质量 */
export const JPEG_QUALITY = 0.95;

function readU16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function writeU16(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >> 8) & 0xff;
  bytes[offset + 1] = value & 0xff;
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

/** canvas 生成的 JPEG 已带 JFIF APP0；这里把密度字段改成 300 DPI。 */
function hasJfifApp0(bytes: Uint8Array): boolean {
  return (
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    bytes[6] === 0x4a && // J
    bytes[7] === 0x46 && // F
    bytes[8] === 0x49 && // I
    bytes[9] === 0x46 && // F
    bytes[10] === 0x00
  );
}

const JFIF_APP0 = Uint8Array.from([
  0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
]);

export function withJpegDpiBytes(input: Uint8Array, dpi: number = EXPORT_DPI): Uint8Array {
  if (!isJpeg(input)) return input;
  if (hasJfifApp0(input)) {
    const out = input.slice();
    out[13] = 1; // 单位：dpi
    writeU16(out, 14, dpi);
    writeU16(out, 16, dpi);
    return out;
  }
  // 没有 JFIF 段时补一个（放在 SOI 之后）
  const out = new Uint8Array(input.length + JFIF_APP0.length);
  out.set(input.subarray(0, 2), 0);
  const app0 = JFIF_APP0.slice();
  writeU16(app0, 14, dpi);
  writeU16(app0, 16, dpi);
  out.set(app0, 2);
  out.set(input.subarray(2), 2 + JFIF_APP0.length);
  return out;
}

export function readJpegDpiBytes(input: Uint8Array): number | undefined {
  if (!isJpeg(input) || !hasJfifApp0(input)) return undefined;
  const units = input[13];
  const density = readU16(input, 14);
  if (units === 1) return density;
  if (units === 2) return Math.round(density * 2.54);
  return undefined;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const block = 0x8000;
  for (let i = 0; i < bytes.length; i += block) {
    binary += String.fromCharCode(...bytes.subarray(i, i + block));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

const JPEG_PREFIX = 'data:image/jpeg;base64,';

export function withJpegDpiDataUrl(dataUrl: string, dpi: number = EXPORT_DPI): string {
  if (!dataUrl.startsWith(JPEG_PREFIX)) return dataUrl;
  return JPEG_PREFIX + bytesToBase64(withJpegDpiBytes(base64ToBytes(dataUrl.slice(JPEG_PREFIX.length)), dpi));
}

export function readJpegDpiDataUrl(dataUrl: string): number | undefined {
  if (!dataUrl.startsWith(JPEG_PREFIX)) return undefined;
  return readJpegDpiBytes(base64ToBytes(dataUrl.slice(JPEG_PREFIX.length)));
}

/** 画布 → 带 300 DPI 的 JPEG dataUrl（导出统一走这个） */
export function canvasToJpegDataUrl(
  canvas: { toDataURL: (...args: any[]) => string },
  quality: number = JPEG_QUALITY,
  dpi: number = EXPORT_DPI,
): string {
  return withJpegDpiDataUrl(canvas.toDataURL('image/jpeg', quality), dpi);
}

/** 从 dataUrl 取出可写进 ZIP 的二进制函数（base64） */
export function dataUrlBase64(dataUrl: string): string {
  const index = dataUrl.indexOf(',');
  return index >= 0 ? dataUrl.slice(index + 1) : dataUrl;
}
