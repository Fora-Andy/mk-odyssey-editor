/** 2026-12-15：敌人 alpha 掩码 RLE 硬编码压缩的逐值回归。 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import attackJson from '../src/data/attack-digits.json';
import alphaJson from '../src/data/icon-alpha.json';
import { decodeAlphaRle, encodeAlphaRle } from '../src/core/alpha-rle';

const ATTACK_HASH = 'c548e56e6fbf08d2989dd71a0a41b2332255a3ed54f8e407dfa9675df06d0704';
const ALPHA_HASH = '359a20afa9da8441efa55b4a2bae29d6dd5fe30cbc0205ac05c47ad7ce6f5c17';

function attackDigest(): { count: number; bytes: number; hash: string } {
  const masks = attackJson as Record<string, Record<string, { size: number; rle: string }>>;
  const hash = createHash('sha256');
  let count = 0;
  let bytes = 0;
  for (const icon of Object.keys(masks).sort()) {
    hash.update(`icon:${icon}\n`);
    for (const value of Object.keys(masks[icon]).sort()) {
      const mask = masks[icon][value];
      const data = decodeAlphaRle(mask.rle, mask.size * mask.size);
      hash.update(`val:${value}:size:${mask.size}:bytes:${data.length}\n`);
      hash.update(Buffer.from(data));
      count += 1;
      bytes += data.length;
    }
  }
  return { count, bytes, hash: hash.digest('hex') };
}

function alphaDigest(): { count: number; bytes: number; hash: string } {
  const masks = alphaJson as Record<string, { size: number; rle: string }>;
  const hash = createHash('sha256');
  let count = 0;
  let bytes = 0;
  for (const icon of Object.keys(masks).sort()) {
    const mask = masks[icon];
    const data = decodeAlphaRle(mask.rle, mask.size * mask.size);
    hash.update(`icon:${icon}:size:${mask.size}:bytes:${data.length}\n`);
    hash.update(Buffer.from(data));
    count += 1;
    bytes += data.length;
  }
  return { count, bytes, hash: hash.digest('hex') };
}

describe('敌人 alpha RLE 紧凑编码（2026-12-15）', () => {
  it('编解码可逆，覆盖长 run 与全字节范围', () => {
    const input = new Uint8Array(4096);
    input.fill(0, 0, 300);
    input.fill(7, 300, 450);
    for (let i = 450; i < input.length; i += 1) input[i] = i % 256;
    const encoded = encodeAlphaRle(input);
    expect(decodeAlphaRle(encoded, input.length)).toEqual(input);
    expect(decodeAlphaRle(encodeAlphaRle(new Uint8Array(0)), 0)).toEqual(new Uint8Array(0));
  });

  it('80 个攻击数字掩码和 54 个图标掩码解码后与压缩前逐字节一致', () => {
    const attack = attackDigest();
    expect(attack).toEqual({
      count: 80,
      bytes: 327680,
      hash: ATTACK_HASH,
    });
    const alpha = alphaDigest();
    expect(alpha).toEqual({
      count: 54,
      bytes: 221184,
      hash: ALPHA_HASH,
    });
  });

  it('解码长度不匹配时拒绝，不生成半截掩码', () => {
    const encoded = encodeAlphaRle(new Uint8Array([1, 1, 2]));
    expect(() => decodeAlphaRle(encoded, 2)).toThrow(/exceeds expected bytes/);
    expect(() => decodeAlphaRle(encoded, 4)).toThrow(/shorter than expected/);
  });
});
