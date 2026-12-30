import { describe, expect, it } from 'vitest';
import {
  asideOpening,
  editAsideOpening,
  longestAsideFence,
  readAsideOpening,
  widenAside,
} from './aside-tag.ts';
import { assembleBody, keepAll, parseBody } from './blocks.ts';

const BODY = `Intro at 12:30, see a:b.

:::tip[Did *you* know?]{icon="star"}
Some **text**.

- one
:::

After.
`;

const kinds = (body: string, asides = true) =>
  parseBody(body, 'md', { asides }).blocks.map((b) => [b.kind, b.type]);

describe('asides as blocks', () => {
  it('are containers of their own blocks, with the exact opening and closing', () => {
    const parsed = parseBody(BODY, 'md', { asides: true });
    expect(parsed.blocks.map((b) => b.kind)).toEqual(['markdown', 'tag', 'markdown']);
    const block = parsed.blocks[1];
    const tag = block?.tag;
    expect(BODY.slice(block?.start, tag?.openEnd)).toBe(':::tip[Did *you* know?]{icon="star"}');
    expect(BODY.slice(tag?.closeStart, block?.end)).toBe(':::');
    expect(tag?.children?.map((c) => c.type)).toEqual(['paragraph', 'list']);
    expect(assembleBody(parsed, keepAll(parsed))).toBe(BODY);
  });

  it('are plain text where the site has none', () => {
    expect(kinds(BODY, false).every(([kind]) => kind === 'markdown')).toBe(true);
  });

  it('read with Windows line endings, in MDX, and one inside another', () => {
    const windows = parseBody(BODY.replaceAll('\n', '\r\n'), 'md', { asides: true });
    expect(windows.blocks[1]?.tag?.children).toHaveLength(2);
    const nested = '::::note\n:::danger\nHot.\n:::\n::::\n';
    const outer = parseBody(nested, 'mdx', { asides: true }).blocks[0];
    expect(outer?.tag?.children?.[0]?.tag?.syntax).toBe('aside');
  });

  it('keep as written what the site doesn’t draw as a box, or that nothing closes', () => {
    expect(kinds(':::spoiler\nText.\n:::\n')).toEqual([['source', 'containerDirective']]);
    expect(kinds(':::note\nText.\n')).toEqual([['source', 'containerDirective']]);
    expect(kinds(':::note\n')).toEqual([['source', 'containerDirective']]);
  });

  it('leave the text around them, and a list that holds one, as they were', () => {
    expect(kinds('A :word here\n\n::leaf\n')).toEqual([
      ['markdown', 'paragraph'],
      ['markdown', 'paragraph'],
    ]);
    expect(kinds('1. Step\n\n   :::note\n   Text.\n   :::\n')).toEqual([['markdown', 'list']]);
  });
});

describe('an aside’s opening line', () => {
  it('is read in parts', () => {
    expect(readAsideOpening('::::caution[A \\] and [b]](x)')).toBeNull();
    expect(readAsideOpening(':::caution[A \\] and [b]]{icon="x"} ')).toEqual({
      colons: ':::',
      type: 'caution',
      title: 'A ] and [b]',
      attributes: '{icon="x"}',
    });
    expect(readAsideOpening(':::warning')).toBeNull();
    expect(readAsideOpening(':::note Title')).toBeNull();
  });

  it('changes one part and keeps the rest', () => {
    const open = '::::tip[Old]{icon="star"}';
    expect(editAsideOpening(open, [['type', 'danger']])).toBe('::::danger[Old]{icon="star"}');
    expect(editAsideOpening(open, [['title', 'New [one]']])).toBe(
      '::::tip[New [one]]{icon="star"}',
    );
    expect(editAsideOpening(open, [['title', 'A ] b']])).toBe('::::tip[A \\] b]{icon="star"}');
    expect(editAsideOpening(open, [['title', undefined]])).toBe('::::tip{icon="star"}');
    expect(editAsideOpening(':::note', [['title', 'Hi']])).toBe(':::note[Hi]');
    expect(editAsideOpening(open, [['type', 'warning']])).toBeNull();
    expect(asideOpening({})).toBe(':::note');
  });

  it('gets more colons than any line inside that would close it', () => {
    expect(longestAsideFence('a\n  ::::  \n::: b')).toBe(4);
    // Four spaces make it code in Markdown, and MDX has no such code.
    expect(longestAsideFence('    :::')).toBe(0);
    expect(longestAsideFence('    :::', true)).toBe(3);
    expect(widenAside(':::note[x]', ':::', 3)).toEqual({ open: '::::note[x]', close: '::::' });
    expect(widenAside('::::note', ':::::', 3)).toEqual({ open: '::::note', close: ':::::' });
  });
});
