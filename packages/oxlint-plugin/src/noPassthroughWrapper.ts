/**
 * `repo/no-passthrough-wrapper` — a named function whose whole body is one
 * forwarding call to another function adds a name, not behaviour. Callers can
 * call the target themselves.
 *
 * The naive shadow, in every shape it takes:
 *
 * ```ts
 * const funcA = () => funcB();
 * const funcA = (a, b) => funcB(a, b);
 * const funcA = (a, b) => {
 *   return funcB(a, b);
 * };
 * function funcA(a, b) {
 *   return funcB(a, b);
 * }
 * const funcA = (...args) => funcB(...args);
 * const funcA = async (a) => await funcB(a);
 * const funcA = (a) => {
 *   funcB(a);
 * };
 * ```
 *
 * Flagged, AST only (the jsPlugin host carries no type information, so the
 * rule is purely syntactic):
 *
 * - the name comes from a binding: `const`/`let`/`var` initialized with an
 *   arrow or a function expression, or a function declaration. Anonymous
 *   functions (an inline callback, `export default () => f()`) carry no name
 *   to delete and stay silent;
 * - the signature is a plain list of identifiers, or a trailing `...rest` —
 *   a defaulted parameter, a destructured parameter or a constructor parameter
 *   property changes what the wrapper does, so the signature itself is
 *   behaviour and the function is not a mere passthrough;
 * - the body is exactly one call: an expression body, a block whose single
 *   statement returns the call, or a block whose single statement is the call
 *   (the void wrapper). `await` in front of the call is transparent;
 * - the arguments are those parameters, one for one in the same order, the
 *   rest parameter spread at its position (`target(...args)`);
 * - the callee is a name, or a non-computed member of a name
 *   (`store.load`, `sources.recipes.load`) — the call has to name the thing
 *   the caller would write itself. `this.helper` (a receiver the wrapper
 *   binds), `obj['load']` (a lookup) and `?.(…)` (a guard) are out;
 * - the function does not declare a type predicate: `(unit: string): unit is
 *   VolumeUnit => VOLUME_UNITS.has(unit)` narrows the caller's type, which no
 *   bare call can do — the annotation is the behaviour.
 *
 * Silent, because the wrapper adds something a caller cannot write itself:
 *
 * - a transformed, reordered, dropped or defaulted argument
 *   (`(a, b) => target(b, a)`, `(a, b) => target(a)`, `(a) => target(a.trim())`,
 *   `(...args) => target(args)`);
 * - an argument the call adds inline (the callback: `(a) => target(a, () => {})`,
 *   and every extra argument at all);
 * - a wrapper that binds a receiver (`obj.method.bind(obj)`,
 *   `(a) => this.helper(a)`, `(a) => super.helper(a)`), or that guards the
 *   call (`(a) => target?.(a)` — an optional call can be skipped);
 * - a cast or assertion around the call (`(a) => target(a) as T`), a
 *   construction (`(a) => new Thing(a)`), any second statement or expression;
 * - class methods and object literal properties: a method is a class's
 *   contract (an interface implementation, an override) and a property is an
 *   entry of a data table or a props object, where the surrounding shape, not
 *   the binding, names it. Those are reviewed where they are declared, not
 *   by this rule;
 * - an exported wrapper over a receiver only this module can name: in
 *   `export function cacheWrittenDataFile(path, content) {
 *   rawFileCache.set(path, content); }` with `rawFileCache` declared here and
 *   not exported, the export is the module's API for its own state — delete the
 *   wrapper and callers have no name left to call. A wrapper over a private
 *   *function* is still flagged: exporting that function is the same API
 *   without the wrapper. And when the receiver is exported or imported,
 *   callers can reach it themselves, so the wrapper is a shadow again;
 * - a wrapper a framework looks up by name, listed in the rule's `ignore`
 *   option: Next.js finds a page's `generateStaticParams` export by that name,
 *   so the export cannot be deleted — and the page's wrapper forwards to the
 *   params builder the data package exports.
 *
 * Options: `{ ignore?: string[] }` — function names whose wrapper is
 * exempt wherever the rule runs (`.oxlintrc.json` lists `generateStaticParams`
 * for Next.js).
 */
import type { RuleTester } from 'oxlint/plugins-dev';
import { match } from 'ts-pattern';

type LinterRule = Extract<Parameters<RuleTester['run']>[1], { create: unknown }>;
type Visitors = ReturnType<LinterRule['create']>;
type NodeOf<Key extends keyof Visitors> = Parameters<NonNullable<Visitors[Key]>>[0];

