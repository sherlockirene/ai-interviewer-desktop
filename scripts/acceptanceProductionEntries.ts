// 中文：只读生产入口源码，不导入页面模块或启动其业务副作用。
import * as ts from 'typescript';
/** 中文：覆盖门禁需要读取的正式源码，不包含手写入口列表。 */
export interface ProductionEntrySources {
  /** 中文：正式共享路由树。 */ routes: string;
  /** 中文：独立设置页的导航框架。 */ settingsFrame: string;
  /** 中文：正式设置分类导航生成器。 */ settingsSections: string;
  /** 中文：包含独立账户分类的正式设置页面。 */ settingsPage: string;
}

/** 中文：从生产代码读取的入口库存。 */
export interface ProductionAcceptanceEntries {
  /** 中文：生产路径模板，保留参数。 */ routes: string[];
  /** 中文：正式设置导航分类身份。 */ settingsSections: string[];
}

export function readProductionAcceptanceEntries(
  /** 中文：本次检查读取的生产源码。 */ sources: ProductionEntrySources
): ProductionAcceptanceEntries {
  const routes = new Set<string>();
  const settingsSections = new Set<string>();
  const parse = (source: string) =>
    ts.createSourceFile(
      'production.tsx',
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
  const walk = (node: ts.Node, visit: (node: ts.Node) => void) => {
    visit(node);
    ts.forEachChild(node, child => walk(child, visit));
  };
  const fail = (message: string): never => {
    throw new Error(`无法确认生产验收入口：${message}`);
  };
  const literal = (node: ts.Node | undefined): string | undefined => {
    if (node && ts.isStringLiteral(node)) return node.text;
    if (node && ts.isJsxExpression(node)) return literal(node.expression);
    return undefined;
  };
  walk(parse(sources.routes), node => {
    if (!(ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)))
      return;
    if (node.tagName.getText() !== 'Route') return;
    if (node.attributes.properties.some(ts.isJsxSpreadAttribute))
      fail('Route 属性展开需显式支持');
    const path = node.attributes.properties.find(
      attribute =>
        ts.isJsxAttribute(attribute) && attribute.name.getText() === 'path'
    );
    if (!path || !ts.isJsxAttribute(path)) fail('Route 未声明静态路径');
    const value = literal(path.initializer);
    if (!value) fail('Route 路径必须为静态字符串');
    if (value === '*' || value.startsWith('/dev/')) return;
    if (!value.startsWith('/')) fail(`相对路由需扩展入口提取：${value}`);
    routes.add(value);
  });
  if (!routes.size) fail('正式路由树没有可读取的路径');

  // 中文：设置页不是 Route 节点，必须从正式导航判断中读取，不能在门禁里硬编码路径。
  let settingsPath: string | undefined;
  walk(parse(sources.settingsFrame), node => {
    if (!ts.isVariableDeclaration(node) || node.name.getText() !== 'isSettings')
      return;
    const expression = node.initializer;
    if (
      !expression ||
      !ts.isBinaryExpression(expression) ||
      expression.operatorToken.kind !== ts.SyntaxKind.EqualsEqualsEqualsToken ||
      expression.left.getText() !== 'location.pathname'
    )
      fail('设置导航判断结构发生变化');
    settingsPath = literal(expression.right);
  });
  if (!settingsPath?.startsWith('/')) fail('设置导航缺少静态入口');
  routes.add(settingsPath);

  // 中文：分类来源是正式导航 labels，不采用 Props 类型或图标表猜测可见分类。
  let foundLabels = false;
  walk(parse(sources.settingsSections), node => {
    if (!ts.isVariableDeclaration(node) || node.name.getText() !== 'labels')
      return;
    // 中文：生产为箭头函数，测试亦允许命名函数；必须属于正式导航生成器。
    let ancestor: ts.Node | undefined = node.parent;
    let isNavigation = false;
    while (ancestor) {
      if (
        (ts.isVariableDeclaration(ancestor) ||
          ts.isFunctionDeclaration(ancestor)) &&
        ancestor.name?.getText() === 'resolveSettingsSectionNavItems'
      )
        isNavigation = true;
      ancestor = ancestor.parent;
    }
    if (!isNavigation) return;
    if (!node.initializer || !ts.isObjectLiteralExpression(node.initializer))
      fail('设置分类必须为静态对象');
    foundLabels = true;
    for (const property of node.initializer.properties) {
      if (
        !ts.isPropertyAssignment(property) ||
        !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
      )
        fail('设置分类不能使用展开或计算属性');
      settingsSections.add(property.name.text);
    }
  });
  if (!foundLabels || !settingsSections.size) fail('正式设置导航分类未找到');
  let foundNavigation = false;
  walk(parse(sources.settingsPage), node => {
    if (
      !ts.isVariableDeclaration(node) ||
      node.name.getText() !== 'sectionNavItems'
    )
      return;
    if (!node.initializer) fail('正式设置导航缺少初始化');
    const declarations = new Map<string, ts.Expression>();
    const results: ts.ArrayLiteralExpression[] = [];
    walk(node.initializer, child => {
      if (ts.isVariableDeclaration(child) && child.initializer)
        declarations.set(child.name.getText(), child.initializer);
      if (ts.isReturnStatement(child)) {
        if (!child.expression || !ts.isArrayLiteralExpression(child.expression))
          fail('设置导航返回值需扩展静态解析');
        results.push(child.expression);
      }
    });
    if (results.length !== 1) fail('设置导航必须有唯一静态返回数组');
    let foundCategories = false;
    for (const item of results[0].elements) {
      if (ts.isSpreadElement(item)) {
        const declaration = declarations.get(item.expression.getText());
        if (
          !declaration ||
          !ts.isCallExpression(declaration) ||
          declaration.expression.getText() !== 'resolveSettingsSectionNavItems'
        )
          fail('设置导航只能展开正式分类生成器结果');
        foundCategories = true;
        continue;
      }
      const entry = ts.isIdentifier(item) ? declarations.get(item.text) : item;
      if (!entry || !ts.isObjectLiteralExpression(entry))
        fail('设置导航条目需声明静态对象');
      if (entry.properties.some(ts.isSpreadAssignment))
        fail('设置导航条目不能展开未知属性');
      const id = entry.properties.find(
        property =>
          ts.isPropertyAssignment(property) && property.name.getText() === 'id'
      );
      const value =
        id && ts.isPropertyAssignment(id) ? literal(id.initializer) : undefined;
      if (!value) fail('设置导航分类缺少静态身份');
      settingsSections.add(value);
    }
    if (!foundCategories) fail('设置页面未使用正式分类生成器');
    foundNavigation = true;
  });
  if (!foundNavigation) fail('正式设置导航数组未找到');
  return { routes: [...routes], settingsSections: [...settingsSections] };
}
