import { roundDecimal } from './decimal';

export type RuleValue = number | string | boolean;

export class RulesEngineError extends Error {
  constructor(
    public readonly code:
      | 'SYNTAX_ERROR'
      | 'EXPRESSION_TOO_LONG'
      | 'EXPRESSION_DEPTH_EXCEEDED'
      | 'DIVISION_BY_ZERO'
      | 'TYPE_MISMATCH'
      | 'UNKNOWN_IDENTIFIER'
      | 'UNKNOWN_FUNCTION'
      | 'INVALID_ARGUMENTS'
      | 'CYCLE_DETECTED',
    message: string,
  ) {
    super(message);
    this.name = 'RulesEngineError';
  }
}

const MAX_EXPRESSION_LENGTH = 500;
const MAX_AST_DEPTH = 24;

type TokenType =
  | 'number'
  | 'string'
  | 'boolean'
  | 'ident'
  | 'op'
  | 'paren'
  | 'comma'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

export type AstNode =
  | { kind: 'literal'; value: RuleValue }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: '!' | '-'; expr: AstNode }
  | { kind: 'binary'; op: string; left: AstNode; right: AstNode }
  | { kind: 'call'; name: string; args: AstNode[] };

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '&&', '||']);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '<', '>', '!']);

export function tokenizeExpression(source: string): Token[] {
  if (source.length > MAX_EXPRESSION_LENGTH) {
    throw new RulesEngineError(
      'EXPRESSION_TOO_LONG',
      `Expression exceeds ${MAX_EXPRESSION_LENGTH} characters`,
    );
  }

  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',' });
      i += 1;
      continue;
    }

    const two = source.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }

    if (ONE_CHAR_OPS.has(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      let str = '';
      while (j < source.length && source[j] !== quote) {
        if (source[j] === '\\' && j + 1 < source.length) {
          str += source[j + 1];
          j += 2;
        } else {
          str += source[j];
          j += 1;
        }
      }
      if (j >= source.length || source[j] !== quote) {
        throw new RulesEngineError('SYNTAX_ERROR', 'Unterminated string literal');
      }
      tokens.push({ type: 'string', value: str });
      i = j + 1;
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      let j = i;
      let seenDot = false;
      while (j < source.length) {
        const c = source[j]!;
        if (/[0-9]/.test(c)) {
          j += 1;
        } else if (c === '.' && !seenDot) {
          seenDot = true;
          j += 1;
        } else {
          break;
        }
      }
      const raw = source.slice(i, j);
      if (!Number.isFinite(Number(raw))) {
        throw new RulesEngineError('SYNTAX_ERROR', `Invalid number "${raw}"`);
      }
      tokens.push({ type: 'number', value: raw });
      i = j;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let j = i + 1;
      while (j < source.length && /[a-zA-Z0-9_]/.test(source[j]!)) {
        j += 1;
      }
      const word = source.slice(i, j);
      if (word === 'true' || word === 'false') {
        tokens.push({ type: 'boolean', value: word });
      } else {
        tokens.push({ type: 'ident', value: word });
      }
      i = j;
      continue;
    }

    throw new RulesEngineError(
      'SYNTAX_ERROR',
      `Unexpected character "${ch}" in expression`,
    );
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

export function parseExpression(source: string): AstNode {
  const tokens = tokenizeExpression(source);
  let pos = 0;

  const peek = () => tokens[pos]!;
  const consume = () => tokens[pos++]!;

  function parseOr(depth: number): AstNode {
    if (depth > MAX_AST_DEPTH) {
      throw new RulesEngineError(
        'EXPRESSION_DEPTH_EXCEEDED',
        `Expression exceeds max AST depth (${MAX_AST_DEPTH})`,
      );
    }
    let left = parseAnd(depth + 1);
    while (peek().type === 'op' && peek().value === '||') {
      const op = consume().value;
      const right = parseAnd(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  function parseAnd(depth: number): AstNode {
    let left = parseEquality(depth + 1);
    while (peek().type === 'op' && peek().value === '&&') {
      const op = consume().value;
      const right = parseEquality(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  function parseEquality(depth: number): AstNode {
    let left = parseComparison(depth + 1);
    while (
      peek().type === 'op' &&
      (peek().value === '==' || peek().value === '!=')
    ) {
      const op = consume().value;
      const right = parseComparison(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  function parseComparison(depth: number): AstNode {
    let left = parseAdditive(depth + 1);
    while (
      peek().type === 'op' &&
      (peek().value === '<' ||
        peek().value === '<=' ||
        peek().value === '>' ||
        peek().value === '>=')
    ) {
      const op = consume().value;
      const right = parseAdditive(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  function parseAdditive(depth: number): AstNode {
    let left = parseMultiplicative(depth + 1);
    while (
      peek().type === 'op' &&
      (peek().value === '+' || peek().value === '-')
    ) {
      const op = consume().value;
      const right = parseMultiplicative(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  function parseMultiplicative(depth: number): AstNode {
    let left = parseUnary(depth + 1);
    while (
      peek().type === 'op' &&
      (peek().value === '*' || peek().value === '/' || peek().value === '%')
    ) {
      const op = consume().value;
      const right = parseUnary(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  function parseUnary(depth: number): AstNode {
    if (depth > MAX_AST_DEPTH) {
      throw new RulesEngineError(
        'EXPRESSION_DEPTH_EXCEEDED',
        `Expression exceeds max AST depth (${MAX_AST_DEPTH})`,
      );
    }
    if (peek().type === 'op' && (peek().value === '!' || peek().value === '-')) {
      const op = consume().value as '!' | '-';
      return { kind: 'unary', op, expr: parseUnary(depth + 1) };
    }
    return parsePrimary(depth + 1);
  }

  function parsePrimary(depth: number): AstNode {
    if (depth > MAX_AST_DEPTH) {
      throw new RulesEngineError(
        'EXPRESSION_DEPTH_EXCEEDED',
        `Expression exceeds max AST depth (${MAX_AST_DEPTH})`,
      );
    }
    const token = peek();
    if (token.type === 'number') {
      consume();
      return { kind: 'literal', value: Number(token.value) };
    }
    if (token.type === 'string') {
      consume();
      return { kind: 'literal', value: token.value };
    }
    if (token.type === 'boolean') {
      consume();
      return { kind: 'literal', value: token.value === 'true' };
    }
    if (token.type === 'ident') {
      consume();
      if (peek().type === 'paren' && peek().value === '(') {
        consume();
        const args: AstNode[] = [];
        if (!(peek().type === 'paren' && peek().value === ')')) {
          args.push(parseOr(depth + 1));
          while (peek().type === 'comma') {
            consume();
            args.push(parseOr(depth + 1));
          }
        }
        if (peek().type !== 'paren' || peek().value !== ')') {
          throw new RulesEngineError('SYNTAX_ERROR', 'Expected closing ")"');
        }
        consume();
        return { kind: 'call', name: token.value, args };
      }
      return { kind: 'ident', name: token.value };
    }
    if (token.type === 'paren' && token.value === '(') {
      consume();
      const expr = parseOr(depth + 1);
      if (peek().type !== 'paren' || peek().value !== ')') {
        throw new RulesEngineError('SYNTAX_ERROR', 'Expected closing ")"');
      }
      consume();
      return expr;
    }

    throw new RulesEngineError(
      'SYNTAX_ERROR',
      `Unexpected token "${token.value || 'EOF'}"`,
    );
  }

  const ast = parseOr(1);
  if (peek().type !== 'eof') {
    throw new RulesEngineError(
      'SYNTAX_ERROR',
      `Unexpected trailing token "${peek().value}"`,
    );
  }
  return ast;
}

export function extractIdentifiers(node: AstNode, out = new Set<string>()): Set<string> {
  if (node.kind === 'ident') {
    out.add(node.name);
  } else if (node.kind === 'unary') {
    extractIdentifiers(node.expr, out);
  } else if (node.kind === 'binary') {
    extractIdentifiers(node.left, out);
    extractIdentifiers(node.right, out);
  } else if (node.kind === 'call') {
    for (const arg of node.args) {
      extractIdentifiers(arg, out);
    }
  }
  return out;
}

function assertNumber(val: RuleValue, context: string): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new RulesEngineError(
      'TYPE_MISMATCH',
      `Expected a finite number for ${context}`,
    );
  }
  return val;
}

function assertBoolean(val: RuleValue, context: string): boolean {
  if (typeof val !== 'boolean') {
    throw new RulesEngineError(
      'TYPE_MISMATCH',
      `Expected a boolean for ${context}`,
    );
  }
  return val;
}

export function evaluateAst(
  node: AstNode,
  scope: Record<string, RuleValue>,
): RuleValue {
  switch (node.kind) {
    case 'literal':
      return node.value;
    case 'ident': {
      if (!Object.prototype.hasOwnProperty.call(scope, node.name)) {
        throw new RulesEngineError(
          'UNKNOWN_IDENTIFIER',
          `Unknown variable "${node.name}"`,
        );
      }
      return scope[node.name]!;
    }
    case 'unary': {
      const val = evaluateAst(node.expr, scope);
      if (node.op === '!') return !assertBoolean(val, 'logical negation "!"');
      return -assertNumber(val, 'unary "-"');
    }
    case 'binary': {
      if (node.op === '&&') {
        const left = assertBoolean(evaluateAst(node.left, scope), '&&');
        return left ? assertBoolean(evaluateAst(node.right, scope), '&&') : false;
      }
      if (node.op === '||') {
        const left = assertBoolean(evaluateAst(node.left, scope), '||');
        return left ? true : assertBoolean(evaluateAst(node.right, scope), '||');
      }
      const left = evaluateAst(node.left, scope);
      const right = evaluateAst(node.right, scope);
      switch (node.op) {
        case '+':
          if (typeof left === 'string' && typeof right === 'string') {
            return left + right;
          }
          return assertNumber(left, '+') + assertNumber(right, '+');
        case '-':
          return assertNumber(left, '-') - assertNumber(right, '-');
        case '*':
          return assertNumber(left, '*') * assertNumber(right, '*');
        case '/': {
          const divisor = assertNumber(right, '/');
          if (divisor === 0) {
            throw new RulesEngineError('DIVISION_BY_ZERO', 'Division by zero');
          }
          return assertNumber(left, '/') / divisor;
        }
        case '%': {
          const divisor = assertNumber(right, '%');
          if (divisor === 0) {
            throw new RulesEngineError('DIVISION_BY_ZERO', 'Modulo by zero');
          }
          return assertNumber(left, '%') % divisor;
        }
        case '==':
          return left === right;
        case '!=':
          return left !== right;
        case '<':
          return assertNumber(left, '<') < assertNumber(right, '<');
        case '<=':
          return assertNumber(left, '<=') <= assertNumber(right, '<=');
        case '>':
          return assertNumber(left, '>') > assertNumber(right, '>');
        case '>=':
          return assertNumber(left, '>=') >= assertNumber(right, '>=');
        default:
          throw new RulesEngineError('SYNTAX_ERROR', `Unsupported operator "${node.op}"`);
      }
    }
    case 'call': {
      switch (node.name) {
        case 'if': {
          if (node.args.length !== 3) {
            throw new RulesEngineError(
              'INVALID_ARGUMENTS',
              'if(cond, then, else) requires 3 arguments',
            );
          }
          const cond = assertBoolean(evaluateAst(node.args[0]!, scope), 'if()');
          return cond
            ? evaluateAst(node.args[1]!, scope)
            : evaluateAst(node.args[2]!, scope);
        }
        case 'min':
        case 'max': {
          if (node.args.length < 1) {
            throw new RulesEngineError(
              'INVALID_ARGUMENTS',
              `${node.name}() requires at least 1 argument`,
            );
          }
          const nums = node.args.map((a) =>
            assertNumber(evaluateAst(a, scope), `${node.name}()`),
          );
          return node.name === 'min' ? Math.min(...nums) : Math.max(...nums);
        }
        case 'abs':
        case 'ceil':
        case 'floor': {
          if (node.args.length !== 1) {
            throw new RulesEngineError(
              'INVALID_ARGUMENTS',
              `${node.name}() requires 1 argument`,
            );
          }
          const num = assertNumber(
            evaluateAst(node.args[0]!, scope),
            `${node.name}()`,
          );
          if (node.name === 'abs') return Math.abs(num);
          if (node.name === 'ceil') return Math.ceil(num);
          return Math.floor(num);
        }
        case 'round': {
          if (node.args.length < 1 || node.args.length > 2) {
            throw new RulesEngineError(
              'INVALID_ARGUMENTS',
              'round(value, decimals?) requires 1 or 2 arguments',
            );
          }
          const num = assertNumber(evaluateAst(node.args[0]!, scope), 'round()');
          const dec =
            node.args.length === 2
              ? assertNumber(evaluateAst(node.args[1]!, scope), 'round()')
              : 0;
          return roundDecimal(num, dec, 'half_up');
        }
        case 'clamp': {
          if (node.args.length !== 3) {
            throw new RulesEngineError(
              'INVALID_ARGUMENTS',
              'clamp(value, min, max) requires 3 arguments',
            );
          }
          const val = assertNumber(evaluateAst(node.args[0]!, scope), 'clamp()');
          const lo = assertNumber(evaluateAst(node.args[1]!, scope), 'clamp()');
          const hi = assertNumber(evaluateAst(node.args[2]!, scope), 'clamp()');
          return Math.min(Math.max(val, lo), hi);
        }
        default:
          throw new RulesEngineError(
            'UNKNOWN_FUNCTION',
            `Function "${node.name}" is not allowed`,
          );
      }
    }
  }
}

export function evaluateExpression(
  source: string,
  scope: Record<string, RuleValue>,
): RuleValue {
  const ast = parseExpression(source);
  return evaluateAst(ast, scope);
}