type ArrowNode = NodeOf<'ArrowFunctionExpression'>;
type FunctionDeclarationNode = NodeOf<'FunctionDeclaration'>;
type DeclaratorNode = NodeOf<'VariableDeclarator'>;
type ProgramNode = NodeOf<'Program'>;
type CallNode = NodeOf<'CallExpression'>;
type ReturnNode = NodeOf<'ReturnStatement'>;
/** The expression union the parser uses — `callee` and `argument` both take it. */
type ExpressionNode = NonNullable<ReturnNode['argument']>;

// A function expression and a function declaration are the same node type here.
type FunctionNode = ArrowNode | FunctionDeclarationNode;

/** One parameter as the call has to repeat it: a name, or a spread `...name`. */
type ForwardedParam = {
  readonly spread: boolean;
  readonly name: string;
};

/**
 * The call a body forwards to, when the body is nothing but that call: the
 * expression of an expression body, the single `return` of a block, or the
 * single statement of a block.
 */
function bodyCall(fn: FunctionNode): CallNode | undefined {
  const body = fn.body;
  if (body === null) return undefined;
  if (body.type !== 'BlockStatement') return calledExpression(body);

  if (body.body.length !== 1) return undefined;
  const [statement] = body.body;
  if (statement === undefined) return undefined;

  return match(statement)
    .with({ type: 'ReturnStatement' }, (ret) =>
      ret.argument === null ? undefined : calledExpression(ret.argument),
    )
    .with({ type: 'ExpressionStatement' }, (call) => calledExpression(call.expression))
    .otherwise(() => undefined);
}

/**
 * A call, unwrapping the parentheses and the `await` a wrapper may put in
 * front of it. Anything else around the call — a cast, a chain, an operator —
 * makes the expression more than the call.
 */
function calledExpression(expression: ExpressionNode): CallNode | undefined {
  return match(expression)
    .with({ type: 'CallExpression' }, (call) => call)
    .with({ type: 'AwaitExpression' }, (awaited) => calledExpression(awaited.argument))
    .with({ type: 'ParenthesizedExpression' }, (paren) =>
      calledExpression(paren.expression),
    )
    .otherwise(() => undefined);
}

/**
 * The arguments a call has to make to be the plain forwarding of this
 * signature, or undefined when the signature is not a plain list (a default, a
 * pattern, a constructor parameter property — each of those is behaviour).
 */
function forwardedParams(fn: FunctionNode): ForwardedParam[] | undefined {
  const params = fn.params;
  const forwarded: ForwardedParam[] = [];
  for (const [index, param] of params.entries()) {
    const forwardedParam = match(param)
      .returnType<ForwardedParam | undefined>()
      .with({ type: 'Identifier' }, (identifier) => ({
        spread: false,
        name: identifier.name,
      }))
      .with({ type: 'RestElement' }, (rest) =>
        index === params.length - 1 && rest.argument.type === 'Identifier'
          ? { spread: true, name: rest.argument.name }
          : undefined,
      )
      // A default (`= value`) or a destructuring pattern binds more than the
      // parameter it wraps, so the wrapper is not a plain forwarding.
      .otherwise(() => undefined);
    if (forwardedParam === undefined) return undefined;
    forwarded.push(forwardedParam);
  }
  return forwarded;
}

/** Whether the call's arguments are the forwarded signature, unchanged and in order. */
function forwardsParams(forwarded: readonly ForwardedParam[], call: CallNode): boolean {
  if (call.arguments.length !== forwarded.length) return false;
  return forwarded.every((param, index) => {
    const argument = call.arguments[index];
    if (argument === undefined) return false;
    if (param.spread) {
      return (
        argument.type === 'SpreadElement' &&
        argument.argument.type === 'Identifier' &&
        argument.argument.name === param.name
      );
    }
    return argument.type === 'Identifier' && argument.name === param.name;
  });
}

/**
 * Whether the callee is a reference the caller could write itself: a name, or
 * a non-computed member of a name (`store.load`, `sources.recipes.load`). A
 * `this` receiver is bound by the enclosing function, a computed member is a
 * lookup, and a member of a literal is the pattern the wrapper is naming
 * (`/^\d+_.+$/.test`) — none of those is a name the call site can point at.
 */
function isNamedCallee(callee: ExpressionNode): boolean {
  return match(callee)
    .with({ type: 'Identifier' }, () => true)
    .with({ type: 'MemberExpression' }, (member) =>
      member.computed ? false : isNamedCallee(member.object),
    )
    .otherwise(() => false);
}

/**
 * Whether the function narrows its caller's type with a type predicate
 * (`: unit is VolumeUnit`). Simplified to booleans, `.has(unit)` loses the
 * narrowing, so the annotation is behaviour the target call cannot carry.
 */
