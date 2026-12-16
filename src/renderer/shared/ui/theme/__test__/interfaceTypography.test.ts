// @vitest-environment jsdom
// 中文：系统字体能力只读取家族名称，并把用户选择安全地应用为界面字体栈。
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  INTERFACE_FONT_SCALE_OPTIONS,
  listInstalledSystemFonts,
  normalizeInterfaceFontScale,
  normalizeInterfaceFontFamily,
  toInterfaceFontStack,
} from '../interfaceTypography';

afterEach(() => {
  delete (window as Window & { queryLocalFonts?: unknown }).queryLocalFonts;
});

describe('interface typography', () => {
  it('接受 90%–130% 的 5% 档位，并兼容旧三档字号', () => {
    expect(INTERFACE_FONT_SCALE_OPTIONS.map(option => option.value)).toEqual([
      90, 95, 100, 105, 110, 115, 120, 125, 130,
    ]);
    expect(normalizeInterfaceFontScale(90)).toBe(90);
    expect(normalizeInterfaceFontScale(95)).toBe(95);
    expect(normalizeInterfaceFontScale(100)).toBe(100);
    expect(normalizeInterfaceFontScale(115)).toBe(115);
    expect(normalizeInterfaceFontScale(130)).toBe(130);
    expect(normalizeInterfaceFontScale('compact')).toBe(90);
    expect(normalizeInterfaceFontScale('standard')).toBe(100);
    expect(normalizeInterfaceFontScale('large')).toBe(110);
    expect(normalizeInterfaceFontScale('huge')).toBe(100);
    expect(normalizeInterfaceFontScale(101)).toBe(100);
    expect(normalizeInterfaceFontScale(null)).toBe(100);
  });

  it('只接受非空且长度受限的字体家族名', () => {
    expect(normalizeInterfaceFontFamily('  PingFang SC  ')).toBe('PingFang SC');
    expect(normalizeInterfaceFontFamily('')).toBeNull();
    expect(normalizeInterfaceFontFamily('  \n  ')).toBeNull();
    expect(normalizeInterfaceFontFamily('A'.repeat(161))).toBeNull();
  });

  it('生成隔离的系统字体栈，不影响代码等宽字体变量', () => {
    expect(toInterfaceFontStack('Avenir Next')).toBe(
      '"Avenir Next", ui-sans-serif, system-ui, sans-serif'
    );
    expect(toInterfaceFontStack('Font "Name"')).toBe(
      '"Font \\"Name\\"", ui-sans-serif, system-ui, sans-serif'
    );
    expect(toInterfaceFontStack(null)).toBeNull();
  });

  it('只返回去重、清洗并排序后的系统字体家族名', async () => {
    const queryLocalFonts = vi.fn().mockResolvedValue([
      { family: 'PingFang SC', fullName: 'PingFang SC Regular' },
      { family: 'Avenir Next', fullName: 'Avenir Next Regular' },
      { family: 'PingFang SC', fullName: 'PingFang SC Bold' },
      { family: '  ' },
    ]);
    (window as Window & { queryLocalFonts?: unknown }).queryLocalFonts =
      queryLocalFonts;

    await expect(listInstalledSystemFonts()).resolves.toEqual([
      'Avenir Next',
      'PingFang SC',
    ]);
    expect(queryLocalFonts).toHaveBeenCalledTimes(1);
  });

  it('浏览器不支持系统字体读取时明确报错，不伪造字体列表', async () => {
    await expect(listInstalledSystemFonts()).rejects.toThrow(
      'local-font-access-unavailable'
    );
  });
});
