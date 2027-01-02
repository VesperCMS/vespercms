// The hosted studio's page script (Phase 4.6), built by
// vite.hosted.config.ts: the studio, mounted with the settings the studio
// host wrote into the page (core's hostedStudioPage). The site's own code arrives later, from /_vesper/studio.js, and
// shares this build's React through the page's import map.
import './studio.css';
import { mountHostedStudio, type HostedStudioSettings } from './index.ts';

const element = document.getElementById('vesper-studio');
const settings = document.getElementById('vesper-settings')?.textContent;
if (element && settings) {
  // The build writes its ID over these words (vite.hosted.config.ts).
  mountHostedStudio(
    element,
    JSON.parse(settings) as HostedStudioSettings,
    '__VESPER_BUILD__',
  ).catch((error: unknown) => {
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent =
      'The studio couldn’t open this site. Check that the site has been deployed since Vesper was added to it, then reload.';
    element.replaceChildren(message);
    console.error(error);
  });
}
