import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadImage } from '@napi-rs/canvas';
import { ICONS, SECT_IDS } from '../src/core/icons';
import { resolveBottomProfile } from '../src/types/enemy/bottom-profiles';
import { iconLabel } from '../src/ui/i18n';

const root = path.resolve('.');
const assetPath = (id: string) => path.join(root, 'public/assets', ICONS[id].asset);

describe('2026-11-29 宗派标记更新', () => {
  it('选项顺序固定为 元素/黑暗/虚空议会/天启/？，？最后', () => {
    expect(SECT_IDS).toEqual([
      'sect.element',
      'sect.dark',
      'sect.council',
      'sect.apocalypse',
      'sect.unknown',
    ]);
    expect(SECT_IDS[SECT_IDS.length - 1]).toBe('sect.unknown');
  });

  it('五个宗派都有图标、中文标签和英文标签', () => {
    expect(ICONS['sect.element'].label).toBe('元素之力');
    expect(ICONS['sect.dark'].label).toBe('黑暗远征军');
    expect(ICONS['sect.council'].label).toBe('虚空议会');
    expect(ICONS['sect.apocalypse'].label).toBe('天启');
    expect(ICONS['sect.unknown'].label).toBe('？');
    expect(iconLabel(ICONS['sect.council'], 'en')).toBe('Void Council');
    expect(iconLabel(ICONS['sect.apocalypse'], 'en')).toBe('Apocalypse');
    expect(iconLabel(ICONS['sect.unknown'], 'en')).toBe('Unknown');
    for (const id of SECT_IDS) {
      expect(fs.existsSync(assetPath(id)), id).toBe(true);
    }
  });

  it('虚空议会不再复用 ? 图标，？有独立资源', () => {
    const council = fs.readFileSync(assetPath('sect.council'));
    const unknown = fs.readFileSync(assetPath('sect.unknown'));
    expect(council.equals(unknown)).toBe(false);
    expect(ICONS['sect.council'].asset).toBe('enemy/icons/sect_council.png');
    expect(ICONS['sect.unknown'].asset).toBe('enemy/icons/sect_unknown.png');
  });

  it('新增天启/？在底部派系与声誉伴生布局中可解析', async () => {
    const expected: Record<string, [number, number]> = {
      'sect.apocalypse': [256, 256],
      'sect.unknown': [256, 171],
    };
    for (const id of ['sect.apocalypse', 'sect.unknown']) {
      const profile = resolveBottomProfile(['renown', 'reputation', 'sect'], 0, 1, id);
      expect(profile, id).toBeDefined();
      expect(profile?.placements?.sect, id).toBeDefined();
      const image = await loadImage(assetPath(id));
      expect([image.width, image.height], id).toEqual(expected[id]);
    }
  });
});
