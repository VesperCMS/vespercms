import { forgetAll } from './keep.ts';
import { TASKS, type Demo, type Task } from './store.ts';
import { SITE, type DemoShell } from './window.ts';

/*
 * The page around the studio: a bar that says what this is, a short list of
 * things to try, and the published site when someone goes to look at it.
 */

/** Until anyone can sign up, people ask for an invitation there. */
const INVITATION = 'https://vespercms.com/invitation/';
const ADDRESS = 'larkspur.example';

function find(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`The demo's page has no #${id}.`);
  return element;
}

let studio = find('studio') as HTMLIFrameElement;
const visit = find('visit');
const page = find('page') as HTMLIFrameElement;
const tasks = find('tasks');
const tasksButton = find('tasks-button') as HTMLButtonElement;
const dialog = find('dialog') as HTMLDialogElement;
let demo: Demo | null = null;
/** The list opens by itself once: the studio starts again as it leaves Forms. */
let greeted = false;
/** Where "Back to the studio" leads, when that's not where the visitor was. */
let backTo: string | null = null;

// --- Things to try ------------------------------------------------------------

/** As in the studio (preview/store.ts): the page shows beside the form from here up. */
const beside = window.matchMedia('(min-width: 72rem)');

const WORDS: Record<Task, { title: string; hint: string; go: () => void }> = {
  headline: {
    title: 'Change the headline',
    hint: beside.matches
      ? 'Click the big words on the page, then type. The page follows you.'
      : 'Type a new title for the home page. It saves itself as a draft.',
    go: () => {
      open('#/c/pages/e/index');
    },
  },
  publish: {
    title: 'Publish it and look',
    hint: 'Press Publish, then “View it” to see the site as a visitor does.',
    go: () => {
      open('#/c/pages/e/index');
    },
  },
  section: {
    title: 'Add a section',
    hint: 'Under Sections in the home page’s form, add questions, a picture or a form.',
    go: () => {
      open('#/c/pages/e/index');
    },
  },
  book: {
    title: 'Book a class, then read it',
    hint: 'Send the form on the site. It arrives in the studio, under Forms.',
    go: () => {
      show(`${SITE}classes/#vesper-form-booking-1`);
      backTo = '#/forms/f/booking';
    },
  },
  answer: {
    title: 'Answer a colleague',
    hint: 'Ines changed the concert’s page and is waiting for your yes.',
    go: () => {
      open('#/changes');
    },
  },
};

const rows = new Map<Task, { item: HTMLElement; state: HTMLElement }>();
for (const task of TASKS) {
  const { title, hint, go } = WORDS[task];
  const item = (find('task') as HTMLTemplateElement).content.firstElementChild?.cloneNode(true);
  if (!(item instanceof HTMLElement)) continue;
  const part = (name: string) => item.querySelector<HTMLElement>(`[data-${name}]`);
  part('title')?.replaceChildren(title);
  part('hint')?.replaceChildren(hint);
  const state = part('state');
  if (state) rows.set(task, { item, state });
  item.querySelector('button')?.addEventListener('click', go);
  find('task-list').append(item);
}

function showTasks(on: boolean): void {
  tasks.hidden = !on;
  tasksButton.setAttribute('aria-expanded', String(on));
}

async function count(): Promise<void> {
  if (!demo) return;
  const done = await demo.done();
  for (const [task, { item, state }] of rows) {
    item.toggleAttribute('data-done', done[task]);
    state.textContent = done[task] ? ' (done)' : '';
  }
  const finished = TASKS.filter((task) => done[task]).length;
  find('count').textContent = `${String(finished)} of ${String(TASKS.length)}`;
}

tasksButton.addEventListener('click', () => {
  showTasks(Boolean(tasks.hidden));
});
const closeTasks = () => {
  showTasks(false);
  tasksButton.focus();
};
find('tasks-close').addEventListener('click', closeTasks);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !tasks.hidden && !dialog.open) closeTasks();
});
// Pressing anything in the studio puts the list away: it lies over the preview.
window.addEventListener('blur', () => {
  if (document.activeElement === studio) showTasks(false);
});

