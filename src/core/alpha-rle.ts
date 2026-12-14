/**
 * 2026-12-15：攻击数字 / 图标 alpha 掩码的紧凑 RLE 编码。
 *
 * 编码：每次「一个字节的值 + 一个无符号 LEB128 连续长度」，再整体 base64。
 * 解码结果与原始 alpha 字节逐一相等；比逐字节 base64 降低原始 JSON 体积，
 * 但 gzip 后可能略增（base64 本身已很易压缩）。
 */

function invalid(message: string): never {
  throw new Error(`Invalid alpha RLE: ${message}`);
}

export function encodeAlphaRle(alpha: Uint8Array): string {
  const bytes: number[] = [];
  let index = 0;
  while (index < alpha.length) {
    const value = alpha[index];
    let run = 1;
    while (index + run < alpha.length && alpha[index + run] === value) run += 1;
    bytes.push(value);
    let remaining = run;
    while (remaining >= 0x80) {
      bytes.push((remaining & 0x7f) | 0x80);
      remaining = Math.floor(remaining / 128);
    }
    bytes.push(remaining);
    index += run;
  }
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x2000) {
    binary += String.fromCharCode(...bytes.slice(offset, offset + 0x2000));
  }
  return btoa(binary);
}

export function decodeAlphaRle(encoded: string, expectedBytes: number): Uint8Array {
  if (!Number.isSafeInteger(expectedBytes) || expectedBytes < 0) {
    invalid(`invalid expected byte count ${expectedBytes}`);
  }
  let binary: string;
  try {
    binary = atob(encoded);
  } catch {
    invalid('invalid base64');
  }
  const input = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) input[i] = binary.charCodeAt(i);

  const output = new Uint8Array(expectedBytes);
  let inputIndex = 0;
  let outputIndex = 0;
  while (inputIndex < input.length) {
    if (inputIndex + 1 > input.length) invalid('truncated run header');
    const value = input[inputIndex];
    inputIndex += 1;
    let run = 0;
    let shift = 0;
    for (;;) {
      if (inputIndex >= input.length) invalid('truncated run length');
      const byte = input[inputIndex];
      inputIndex += 1;
      run += (byte & 0x7f) * 2 ** shift;
      if ((byte & 0x80) === 0) break;
      shift += 7;
      if (shift > 21) invalid('run length too large');
    }
    if (run <= 0) invalid('zero run length');
    if (outputIndex + run > expectedBytes) invalid('decoded data exceeds expected bytes');
    output.fill(value, outputIndex, outputIndex + run);
    outputIndex += run;
  }
  if (outputIndex !== expectedBytes) invalid('decoded data is shorter than expected');
  return output;
}
