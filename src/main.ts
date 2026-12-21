// Entry point: start-up, the tab bar and a small hash router
// (#/vandaag, #/koken, #/profielen, #/profiel/<id>, #/meer).

import './styles.css';
import { getSetting, openDb, setSetting } from './lib/db';
import { renderMore } from './screens/meer';
import { renderProfileEditor, renderProfiles } from './screens/profielen';
import { renderCooking, renderToday } from './screens/vandaag';
import { card, notice } from './ui/components';
import { el, mount } from './ui/dom';

const svgNs = 'http://www.w3.org/2000/svg';

/** Line icons for the tab bar, 24x24. */
const ICONS: Record<string, string[]> = {
  vandaag: ['M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M3 10h18', 'M8 3v4', 'M16 3v4'],
  koken: ['M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z', 'M2 11h2', 'M20 11h2', 'M9 3c-1 1.5 1 2.5 0 4', 'M14 3c-1 1.5 1 2.5 0 4'],
  profielen: ['M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', 'M4 21c0-4 4-6 8-6s8 2 8 6'],
  meer: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
};

function icon(name: string): SVGSVGElement {
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name]) {
    const path = document.createElementNS(svgNs, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

const TABS = [
  { route: 'vandaag', label: 'Vandaag' },
  { route: 'koken', label: 'Koken' },
  { route: 'profielen', label: 'Profielen' },
  { route: 'meer', label: 'Meer' },
];

const screen = el('main', { id: 'screen' });
const tabbar = el(
  'nav',
  { class: 'tabbar', 'aria-label': 'Hoofdmenu' },
  TABS.map((t) => el('a', { href: `#/${t.route}`, 'data-route': t.route }, icon(t.route), el('span', null, t.label))),
);

async function route(): Promise<void> {
  const [name = 'vandaag', param] = location.hash.replace(/^#\/?/, '').split('/');
  const tab = name === 'profiel' ? 'profielen' : name;
  for (const link of tabbar.querySelectorAll('a')) {
    if (link.dataset.route === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  try {
    switch (name) {
      case 'koken':
        renderCooking(screen);
        break;
      case 'profielen':
        await renderProfiles(screen);
        break;
      case 'profiel':
        await renderProfileEditor(screen, param ?? 'nieuw');
        break;
      case 'meer':
        await renderMore(screen, param);
        break;
      default:
        await renderToday(screen);
    }
  } catch (err) {
    console.error(err);
    mount(screen, card(notice('error', `Er ging iets mis: ${err instanceof Error ? err.message : String(err)}`)));
  }
  if (name !== 'meer' || !param) window.scrollTo(0, 0);
}

async function start(): Promise<void> {
  const app = document.getElementById('app')!;
  try {
    await openDb();
  } catch {
    mount(app, card(notice('error', 'Bordwijs kan hier geen gegevens opslaan. Open de app in Safari, niet in een privévenster.')));
    return;
  }
  // Ask the browser not to clear our data when the phone runs low on space.
  void navigator.storage?.persist?.();
  if (!(await getSetting('firstUseAt'))) await setSetting('firstUseAt', new Date().toISOString());

  mount(app, screen, tabbar);
  window.addEventListener('hashchange', () => void route());
  await route();
}

void start();
