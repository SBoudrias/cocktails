/**
 * This repo's oxlint JS plugin, loaded from `.oxlintrc.json` through
 * `jsPlugins` as `./packages/oxlint-plugin/src/plugin.ts` — the rules here
 * run on every JS/TS/JSX file `yarn lint` covers, alongside the stock Rust
 * plugins.
 *
 * `no-conflict-markers` fails on left-behind merge-conflict marker lines
 * (a resolution script once stripped the angle markers and kept the diff3
 * base section, which compiled as JSX text and rendered raw on the
 * homepage). Non-JS files are covered by `scan-conflicts.ts`, the last step
 * of the root lint script.
 *
 * `no-state-mutation` fails on a function mutating the state it is handed —
 * a mutating method call or assignment rooted at a parameter of the enclosing
 * function (see `noStateMutation.ts`). Locals, module-scope bindings and
 * reduce accumulators stay silent.
 *
 * `no-passthrough-wrapper` fails on a named function whose whole body is one
 * forwarding call to another function — `const a = (x) => b(x)` adds a name,
 * not behaviour (see `noPassthroughWrapper.ts`).
 *
 * `no-history-comments` fails on a code comment carrying an issue or PR
 * number — a comment speaks to a fresh reader, and the thread it points at
 * is not in the file (see `noHistoryComments.ts`).
 */
import { findConflictMarkers } from './detect.ts';
import { noHistoryComments } from './noHistoryComments.ts';
import { noPassthroughWrapper } from './noPassthroughWrapper.ts';
import { noStateMutation } from './noStateMutation.ts';
import { preferNodePromises } from './preferNodePromises.ts';

// Minimal shape of the oxlint rule context this rule uses; see
// node_modules/oxlint/dist/plugins-dev.d.ts for the full interface.
type RuleContext = {
  readonly sourceCode: {
    getLines(): readonly string[];
  };
  report(diagnostic: {
    loc: {
      start: { line: number; column: number };
      end: { line: number; column: number };
    };
    messageId: string;
    data: { marker: string };
  }): void;
};

export const noConflictMarkers = {
  meta: {
    type: 'problem' as const,
    docs: {
      description:
        'Fail on left-behind merge-conflict marker lines (start, base, separator and end)',
    },
    messages: {
      conflictMarker:
        'Left-behind merge conflict marker {{marker}} — resolve the conflict and remove the markers.',
    },
  },
  create(context: RuleContext) {
    return {
      Program() {
        for (const marker of findConflictMarkers(context.sourceCode.getLines())) {
          context.report({
            loc: {
              start: { line: marker.line, column: 0 },
              end: { line: marker.line, column: marker.text.length },
            },
            messageId: 'conflictMarker',
            data: { marker: marker.text },
          });
        }
      },
    };
  },
};

export default {
  meta: { name: 'repo' },
  rules: {
    'no-conflict-markers': noConflictMarkers,
    'no-history-comments': noHistoryComments,
    'no-passthrough-wrapper': noPassthroughWrapper,
    'no-state-mutation': noStateMutation,
    'prefer-node-promises': preferNodePromises,
  },
};
