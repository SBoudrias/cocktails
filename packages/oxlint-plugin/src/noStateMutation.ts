/**
 * `repo/no-state-mutation` — a function must not mutate the state it is
 * handed by its caller.
 *
 * Two shapes are reported, AST only (the jsPlugin host carries no type
 * information, so this is purely syntactic):
 *
 * - a mutating method call (`.push()`, `.set()`, ...) on an expression whose
 *   receiver chain roots at a parameter of an enclosing function;
 * - an assignment into a property of such a receiver (`x.y = z`).
 *
 * Only parameters count. A local the function built (`const out: string[] = []`
 * then `out.push(line)`) or a binding of the module itself (`const failures =
 * []` filled by one of the file's functions) is the file's own state, not
 * something a caller holds, and stays silent — 336 of the 399 mutating calls
 * in this repo are local accumulators of that kind.
 *
 * The receiver chain also stops at any call in the receiver:
 * `path.split('/')` returns a fresh array, so `.pop()` on it mutates nothing
 * shared. And a reduce accumulator is allowed: `items.reduce((acc, item) => {
 * acc.push(item); return acc; }, [])` hands its callback the accumulator to
 * fill — that is the point of `reduce`/`reduceRight`, so the callback's first
 * parameter is exempt there (the other parameters are not: mutating `item`
 * still mutates the caller's item). The callback must be the call's own first
 * argument; a reducer function defined elsewhere is just another function.
 */
import { match } from 'ts-pattern';

/** Methods that mutate the object they are called on. */
const MUTATING_METHODS = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
  'add',
  'set',
  'delete',
  'clear',
]);

type SourceLocation = {
  readonly start: { readonly line: number; readonly column: number };
  readonly end: { readonly line: number; readonly column: number };
};

/**
 * The AST fields this rule reads. Every field but `type` and `loc` is
 * `unknown` — so any node of the host's AST is assignable to this shape — and
 * the accessors below narrow what the rule needs.
 */
type AstNode = {
  readonly type: string;
  readonly loc: SourceLocation;
  readonly name?: unknown;
  readonly computed?: unknown;
  readonly object?: unknown;
  readonly property?: unknown;
  readonly callee?: unknown;
  readonly left?: unknown;
  readonly expression?: unknown;
  readonly argument?: unknown;
  readonly param?: unknown;
  readonly parameter?: unknown;
  readonly id?: unknown;
  readonly value?: unknown;
  readonly params?: unknown;
  readonly body?: unknown;
  readonly arguments?: unknown;
  readonly properties?: unknown;
  readonly elements?: unknown;
  readonly parent?: unknown;
};

type Scope = {
  /** The parameter names this function's reduce accumulator exempts. */
  readonly accumulators: ReadonlySet<string>;
  readonly params: ReadonlySet<string>;
  readonly locals: ReadonlySet<string>;
};

// The slice of the oxlint rule context this rule uses.
type RuleContext = {
  report(diagnostic: {
    loc: SourceLocation;
    messageId: string;
    data: { root: string; method?: string };
  }): void;
};

const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);

/** Naming an expression removes no mutation: `(a as T).x = 1` mutates `a`. */
const TRANSPARENT_WRAPPERS = new Set([
  'ChainExpression',
  'TSAsExpression',
  'TSNonNullExpression',
  'TSSatisfiesExpression',
  'ParenthesizedExpression',
]);

function isNode(value: unknown): value is AstNode {
  if (typeof value !== 'object' || value === null) return false;
  return 'type' in value && typeof value.type === 'string' && 'loc' in value;
}

function childNode(value: unknown): AstNode | undefined {
  return isNode(value) ? value : undefined;
}

function nodeList(value: unknown): AstNode[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isNode);
}

function nodeString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/**
 * Whether two nodes are the same source node. Compared by span, not identity:
 * the host may hand each visit its own wrapper object.
 */
function sameNode(a: AstNode, b: AstNode): boolean {
  return (
    a.loc.start.line === b.loc.start.line &&
    a.loc.start.column === b.loc.start.column &&
    a.loc.end.line === b.loc.end.line &&
    a.loc.end.column === b.loc.end.column
  );
}

/** Every child node of a node, whatever its kind. `parent` walks back up. */
function childNodes(node: AstNode): AstNode[] {
  const children: AstNode[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent') continue;
    if (isNode(value)) children.push(value);
    else for (const item of nodeList(value)) children.push(item);
  }
  return children;
}

/**
 * The names a binding pattern introduces (`{ a, b: [c] }` → a, b, c). Returns
 * a fresh list so no caller has to hand a set in to be filled.
 */
function patternNames(pattern: unknown): string[] {
  if (!isNode(pattern)) return [];
  return (
    match(pattern)
      .returnType<string[]>()
      .with({ type: 'Identifier' }, (node) => {
        const name = nodeString(node.name);
        return name === undefined ? [] : [name];
      })
      .with({ type: 'AssignmentPattern' }, (node) => patternNames(node.left))
      .with({ type: 'RestElement' }, (node) => patternNames(node.argument))
      // A constructor parameter property binds the parameter it wraps.
      .with({ type: 'TSParameterProperty' }, (node) => patternNames(node.parameter))
      .with({ type: 'ObjectPattern' }, (node) =>
        nodeList(node.properties).flatMap((property) =>
          patternNames(property.value ?? property.argument),
        ),
      )
      .with({ type: 'ArrayPattern' }, (node) =>
        nodeList(node.elements).flatMap((element) => patternNames(element)),
      )
      .otherwise(() => [])
  );
}

/**
 * The names a function body binds: its own variables, nested function and
 * class declarations, and catch parameters. Nested function bodies are their
 * own scopes, entered separately.
 */
