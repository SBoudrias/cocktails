/**
 * `repo/prefer-node-promises`: fail on callback-style calls to Node APIs that
 * ship a promise API.
 *
 * oxlint 1.99 has no eslint-plugin-n rules, so `n/prefer-promises/fs` and
 * `n/prefer-promises/dns` have no stock equivalent; the API tables below
 * mirror eslint-plugin-n's trace maps (minus `dns.getServers`/`setServers`,
 * which take no callback).
 *
 * Three groups, because Node ships the promise form differently:
 *
 * - `node:fs` and `node:dns` have a sibling `/promises` module — the callback
 *   call is replaced by an import, not wrapped.
 * - `node:child_process` has no promise module: `exec`/`execFile` carry a
 *   `util.promisify.custom` symbol, so `util.promisify` is the promise form.
 *   Both are flagged when called with a callback; a promisified reference is
 *   not a call and passes.
 *
 * Only calls are flagged, so `promisify(execFile)` stays legal, while
 * `promisify(fs.readFile)` is reported: fs has a promise module and
 * promisifying it is the anti-pattern this rule exists for.
 */
import type { RuleTester } from 'oxlint/plugins-dev';

// The rule is annotated with the linter's own `Rule` type so its visitor
// parameters are contextually typed with the real ESTree nodes. Hand-rolled
// node shapes do not typecheck here: a visitor has to accept the parser's
// node, `callee: Expression` and all.
type LinterRule = Extract<Parameters<RuleTester['run']>[1], { create: unknown }>;
type Visitors = ReturnType<LinterRule['create']>;
type CallNode = Parameters<NonNullable<Visitors['CallExpression']>>[0];
type ImportNode = Parameters<NonNullable<Visitors['ImportDeclaration']>>[0];
/** A callee or an argument — either can name a callback API. */
type Nameable = CallNode['callee'] | CallNode['arguments'][number];
type ImportSpecifierNode = Extract<
  ImportNode['specifiers'][number],
  { type: 'ImportSpecifier' }
>;
/** Any binding an import declaration introduces: named, default or namespace. */
type ImportBinding = ImportNode['specifiers'][number];

/** Callback APIs of one Node module, and where their promise form lives. */
type CallbackApiGroup = {
  /** Functions that take a trailing callback. */
  readonly apis: ReadonlySet<string>;
  /** The module holding the promise versions, when Node ships one. */
  readonly promiseModule?: string;
};

const fsApis = new Set([
  'access',
  'appendFile',
  'chmod',
  'chown',
  'copyFile',
  'cp',
  'glob',
  'lchmod',
  'lchown',
  'link',
  'lstat',
  'lutimes',
  'mkdir',
  'mkdtemp',
  'open',
  'opendir',
  'readFile',
  'readdir',
  'readlink',
  'realpath',
  'rename',
  'rm',
  'rmdir',
  'stat',
  'statfs',
  'symlink',
  'truncate',
  'unlink',
  'utimes',
  'watch',
  'writeFile',
]);

const dnsApis = new Set([
  'lookup',
  'lookupService',
  'resolve',
  'resolve4',
  'resolve6',
  'resolveAny',
  'resolveCname',
  'resolveMx',
  'resolveNaptr',
  'resolveNs',
  'resolvePtr',
  'resolveSoa',
  'resolveSrv',
  'resolveTxt',
  'reverse',
]);

/** Keyed by the bare module name: `node:` is stripped before the lookup. */
const callbackGroups: ReadonlyMap<string, CallbackApiGroup> = new Map([
  ['fs', { apis: fsApis, promiseModule: 'node:fs/promises' }],
  ['dns', { apis: dnsApis, promiseModule: 'node:dns/promises' }],
  ['child_process', { apis: new Set(['exec', 'execFile']) }],
]);

/** What a local name in this file is bound to, when it is a callback API. */
type CallbackApi = {
  /** Bare module name, for the message (`fs`, `dns`, `child_process`). */
  readonly moduleName: string;
  /** The API name inside that module. */
  readonly api: string;
  readonly group: CallbackApiGroup;
};

function groupOf(
  specifier: string,
): { moduleName: string; group: CallbackApiGroup } | undefined {
  const moduleName = specifier.replace(/^node:/, '');
  const group = callbackGroups.get(moduleName);
  return group ? { moduleName, group } : undefined;
}