function isTypePredicate(fn: FunctionNode): boolean {
  return fn.returnType?.typeAnnotation.type === 'TSTypePredicate';
}

/**
 * The names a module binds for itself, and the ones it exports — enough to tell
 * a callee's receiver that only this file can name from one any caller can
 * reach. Imports stay out of `declared`: a caller can import what this file
 * imported, so a wrapper over `fs.readFile` is still a shadow.
 */
type ModuleBindings = {
  readonly declared: ReadonlySet<string>;
  readonly exported: ReadonlySet<string>;
};

/** Every name a binding pattern introduces — `a`, `{ a, b: c }`, `[a, ...rest]`. */
function boundNames(pattern: DeclaratorNode['id']): string[] {
  return match(pattern)
    .with({ type: 'Identifier' }, (identifier) => [identifier.name])
    .with({ type: 'AssignmentPattern' }, (assignment) => boundNames(assignment.left))
    .with({ type: 'ObjectPattern' }, (object) =>
      object.properties.flatMap((property) =>
        match(property)
          .with({ type: 'Property' }, (prop) => boundNames(prop.value))
          .with({ type: 'RestElement' }, (rest) => boundNames(rest.argument))
          .otherwise(() => []),
      ),
    )
    .with({ type: 'ArrayPattern' }, (array) =>
      array.elements.flatMap((element) =>
        match(element)
          .with(null, () => [])
          .with({ type: 'RestElement' }, (rest) => boundNames(rest.argument))
          .otherwise((binding) => boundNames(binding)),
      ),
    )
    .otherwise(() => []);
}

/**
 * The names a module-level statement declares, whether or not it exports them:
 * a variable declaration's patterns, a function's or class's own name. Imports
 * are deliberately absent.
 */
function declaredNames(statement: ProgramNode['body'][number]): string[] {
  return match(statement)
    .with({ type: 'VariableDeclaration' }, (declaration) =>
      declaration.declarations.flatMap((declarator) => boundNames(declarator.id)),
    )
    .with({ type: 'FunctionDeclaration' }, (declaration) =>
      declaration.id === null ? [] : [declaration.id.name],
    )
    .with({ type: 'ClassDeclaration' }, (declaration) =>
      declaration.id === null ? [] : [declaration.id.name],
    )
    .with({ type: 'ExportNamedDeclaration' }, (declaration) =>
      declaration.declaration === null ? [] : declaredNames(declaration.declaration),
    )
    .otherwise(() => []);
}

/** The names a module-level statement exports — declarations and `export { a }` alike. */
function exportedNames(statement: ProgramNode['body'][number]): string[] {
  return match(statement)
    .with({ type: 'ExportNamedDeclaration' }, (declaration) => [
      ...(declaration.declaration === null ? [] : declaredNames(declaration.declaration)),
      // `export { a } from './other'` names another module's binding, not one
      // of this file's.
      ...(declaration.source === null
        ? declaration.specifiers.flatMap((specifier) =>
            specifier.local.type === 'Identifier' ? [specifier.local.name] : [],
          )
        : []),
    ])
    .with({ type: 'ExportDefaultDeclaration' }, (declaration) =>
      match(declaration.declaration)
        .with({ type: 'FunctionDeclaration' }, (fn) =>
          fn.id === null ? [] : [fn.id.name],
        )
        .with({ type: 'ClassDeclaration' }, (cls) =>
          cls.id === null ? [] : [cls.id.name],
        )
        // `const store = …; export default store;`
        .with({ type: 'Identifier' }, (identifier) => [identifier.name])
        .otherwise(() => []),
    )
    .otherwise(() => []);
}

/** What a module binds for itself: its own names, and which of them it exports. */
function moduleBindings(program: ProgramNode): ModuleBindings {
  const declared = new Set<string>();
  const exported = new Set<string>();
  for (const statement of program.body) {
    for (const name of declaredNames(statement)) declared.add(name);
    for (const name of exportedNames(statement)) exported.add(name);
  }
  return { declared, exported };
}

/**
 * The identifier a callee chain is rooted at — `rawFileCache` for
 * `rawFileCache.set`. Unwrapped from as many members as the chain has.
 */
function calleeRoot(callee: ExpressionNode): string | undefined {
  return match(callee)
    .with({ type: 'Identifier' }, (identifier) => identifier.name)
    .with({ type: 'MemberExpression' }, (member) =>
      member.computed ? undefined : calleeRoot(member.object),
    )
    .otherwise(() => undefined);
}

