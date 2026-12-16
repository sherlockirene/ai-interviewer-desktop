// Eval-free DSL evaluator for when conditions.
import type { ShortcutContext } from 'shared/shortcut/types';

type ASTNode =
  | { type: 'binary'; op: '==' | '!=' | 'and' | 'or'; left: ASTNode; right: ASTNode }
  | { type: 'unary'; op: 'not'; expr: ASTNode }
  | { type: 'field'; name: string }
  | { type: 'literal'; value: string | boolean | null };

export type EvalResult = { matched: boolean; error?: string };

const CONTEXT_FIELDS: Set<string> = new Set([
  'route', 'focusedArea', 'modalOpen', 'isRecordingShortcut',
  'prompterVisible', 'hasLastAnswer', 'canSubmitPendingQuestion',
]);

export function evaluateWhen(
  expression: string | undefined,
  context: ShortcutContext
): EvalResult {
  if (expression === undefined) {
    return { matched: true };
  }
  try {
    const tokens = tokenize(expression);
    const parser = new Parser(tokens);
    const ast = parser.parse();
    if (parser.current().type !== 'eof') {
      return { matched: false, error: 'Unexpected token after expression' };
    }
    return { matched: evaluateNode(ast, context) as boolean };
  } catch (err) {
    return { matched: false, error: (err as Error).message };
  }
}

type Token =
  | { type: 'field'; value: string }
  | { type: 'string'; value: string }
  | { type: 'boolean'; value: boolean }
  | { type: 'null' }
  | { type: 'op'; value: '==' | '!=' }
  | { type: 'and' }
  | { type: 'or' }
  | { type: 'not' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'eof' };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === ' ' || ch === '\t') { i++; continue; }
    if (ch === '(') { tokens.push({ type: 'lparen' }); i++; continue; }
    if (ch === ')') { tokens.push({ type: 'rparen' }); i++; continue; }
    if (ch === '=' && input[i + 1] === '=') { tokens.push({ type: 'op', value: '==' }); i += 2; continue; }
    if (ch === '!' && input[i + 1] === '=') { tokens.push({ type: 'op', value: '!=' }); i += 2; continue; }
    // Single `!` for negation — check it's not part of `!=`
    if (ch === '!' && (i === 0 || input[i - 1] === '(' || input[i - 1] === '&' || input[i - 1] === '|' || input[i - 1] === ' ')) {
      tokens.push({ type: 'not' }); i++; continue;
    }
    if (ch === '&' && input[i + 1] === '&') { tokens.push({ type: 'and' }); i += 2; continue; }
    if (ch === '|' && input[i + 1] === '|') { tokens.push({ type: 'or' }); i += 2; continue; }
    if (ch === "'") {
      let str = ''; i++;
      while (i < input.length && input[i] !== "'") { str += input[i]; i++; }
      if (input[i] !== "'") throw new Error('Unterminated string');
      i++; tokens.push({ type: 'string', value: str }); continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) { ident += input[i]; i++; }
      if (ident === 'true') tokens.push({ type: 'boolean', value: true });
      else if (ident === 'false') tokens.push({ type: 'boolean', value: false });
      else if (ident === 'null') tokens.push({ type: 'null' });
      else tokens.push({ type: 'field', value: ident });
      continue;
    }
    throw new Error(`Unexpected character: ${ch}`);
  }
  tokens.push({ type: 'eof' });
  return tokens;
}

class Parser {
  private pos = 0;
  constructor(private tokens: Token[]) {}
  current(): Token { return this.tokens[this.pos]; }
  private advance(): Token { return this.tokens[this.pos++]; }

  parse(): ASTNode { return this.parseOr(); }
  private parseOr(): ASTNode {
    let left = this.parseAnd();
    while (this.current().type === 'or') { this.advance(); left = { type: 'binary', op: 'or', left, right: this.parseAnd() }; }
    return left;
  }
  private parseAnd(): ASTNode {
    let left = this.parseUnary();
    while (this.current().type === 'and') { this.advance(); left = { type: 'binary', op: 'and', left, right: this.parseUnary() }; }
    return left;
  }
  private parseUnary(): ASTNode {
    if (this.current().type === 'not') { this.advance(); return { type: 'unary', op: 'not', expr: this.parseUnary() }; }
    return this.parseComparison();
  }
  private parseComparison(): ASTNode {
    const left = this.parsePrimary();
    if (this.current().type === 'op') { const tok = this.advance() as { type: 'op'; value: '==' | '!=' }; return { type: 'binary', op: tok.value, left, right: this.parsePrimary() }; }
    return left;
  }
  private parsePrimary(): ASTNode {
    const tok = this.current();
    if (tok.type === 'field') { this.advance();
      if (!CONTEXT_FIELDS.has(tok.value)) throw new Error(`Unknown context field: ${tok.value}`);
      return { type: 'field', name: tok.value }; }
    if (tok.type === 'string') { this.advance(); return { type: 'literal', value: tok.value }; }
    if (tok.type === 'boolean') { this.advance(); return { type: 'literal', value: tok.value }; }
    if (tok.type === 'null') { this.advance(); return { type: 'literal', value: null }; }
    if (tok.type === 'lparen') { this.advance(); const node = this.parseOr(); if (this.current().type !== 'rparen') throw new Error('Expected )'); this.advance(); return node; }
    throw new Error(`Unexpected token: ${tok.type}`);
  }
}

function evaluateNode(node: ASTNode, ctx: ShortcutContext): boolean | string | null {
  switch (node.type) {
    case 'binary': {
      const left = evaluateNode(node.left, ctx);
      const right = evaluateNode(node.right, ctx);
      if (node.op === '==' || node.op === '!=') { const eq = left === right; return node.op === '==' ? eq : !eq; }
      if (node.op === 'and') { if (typeof left !== 'boolean' || typeof right !== 'boolean') throw new Error('&& requires boolean operands'); return left && right; }
      if (node.op === 'or') { if (typeof left !== 'boolean' || typeof right !== 'boolean') throw new Error('|| requires boolean operands'); return left || right; }
      throw new Error(`Unknown binary op: ${node.op}`);
    }
    case 'unary': { const val = evaluateNode(node.expr, ctx); if (typeof val !== 'boolean') throw new Error('! requires boolean operand'); return !val; }
    case 'field': return ctx[node.name as keyof ShortcutContext];
    case 'literal': return node.value;
  }
}