// --- The studio and the site ------------------------------------------------------

/** Shows a screen of the studio. */
function open(hash: string): void {
  showTasks(false);
  leave();
  if (studio.contentWindow) studio.contentWindow.location.hash = hash;
  studio.focus();
}

/** Shows the published site. The studio stays as it is underneath, out of reach. */
function show(path: string): void {
  showTasks(false);
  backTo = null;
  visit.hidden = false;
  studio.inert = true;
  page.contentWindow?.location.replace(path);
  find('back').focus();
}

function leave(): void {
  if (visit.hidden) return;
  visit.hidden = true;
  studio.inert = false;
  page.contentWindow?.location.replace('about:blank');
}

page.addEventListener('load', () => {
  const path = page.contentWindow?.location.pathname ?? '';
  if (!path.startsWith(SITE)) return;
  const rest = path.slice(SITE.length).replace(/\/$/, '');
  find('address').textContent = rest ? `${ADDRESS}/${rest}` : ADDRESS;
});
find('back').addEventListener('click', () => {
  if (backTo !== null) {
    open(backTo);
    return;
  }
  leave();
  studio.focus();
});

// --- Questions ---------------------------------------------------------------------

type Question = { title: string; text: string; no?: string; yes: string; then?: () => void };
let then: (() => void) | undefined;

function ask(question: Question): void {
  find('dialog-title').textContent = question.title;
  find('dialog-text').textContent = question.text;
  const no = find('dialog-no');
  no.hidden = question.no === undefined;
  no.textContent = question.no ?? '';
  find('dialog-yes').textContent = question.yes;
  then = question.then;
  dialog.showModal();
}
find('dialog-no').addEventListener('click', () => {
  dialog.close();
});
find('dialog-yes').addEventListener('click', () => {
  dialog.close();
  then?.();
});

/** Forgets everything in this browser, and opens the studio again. */
async function begin(): Promise<void> {
  await demo?.startOver();
  leave();
  demo = null;
  greeted = false;
  // A new frame: the browser would ask first before an old one with something
  // unsaved went anywhere.
  const next = studio.cloneNode() as HTMLIFrameElement;
  studio.remove();
  // Words that aren't saved yet: the studio keeps those itself, for a visitor who comes back.
  window.sessionStorage.clear();
  await forgetAll().catch(() => undefined);
  visit.before(next);
  studio = next;
}

function startOver(): void {
  showTasks(false);
  ask({
    title: 'Start over?',
    text: 'Everything you changed here goes, and the site is as it was.',
    no: 'Keep my changes',
    yes: 'Start over',
    then: () => void begin(),
  });
}
for (const button of document.querySelectorAll('[data-start-over]'))
  button.addEventListener('click', startOver);

find('use').addEventListener('click', () => {
  showTasks(false);
  ask({
    title: 'Use Vesper on your own site',
    text: 'You connect an Astro site from GitHub, and edit it just like this one. Accounts are by invitation for now, so tell us about your site and we’ll write to you.',
    no: 'Keep trying',
    yes: 'Ask for an invitation',
    then: () => {
      window.open(INVITATION, '_blank', 'noopener');
    },
  });
});

const shell: DemoShell = {
  shows: 'published',
  demo: () => demo,
  ready: (ready) => {
    demo = ready;
    ready.subscribe(() => void count());
    void count();
    // A link to a page of the site, opened in a tab of its own.
    const asked = new URLSearchParams(window.location.search).get('page');
    if (asked?.startsWith('/')) {
      window.history.replaceState(null, '', '/');
      show(`${SITE}${asked.slice(1)}`);
    } else if (beside.matches && !greeted) showTasks(true);
    greeted = true;
  },
  failed: () => {
    find('failed').hidden = false;
  },
  visit: show,
  startOver,
  switchedOff: () => {
    ask({
      title: 'Not in the demo',
      text: 'This opens one of Vesper’s own pages, for your account and your site’s keys. They need a real site.',
      yes: 'OK',
    });
  },
};
window.vesperDemo = shell;
// Only now: the studio's page looks for this one as it starts.
studio.src = '/studio/';
