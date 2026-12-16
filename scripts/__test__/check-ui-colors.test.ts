// 配色守卫契约：检测真实消费代码，按颜色与文件逐项追踪存量。
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const api = existsSync('scripts/check-ui-colors.ts')
  ? await import('../check-ui-colors')
  : { findColorUses: () => [], findColorGrowth: () => [] };

describe('UI 配色架构守卫', () => {
  it('边框方向和环偏移也必须服从中央颜色角色', () => {
    const uses = api.findColorUses('src/renderer/Test.tsx', `const c = 'border-b-zinc-700 focus:ring-offset-white border-x-gray-400/40';`);
    expect(uses.map(use => use.color)).toEqual(['border-b-zinc-700', 'ring-offset-white', 'border-x-gray-400/40']);
  });
  it('检测工具类、字面色值及变量中的本地回退颜色', () => {
    const uses = api.findColorUses('src/renderer/Test.tsx',
      `const classes = 'bg-zinc-900 text-white hover:border-emerald-400/50';
       const style = { color: 'var(--ui-text-primary,#123456)', background: 'rgba(0,0,0,.2)' };`);
    expect(uses.map(use => use.color)).toEqual(expect.arrayContaining([
      'bg-zinc-900', 'text-white', 'border-emerald-400/50', '#123456', 'rgba(0,0,0,.2)',
    ]));
  });
  it('忽略注释、测试/预览与中央色表，但不豁免整个 theme 目录', () => {
    expect(api.findColorUses('src/renderer/Test.tsx', `// const x = '#123456';\nconst c = 'bg-card text-foreground';`)).toEqual([]);
    expect(api.findColorUses('src/renderer/__test__/Test.tsx', `const x = '#123456';`)).toEqual([]);
    expect(api.findColorUses('src/renderer/shared/ui/theme/theme.css', `a {color:#123456}`)).toEqual([]);
    expect(api.findColorUses('src/renderer/shared/ui/theme/Other.ts', `const x = '#123456';`)).toHaveLength(1);
  });
  it('CSS 字面值被检测，语义变量及透明色不误报', () => {
    const uses = api.findColorUses('src/renderer/Test.css', `/* color:#aaaaaa */ a { color:#abcdef; background:var(--card); border-color:transparent; }`);
    expect(uses.map(use => use.color)).toEqual(['#abcdef']);
  });
  it('已有文件新增同色次数也阻断，不只检查新文件', () => {
    const before = api.findColorUses('src/renderer/Test.tsx', `const x = 'text-white';`);
    const after = api.findColorUses('src/renderer/Test.tsx', `const x = 'text-white'; const y = 'text-white';`);
    expect(api.findColorGrowth(after, before)).toHaveLength(1);
  });
  it('存量减少允许，换成另一独立颜色不能借用旧额度', () => {
    const before = api.findColorUses('src/renderer/Test.tsx', `const x = 'text-white bg-zinc-900';`);
    const after = api.findColorUses('src/renderer/Test.tsx', `const x = 'text-black';`);
    expect(api.findColorGrowth([], before)).toEqual([]);
    expect(api.findColorGrowth(after, before)).toHaveLength(1);
  });
});
