import { describe, expect, it } from 'vitest';
import { buildManifest, exportRelPath, findPathCollisions, sanitizeFileName } from '../src/core/export';
import { GHOST, NEWBIE } from '../src/data/enemies';

describe('导出命名', () => {
  it('清理 Windows 非法字符', () => {
    expect(sanitizeFileName('a:b*c?d"e<f>g|h/i\\j')).toBe('a_b_c_d_e_f_g_h_i_j');
  });

  it('去掉结尾的点和空格', () => {
    expect(sanitizeFileName('菜鸟...  ')).toBe('菜鸟');
  });

  it('ZIP 路径按颜色分目录、含模式与像素', () => {
    expect(exportRelPath(GHOST, { mode: 'cut', dpi: 300 })).toBe('敌人/绿/01_鬼魂_cut_378.png');
    expect(exportRelPath(NEWBIE, { mode: 'bleed', dpi: 300 })).toBe('敌人/灰/89_菜鸟_bleed_1791x1199.png');
  });

  it('重名能被检出', () => {
    const items = [{ path: 'a.png' }, { path: 'b.png' }, { path: 'a.png' }];
    expect(findPathCollisions(items)).toEqual(['a.png']);
  });
});

describe('manifest', () => {
  it('包含尺寸、模板、记录与跳过项', () => {
    const items = [
      { id: GHOST.id, number: GHOST.number, name: GHOST.name, path: '敌人/绿/01.png', warnings: [] },
    ];
    const manifest = buildManifest({ mode: 'cut', dpi: 300 }, items, [], '2026-11-25T00:00:00.000Z');
    expect(manifest.punch).toMatchObject({
      mode: 'cut',
      dpi: 300,
      size: 378,
      width: 378,
      height: 378,
      cutMm: 32,
      bleedMm: 38,
    });
    expect(manifest.template).toEqual({
      id: 'Template-Circle Tiles 1.26',
      version: 1.26,
      width: 1791,
      height: 1199,
      dpi: 300,
    });
    expect(manifest.records).toHaveLength(1);
    expect(manifest.total).toBe(1);
    expect(manifest.generatedAt).toBe('2026-11-25T00:00:00.000Z');
  });

  it('出血导出使用 1791×1199 纯敌人页', () => {
    const manifest = buildManifest({ mode: 'bleed', dpi: 300 }, []);
    expect(manifest.punch).toMatchObject({ mode: 'bleed', width: 1791, height: 1199, size: 1791, dpi: 300 });
  });
});