export const preferNodePromises: LinterRule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Fail on callback-style calls to Node APIs that ship a promise API (fs, dns, child_process)',
    },
    messages: {
      preferPromiseApi:
        'Use `{{promiseModule}}` instead of the callback `{{api}}()` — the promise API covers it.',
      preferPromisify:
        '`{{api}}()` takes a callback and has no promise module: wrap it with `util.promisify`.',
      promisifyPromiseModule:
        '`{{api}}` has a promise module: import `{{promiseModule}}` instead of promisifying the callback.',
    },
  },
  create(context) {
    // `import { readFile } from 'node:fs'` (and `as` aliases).
    const namedBindings = new Map<string, CallbackApi>();
    // `import fs from 'node:fs'` / `import * as fs from 'node:fs'`.
    const namespaceBindings = new Map<
      string,
      { moduleName: string; group: CallbackApiGroup }
    >();
    // Local names bound to `promisify` from `node:util` (named or namespace).
    const promisifyNames = new Set<string>();
    const utilNamespaces = new Set<string>();

    /**
     * Resolve a callee or a promisified argument to a callback API of a
     * tracked module: a named import's local name, or `namespace.api` for a
     * default/namespace import. `fs.promises.readFile` resolves to nothing —
     * `fs.promises` is a member expression, not a tracked binding.
     */
    function resolveApi(node: Nameable): CallbackApi | undefined {
      if (node.type === 'Identifier') {
        return namedBindings.get(node.name);
      }
      if (node.type !== 'MemberExpression' || node.computed) {
        return undefined;
      }
      const object = node.object;
      const property = node.property;
      if (object.type !== 'Identifier' || property.type !== 'Identifier') {
        return undefined;
      }
      const namespace = namespaceBindings.get(object.name);
      const api = property.name;
      if (!namespace || !namespace.group.apis.has(api)) {
        return undefined;
      }
      return { ...namespace, api };
    }

    /** `promisify(...)` or `util.promisify(...)`. */
    function isPromisifyCallee(callee: CallNode['callee']): boolean {
      if (callee.type === 'Identifier') {
        return promisifyNames.has(callee.name);
      }
      return (
        callee.type === 'MemberExpression' &&
        !callee.computed &&
        callee.object.type === 'Identifier' &&
        utilNamespaces.has(callee.object.name) &&
        callee.property.type === 'Identifier' &&
        callee.property.name === 'promisify'
      );
    }

    function reportCall(node: CallNode, hit: CallbackApi) {
      const detail = { api: `${hit.moduleName}.${hit.api}` };
      if (!hit.group.promiseModule) {
        context.report({ node, messageId: 'preferPromisify', data: detail });
        return;
      }
      context.report({
        node,
        messageId: 'preferPromiseApi',
        data: { ...detail, promiseModule: hit.group.promiseModule },
      });
    }

    /**
     * One binding an import declaration introduces: `promisify` and the util
     * namespace it can be called on are tracked for the promisify check, a
     * named import of a tracked module's callback API registers that API, and
     * the default or `* as` form registers the whole group.
     */
    function registerImport(source: string, specifier: ImportBinding) {
      const local = specifier.local.name;

      if (source === 'node:util' || source === 'util') {
        if (specifier.type === 'ImportSpecifier') {
          if (importedName(specifier.imported) === 'promisify') {
            promisifyNames.add(local);
          }
        } else {
          utilNamespaces.add(local);
        }
        return;
      }

      const tracked = groupOf(source);
      if (!tracked) return;

      if (specifier.type !== 'ImportSpecifier') {
        namespaceBindings.set(local, tracked);
        return;
      }
      // `import { promises as fsp } from 'node:fs'` is the promise API
      // itself — never a callback binding.
      const api = importedName(specifier.imported);
      if (!api || !tracked.group.apis.has(api)) return;
      namedBindings.set(local, { ...tracked, api });
    }

    return {
      ImportDeclaration(node: ImportNode) {
        // Bindings are tracked flat by name, without scope analysis, so a
        // type-only import must never register: `import type { stat } from
        // 'node:fs'` says nothing about a local `stat()` call.
        if (node.importKind === 'type') return;

        for (const specifier of node.specifiers) {
          // Only a named specifier can be type-only on its own
          // (`import { type stat } from 'node:fs'`); the default and
          // namespace forms have no `importKind`.
          if (specifier.type === 'ImportSpecifier' && specifier.importKind === 'type') {
            continue;
          }
          registerImport(node.source.value, specifier);
        }
      },

      CallExpression(node: CallNode) {
        const hit = resolveApi(node.callee);
        if (hit) {
          reportCall(node, hit);
          return;
        }

        // `promisify(fs.readFile)` is only reported when the promisified
        // function has a promise module of its own.
        if (!isPromisifyCallee(node.callee)) return;
        const promisified = node.arguments[0];
        if (!promisified) return;
        const promisifiedApi = resolveApi(promisified);
        if (!promisifiedApi?.group.promiseModule) return;
        context.report({
          node,
          messageId: 'promisifyPromiseModule',
          data: {
            api: `${promisifiedApi.moduleName}.${promisifiedApi.api}`,
            promiseModule: promisifiedApi.group.promiseModule,
          },
        });
      },
    };
  },
};

/**
 * The name an import specifier asks for. Only identifier-named specifiers are
 * matched — a string-named import (`import { "readFile" as read }`) names no
 * API of its own.
 */
function importedName(name: ImportSpecifierNode['imported']): string | undefined {
  return name.type === 'Identifier' ? name.name : undefined;
}
