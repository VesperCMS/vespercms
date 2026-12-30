import { parentPort } from 'node:worker_threads';
import { pageChecker } from './a11y-page.ts';

/* One of the threads a11y-pages.ts starts: checks the pages it's sent, one at a time. */

const checker = pageChecker();
parentPort?.on('message', (page: { html: string; url: string }) => {
  // A rejection ends the worker with an 'error' event, and the page is then checked outside it.
  void checker
    .then((check) => check(page.html, page.url))
    .then((issues) => parentPort?.postMessage(issues));
});
