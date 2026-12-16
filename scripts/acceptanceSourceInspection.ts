// 中文：解析验收依赖的 TS、MDX 和 CSS，同时限制非生产模块绘制产品界面。
import * as ts from 'typescript';

/** 中文：源码检查结果，不改变文件内容。 */
export interface AcceptanceSourceInspection {
  /** 中文：可静态解析的依赖标识。 */ imports: string[];
  /** 中文：依赖或渲染规则违反说明。 */ issues: string[];
}

export function inspectAcceptanceSource(
  /** 中文：被检查文件的规范路径。 */ path: string,
  /** 中文：完整源码或样式内容。 */ source: string
): AcceptanceSourceInspection {
  const imports: string[] = [];
  const issues: string[] = [];
  if (path.endsWith('.css')) {
    if (path.endsWith('/.storybook-acceptance/docs.css')) {
      // 中文：Docs 例外只开放根容器滚动与文字选择，不能调整产品视觉。
      const rules = source.replace(/\/\*[\s\S]*?\*\//g, '');
      if (rules.includes('@'))
        issues.push(`${path} Docs 样式不得导入或注入其他规则`);
      for (const rule of rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (rule[1].trim() !== '#storybook-docs')
          issues.push(`${path} Docs 样式不得影响其他容器`);
        for (const declaration of rule[2]
          .split(';')
          .filter(value => value.trim())) {
          const property = declaration.split(':')[0].trim();
          if (
            ![
              'height',
              'overflow-x',
              'overflow-y',
              'overscroll-behavior',
              'user-select',
            ].includes(property)
          )
            issues.push(`${path} Docs 不得添加视觉样式：${property}`);
        }
      }
    }
    for (const match of source.matchAll(
      /@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^\s);]+))/g
    ))
      imports.push(match[1] ?? match[2] ?? match[3]);
    return { imports, issues };
  }
  if (!/\.(?:[cm]?[jt]sx?|mdx)$/.test(path)) return { imports, issues };
  const file = ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  );
  const isFramework =
    /\/dev\/storybook\/|\/app\/__storybooks__\/|\/\.storybook-acceptance\//.test(
      path
    );
  const jsxAllowed = path.endsWith('/AcceptanceHarness.tsx')
    ? ['AppRoot', 'RouterProvider']
    : /(?:FullApplicationAcceptance\.stories|acceptanceStoryFactory)\.tsx$/.test(
          path
        )
      ? ['AcceptanceHarness']
      : path.endsWith('/AcceptanceOverview.mdx')
        ? ['Meta', 'Title', 'AcceptanceMatrixDocs']
        : path.endsWith('/AcceptanceMatrixDocs.tsx')
          ? [
              'p',
              'table',
              'thead',
              'tbody',
              'tr',
              'th',
              'td',
              'a',
              'h2',
              'ul',
              'li',
              'strong',
            ]
          : [];
  const visit = (node: ts.Node) => {
    if (
      isFramework &&
      ts.isPropertyAssignment(node) &&
      node.name.getText(file) === 'decorators'
    )
      issues.push(`${path} 验收入口不得添加画布装饰器`);
    if (
      isFramework &&
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      /(?:\.style\b|\.className\b|\.innerHTML\b|\.outerHTML\b|\.dataset\b)/.test(
        node.left.getText(file)
      )
    )
      issues.push(`${path} 不得写入 DOM 视觉或展示状态`);
    if (
      isFramework &&
      ts.isCallExpression(node) &&
      /(?:\.classList\.(?:add|remove|toggle|replace)|\.(?:setAttribute|removeAttribute|setProperty|appendChild|replaceChildren|insertAdjacentHTML))$/.test(
        node.expression.getText(file)
      )
    )
      issues.push(`${path} 不得通过 DOM 修改产品视觉`);
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      imports.push(node.moduleSpecifier.text);
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      if (node.arguments[0] && ts.isStringLiteral(node.arguments[0]))
        imports.push(node.arguments[0].text);
      else if (isFramework) issues.push(`${path} 验收依赖必须为静态标识`);
    }
    if (
      isFramework &&
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))
    ) {
      const tag = node.tagName.getText(file);
      if (!jsxAllowed.includes(tag))
        issues.push(`${path} 不得绘制替代产品界面：${tag}`);
      for (const attribute of node.attributes.properties) {
        if (
          ts.isJsxAttribute(attribute) &&
          /^(?:style|className|css|dangerouslySetInnerHTML)$/.test(
            attribute.name.getText(file)
          )
        )
          issues.push(`${path} 验收层不得添加产品视觉属性`);
        if (
          ts.isJsxSpreadAttribute(attribute) &&
          !(
            tag === 'AcceptanceHarness' &&
            attribute.expression.getText(file) ===
              'acceptanceGlobals(context.globals)'
          )
        )
          issues.push(`${path} 验收组件不得展开未知属性`);
      }
    }
    if (
      isFramework &&
      ts.isCallExpression(node) &&
      /(?:^|\.)createElement$/.test(node.expression.getText(file))
    )
      issues.push(`${path} 不得使用 createElement 绘制替代产品界面`);
    if (
      isFramework &&
      ts.isAsExpression(node) &&
      node.type.getText(file) === 'PreloadAPI'
    )
      issues.push(
        `${path} 数据桥必须显式满足接口契约，不得强制转换为 PreloadAPI`
      );
    ts.forEachChild(node, visit);
  };
  visit(file);
  return { imports: [...new Set(imports)], issues };
}
