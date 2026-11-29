/**
 * PNG 300 DPI 元数据。
 *
 * Canvas 的 PNG 默认没有 pHYs，很多软件会按 72 DPI 解读；卡片/冲压/模板导出必须写入 300 DPI。
 * 这里直接操作 PNG chunk：在 IHDR 之后插入 pHYs（像素/米，unit=1）。
 */

export const PNG_DPI = 300;
/** 300 DPI = 300 / 0.0254 = 11811.02 像素/米（四舍五入） */
export const PNG_PIXELS_PER_METER = Math.round(PNG_DPI / 0.0254);

const SIG = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u32(value: number): Uint8Array {
  return Uint8Array.from([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]);
}

function readU32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function ascii(type: string): Uint8Array {
  return Uint8Array.from([...type].map((c) => c.charCodeAt(0)));
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = ascii(type);
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  const out = new Uint8Array(4 + body.length + 4);
  out.set(u32(data.length), 0);
  out.set(body, 4);
  out.set(u32(crc32(body)), 4 + body.length);
  return out;
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIG.every((b, i) => bytes[i] === b);
}

/** 给 PNG 字节写入 pHYs（默认 300 DPI），已有 pHYs 会被替换。 */
export function withPngDpiBytes(input: Uint8Array, dpi: number = PNG_DPI): Uint8Array {
  if (!isPng(input)) return input;
  const ppm = Math.round(dpi / 0.0254);
  const physData = new Uint8Array(9);
  physData.set(u32(ppm), 0);
  physData.set(u32(ppm), 4);
  physData[8] = 1; // 单位：米
  const phys = chunk('pHYs', physData);

  const parts: Uint8Array[] = [SIG];
  let offset = 8;
  let inserted = false;
  while (offset + 12 <= input.length) {
    const length = readU32(input, offset);
    const type = String.fromCharCode(...input.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    if (end > input.length) break;
    if (type !== 'pHYs') {
      parts.push(input.subarray(offset, end));
      if (type === 'IHDR' && !inserted) {
        parts.push(phys);
        inserted = true;
      }
    }
    offset = end;
  }
  if (!inserted) parts.push(phys);
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let write = 0;
  for (const part of parts) {
    out.set(part, write);
    write += part.length;
  }
  return out;
}

/** 从 PNG 字节读 pHYs；没有返回 undefined。 */
export function readPngDpiBytes(input: Uint8Array): number | undefined {
  if (!isPng(input)) return undefined;
  let offset = 8;
  while (offset + 12 <= input.length) {
    const length = readU32(input, offset);
    const type = String.fromCharCode(...input.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    if (type === 'pHYs' && length >= 9) {
      const ppm = readU32(input, dataStart);
      const unit = input[dataStart + 8];
      if (unit === 1) return Math.round(ppm * 0.0254);
      return undefined;
    }
    offset = dataStart + length + 4;
  }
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

const PNG_DATA_PREFIX = 'data:image/png;base64,';

export function withPngDpiDataUrl(dataUrl: string, dpi: number = PNG_DPI): string {
  if (!dataUrl.startsWith(PNG_DATA_PREFIX)) return dataUrl;
  const bytes = base64ToBytes(dataUrl.slice(PNG_DATA_PREFIX.length));
  return PNG_DATA_PREFIX + bytesToBase64(withPngDpiBytes(bytes, dpi));
}

export function readPngDpiDataUrl(dataUrl: string): number | undefined {
  if (!dataUrl.startsWith(PNG_DATA_PREFIX)) return undefined;
  return readPngDpiBytes(base64ToBytes(dataUrl.slice(PNG_DATA_PREFIX.length)));
}