function bodyLocalNames(body: unknown): ReadonlySet<string> {
  const names = new Set<string>();
  const add = (declaration: AstNode | undefined) => {
    for (const name of patternNames(declaration)) names.add(name);
  };
  const visit = (node: AstNode) => {
    if (FUNCTION_TYPES.has(node.type)) {
      if (node.type === 'FunctionDeclaration') add(childNode(node.id));
      return;
    }
    if (node.type === 'ClassDeclaration') add(childNode(node.id));
    if (node.type === 'VariableDeclarator') add(childNode(node.id));
    if (node.type === 'CatchClause') add(childNode(node.param));
    for (const child of childNodes(node)) visit(child);
  };
  const roots = Array.isArray(body) ? nodeList(body) : nodeList([body]);
  for (const node of roots) visit(node);
  return names;
}

/**
 * The names a reduce callback's accumulator is bound to. `items.reduce((acc,
 * item) => ...)` hands the callback the accumulator to fill, so mutating that
 * first parameter is what the method is for. Only a function literal passed
 * as the call's own first argument counts — a reducer defined elsewhere is
 * just another function.
 */
function accumulatorNames(fn: AstNode): ReadonlySet<string> {
  const names = new Set<string>();
  const call = childNode(fn.parent);
  if (call?.type !== 'CallExpression') return names;
  const callee = childNode(call.callee);
  if (callee?.type !== 'MemberExpression' || callee.computed === true) return names;
  const method = nodeString(childNode(callee.property)?.name);
  if (method !== 'reduce' && method !== 'reduceRight') return names;

  const [callback] = nodeList(call.arguments);
  if (callback === undefined || !sameNode(callback, fn)) return names;
  const [accumulator] = nodeList(fn.params);
  for (const name of patternNames(accumulator)) names.add(name);
  return names;
}

function functionScope(node: AstNode): Scope {
  const params = new Set<string>();
  for (const param of nodeList(node.params)) {
    for (const name of patternNames(param)) params.add(name);
  }
  return {
    accumulators: accumulatorNames(node),
    params,
    locals: bodyLocalNames(node.body),
  };
}

/**
 * The identifier an expression's receiver chain roots at, or undefined when
 * the chain roots at something else (a `this`, a fresh value).
 */
function rootIdentifier(value: unknown): string | undefined {
  const node = childNode(value);
  if (node === undefined) return undefined;
  return (
    match(node)
      .returnType<string | undefined>()
      .with({ type: 'Identifier' }, () => nodeString(node.name))
      .with({ type: 'MemberExpression' }, () => rootIdentifier(node.object))
      .when(
        () => TRANSPARENT_WRAPPERS.has(node.type),
        () => rootIdentifier(node.expression),
      )
      // A call in the chain (`path.split('/').pop()`) hands the mutation a
      // value the call produced, not the receiver it was called on.
      .otherwise(() => undefined)
  );
}

export const noStateMutation = {
  meta: {
    type: 'suggestion' as const,
    docs: {
      description:
        'Fail on mutating a function parameter (method calls and property assignments)',
    },
    messages: {
      paramMethod:
        'Do not mutate parameter `{{root}}` through `.{{method}}()` — it mutates the caller’s object; return the new value instead.',
      paramAssignment:
        'Do not assign into parameter `{{root}}` — it mutates the caller’s object; return the new value instead.',
    },
  },
  create(context: RuleContext) {
    const scopes: Scope[] = [];

    /**
     * Whether `root` names a parameter of an enclosing function that this
     * function is not allowed to mutate. A closer binding shadows an outer
     * parameter, and a reduce accumulator is exempt.
     */
    function isMutatedParameter(root: string): boolean {
      for (const scope of scopes.toReversed()) {
        if (scope.locals.has(root)) return false;
        if (scope.params.has(root)) return !scope.accumulators.has(root);
      }
      return false;
    }

    function reportCall(node: AstNode, root: string, method: string): void {
      context.report({ loc: node.loc, messageId: 'paramMethod', data: { root, method } });
    }

    function reportAssignment(node: AstNode, root: string): void {
      context.report({ loc: node.loc, messageId: 'paramAssignment', data: { root } });
    }

    const enterFunction = (node: AstNode) => {
      scopes.push(functionScope(node));
    };
    // A bound method: the visitor hook needs a function value and `pop` needs
    // its receiver, so the binding is the handler.
    const exitFunction = scopes.pop.bind(scopes);

    return {
      FunctionDeclaration: enterFunction,
      'FunctionDeclaration:exit': exitFunction,
      FunctionExpression: enterFunction,
      'FunctionExpression:exit': exitFunction,
      ArrowFunctionExpression: enterFunction,
      'ArrowFunctionExpression:exit': exitFunction,
      CallExpression(node: AstNode) {
        const callee = childNode(node.callee);
        const mutation = match(callee)
          .with({ type: 'MemberExpression' }, (member) => {
            if (member.computed === true) return undefined;
            const method = nodeString(childNode(member.property)?.name);
            if (method === undefined || !MUTATING_METHODS.has(method)) {
              return undefined;
            }
            const root = rootIdentifier(member.object);
            return root === undefined ? undefined : { method, root };
          })
          .otherwise(() => undefined);
        if (mutation === undefined) return;
        if (!isMutatedParameter(mutation.root)) return;
        reportCall(node, mutation.root, mutation.method);
      },
      AssignmentExpression(node: AstNode) {
        const left = childNode(node.left);
        const root = match(left)
          .with({ type: 'MemberExpression' }, (member) => rootIdentifier(member.object))
          .otherwise(() => undefined);
        if (root === undefined || !isMutatedParameter(root)) return;
        reportAssignment(node, root);
      },
    };
  },
};
