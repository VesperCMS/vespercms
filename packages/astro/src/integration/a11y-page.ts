import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import vm from 'node:vm';
import { BUILD_RULES, BUILD_RULE_IDS } from '@vespercms/core';

/*
 * Checks one built page's HTML with axe-core in jsdom. Apart from a11y.ts so
 * a worker (a11y-worker.ts) loads this and not the whole integration.
 */

const require = createRequire(import.meta.url);

export type A11yIssue = {
  /** axe-core's rule ID. */
  rule: string;
  /** `error` for axe's critical and serious impacts, `warning` for moderate and minor. */
  level: 'error' | 'warning';
  message: string;
  why: string;
  /** axe-core's own explanation of the rule. */
  help: string;
  /** A CSS selector for the element. */
  target: string;
  /** The element's opening HTML, shortened. */
  html: string;
};

type AxeNode = { target: unknown[]; html: string };
export type AxeViolation = {
  id: string;
  impact?: string | null;
  helpUrl: string;
  nodes: AxeNode[];
};
/** What axe-core adds to a page's window once its script has run there. */
type AxeRunner = {
  run: (context: unknown, options: object) => Promise<{ violations: AxeViolation[] }>;
};

/** Runs the build rules over one page's HTML, at the path it's served from. */
export type PageChecker = (html: string, url: string) => Promise<A11yIssue[]>;

/** The engine's name and versions, as the report gives them. Loads neither. */
export function engineName(): string {
  const versionOf = (file: string) =>
    (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version;
  const axe = versionOf(join(require.resolve('axe-core/axe.min.js'), '..', 'package.json'));
  return `axe-core ${axe} in jsdom ${versionOf(require.resolve('jsdom/package.json'))}`;
}

/** Loads jsdom and axe-core, which takes a second or so. */
export async function pageChecker(): Promise<PageChecker> {
  const { JSDOM, VirtualConsole } = await import('jsdom');
  const axePath = require.resolve('axe-core/axe.min.js');
  // Compiled once, run in each page's own context.
  const axe = new vm.Script(readFileSync(axePath, 'utf8'), { filename: 'axe.min.js' });
  return async (html, url) => {
    const dom = new JSDOM(html, {
      url: `http://localhost${url}`,
      runScripts: 'outside-only',
      virtualConsole: new VirtualConsole(),
    });
    const window = dom.window as typeof dom.window & { axe: AxeRunner };
    // jsdom has no layout. The page-level rules (one main landmark, one h1)
    // call these, and without them axe reports an error instead of a result.
    window.document.elementFromPoint = () => null;
    window.document.elementsFromPoint = () => [];
    try {
      axe.runInContext(dom.getInternalVMContext());
      const result = await window.axe.run(window.document, {
        runOnly: { type: 'rule', values: [...BUILD_RULE_IDS] },
        resultTypes: ['violations'],
      });
      return issuesOf(result.violations);
    } finally {
      window.close();
    }
  };
}

/** The issues axe found, in the studio's words. */
export function issuesOf(violations: readonly AxeViolation[]): A11yIssue[] {
  return violations.flatMap((violation) => {
    const rule = BUILD_RULES[violation.id];
    const level =
      violation.impact === 'critical' || violation.impact === 'serious' ? 'error' : 'warning';
    return violation.nodes.map((node) => ({
      rule: violation.id,
      level,
      message: rule?.message ?? violation.id,
      why: rule?.why ?? '',
      help: violation.helpUrl.replace(/\?application=.*$/, ''),
      target: node.target.map(String).join(' '),
      html: node.html.length > 200 ? `${node.html.slice(0, 199)}…` : node.html,
    }));
  });
}