/**
 * Whether the wrapper is a module export: `export function f`,
 * `export const f = …`, `export default function f`, or a top-level binding
 * some `export { f }` names further down the file.
 */
function isModuleExport(
  declaration: DeclaratorNode | FunctionDeclarationNode,
  name: string,
  exported: ReadonlySet<string>,
): boolean {
  const isNamedByAnExport = () => exported.has(name);
  return match(declaration.parent)
    .with({ type: 'ExportNamedDeclaration' }, () => true)
    .with({ type: 'ExportDefaultDeclaration' }, () => true)
    .with({ type: 'Program' }, isNamedByAnExport)
    .with({ type: 'VariableDeclaration' }, (variable) =>
      match(variable.parent)
        .with({ type: 'ExportNamedDeclaration' }, () => true)
        .with({ type: 'Program' }, isNamedByAnExport)
        .otherwise(() => false),
    )
    .otherwise(() => false);
}

/**
 * Whether the wrapper is the module's own API for state it keeps private: an
 * exported wrapper forwarding to a member of a binding declared at module scope
 * in this file and not exported (`export function cacheWrittenDataFile(path,
 * content) { rawFileCache.set(path, content); }`). Callers have no name to
 * write that call with, so the wrapper is the only way in — deleting it would
 * delete the entry point. A wrapper that is not exported, or whose receiver is
 * exported or imported, has callers that can reach the target themselves.
 */
function isPrivateStateEntryPoint(
  declaration: DeclaratorNode | FunctionDeclarationNode,
  name: string,
  callee: ExpressionNode,
  bindings: ModuleBindings,
): boolean {
  // A wrapper over a private *function* is not exempt: the function itself can
  // be exported under the wrapper's name.
  if (callee.type !== 'MemberExpression') return false;
  const root = calleeRoot(callee);
  if (root === undefined) return false;
  if (!bindings.declared.has(root) || bindings.exported.has(root)) return false;
  return isModuleExport(declaration, name, bindings.exported);
}

export const noPassthroughWrapper: LinterRule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Fail on a named function whose whole body only forwards its arguments to another function',
    },
    messages: {
      passthroughWrapper:
        '`{{name}}` only forwards its arguments to `{{target}}` — delete the wrapper and call `{{target}}` directly.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          ignore: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Names a framework looks a module’s export up by, which therefore cannot be deleted.',
          },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    // `{ ignore?: string[] }` — the names a framework looks a module's export
    // up by, so they cannot be deleted. Read by hand because ts-pattern cannot
    // instantiate a pattern over the parser's recursive `JsonValue` options.
    const ignored = new Set<string>();
    const [option] = context.options;
    if (typeof option === 'object' && option !== null && !Array.isArray(option)) {
      const { ignore } = option;
      if (Array.isArray(ignore)) {
        for (const name of ignore) {
          if (typeof name === 'string') ignored.add(name);
        }
      }
    }
    let bindings: ModuleBindings = { declared: new Set(), exported: new Set() };

    function check(
      name: string,
      fn: FunctionNode,
      declaration: DeclaratorNode | FunctionDeclarationNode,
    ) {
      // The `ignore` list names a framework's export, so only an exported
      // wrapper of that name is exempt — a local one is a shadow like any other.
      if (ignored.has(name) && isModuleExport(declaration, name, bindings.exported)) {
        return;
      }
      if (isTypePredicate(fn)) return;
      const call = bodyCall(fn);
      if (call === undefined || !isNamedCallee(call.callee)) return;
      const target = context.sourceCode.getText(call.callee);
      // `function f(a) { return f(a); }` recurses instead of delegating.
      if (target === name) return;
      const forwarded = forwardedParams(fn);
      if (forwarded === undefined || !forwardsParams(forwarded, call)) return;
      if (isPrivateStateEntryPoint(declaration, name, call.callee, bindings)) return;
      context.report({
        node: fn,
        messageId: 'passthroughWrapper',
        data: { name, target },
      });
    }

    return {
      Program(program: ProgramNode) {
        bindings = moduleBindings(program);
      },
      VariableDeclarator(node: DeclaratorNode) {
        if (node.id.type !== 'Identifier' || node.init === null) return;
        if (
          node.init.type !== 'ArrowFunctionExpression' &&
          node.init.type !== 'FunctionExpression'
        ) {
          return;
        }
        check(node.id.name, node.init, node);
      },
      FunctionDeclaration(node: FunctionDeclarationNode) {
        // `export default function (a) { return f(a); }` carries no name to
        // delete, so it is not a name shadowing anything.
        if (node.id === null) return;
        check(node.id.name, node, node);
      },
    };
  },
};
