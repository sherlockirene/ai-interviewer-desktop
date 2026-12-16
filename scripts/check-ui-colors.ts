// UI 独立色源扫描：精确记录存量，阻止新增；中央色表是唯一色值定义例外。
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/** 一个独立配色使用点；行号用于定位，不作为存量匹配键。 */
export interface ColorUse {
  /** 仓库相对路径，统一使用正斜线。 */
  file: string;
  /** 一基源码行号。 */
  line: number;
  /** 原始颜色表达，包含工具类或字面值。 */
  color: string;
}

const CENTRAL_PALETTE = 'src/renderer/shared/ui/theme/theme.css';
const SKIP =
  /(?:^|\/)(?:__test__|__tests__|__storybooks__|videoStories|StorybookExamples)(?:\/|$)|\.(?:test|spec|stories)\./;
const PALETTES =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
/** 包含方向边框和环偏移，避免局部控件通过变体重新引入固定色。 */
const COLOR_UTILITIES =
  'bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|accent|shadow|divide|decoration|caret';
const COLOR_PATTERN = new RegExp(
  `(?:${COLOR_UTILITIES})-(?:${PALETTES})-\\d+(?:/[\\d.]+)?|(?:${COLOR_UTILITIES})-(?:white|black)(?:/[\\d.]+)?|#[\\da-fA-F]{3,8}(?![\\w-])|(?:rgba?|hsla?|oklch|oklab)\\([^)]*\\)`,
  'g'
);

/** 参数为文件路径和完整源码；TS 只扫描字符串，避免注释和业务标识误报。 */
export function findColorUses(file: string, source: string): ColorUse[] {
  const normalizedFile = file.replaceAll('\\', '/');
  if (normalizedFile === CENTRAL_PALETTE || SKIP.test(normalizedFile))
    return [];
  const uses: ColorUse[] = [];
  const collect = (value: string, offset: number) => {
    for (const match of value.matchAll(COLOR_PATTERN)) {
      uses.push({
        file: normalizedFile,
        line: source.slice(0, offset + (match.index ?? 0)).split('\n').length,
        color: match[0],
      });
    }
  };
  if (file.endsWith('.css')) {
    const code = source.replace(/\/\*[\s\S]*?\*\//g, comment =>
      comment.replace(/[^\n]/g, ' ')
    );
    collect(code, 0);
  } else {
    const tree = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    );
    const visit = (node: ts.Node) => {
      if (
        ts.isStringLiteralLike(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)
      ) {
        collect(node.getText(tree), node.getStart(tree));
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  return uses;
}

/** 当前使用点与经审查存量比较；同文件同色新增次数也判为增长。 */
export function findColorGrowth(
  current: ColorUse[],
  baseline: ColorUse[]
): ColorUse[] {
  const remaining = new Map<string, number>();
  for (const use of baseline) {
    const key = `${use.file}\0${use.color}`;
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  return current.filter(use => {
    const key = `${use.file}\0${use.color}`;
    const count = remaining.get(key) ?? 0;
    if (!count) return true;
    remaining.set(key, count - 1);
    return false;
  });
}

/** 扫描 renderer 的 TS/TSX/CSS，包括 JS 图表 options 与全局样式。 */
export function collectColorUses(root: string): ColorUse[] {
  const uses: ColorUse[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    )) {
      const absolute = path.join(dir, entry.name);
      const relative = path.relative(root, absolute).replaceAll('\\', '/');
      if (SKIP.test(relative)) continue;
      if (entry.isDirectory()) walk(absolute);
      else if (/\.(?:tsx?|css)$/.test(entry.name)) {
        uses.push(...findColorUses(relative, readFileSync(absolute, 'utf8')));
      }
    }
  };
  walk(path.join(root, 'src/renderer'));
  return uses;
}

/** inventory 只输出账本供人工审查；普通检查不会自动接受新颜色。 */
export function main() {
  const uses = collectColorUses(process.cwd());
  if (process.argv.includes('--inventory')) {
    process.stdout.write(`${JSON.stringify(uses, null, 2)}\n`);
    return;
  }
  const baseline: ColorUse[] = JSON.parse(
    readFileSync('scripts/ui-color-debt.json', 'utf8')
  );
  const growth = findColorGrowth(uses, baseline);
  for (const use of growth) {
    process.stderr.write(
      `${use.file}:${use.line} 独立颜色新增：${use.color}\n`
    );
  }
  process.stdout.write(
    `配色检查：存量 ${uses.length} 项，新增 ${growth.length} 项。存量不代表已适配主题。\n`
  );
  if (growth.length) process.exitCode = 1;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main();
