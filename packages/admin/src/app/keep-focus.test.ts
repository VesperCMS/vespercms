// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { standIn } from './keep-focus.ts';

const gone = (html: string) => {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild as HTMLElement;
};

describe('standIn', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="shell">
        <div role="tab" id="react-aria1-_r_2_-tab-details">Details</div>
        <textarea id="field.summary"></textarea>
        <button>Open</button><button>Open</button>
        <div hidden><button>Save</button></div><button>Save</button>
      </div>
      <input id="elsewhere">`;
  });
  const shell = () => document.getElementById('shell') as HTMLElement;

  it('finds a field by its id', () => {
    expect(standIn(gone('<textarea id="field.summary"></textarea>'), shell())?.id).toBe(
      'field.summary',
    );
    expect(standIn(gone('<input id="elsewhere">'), shell())).toBeNull();
  });

  it('finds a tab whose id was made up, by its role and name', () => {
    const tab = gone('<div role="tab" id="react-aria1-_r_9_-tab-details">Details</div>');
    expect(standIn(tab, shell())?.textContent).toBe('Details');
  });

  it('skips a hidden form, and picks neither of two alike', () => {
    expect(standIn(gone('<button>Save</button>'), shell())?.closest('[hidden]')).toBeNull();
    expect(standIn(gone('<button>Save</button>'), shell())).not.toBeNull();
    expect(standIn(gone('<button>Open</button>'), shell())).toBeNull();
  });
});
