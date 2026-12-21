// Building blocks shared by several screens.

import { fmt0 } from '../lib/format';
import type { Nutrients } from '../lib/model';
import { NUTRIENT_KEYS } from '../lib/model';
import { deviationPercent, deviationStatus } from '../lib/targets';
import { el, type Child } from './dom';

export const NUTRIENT_LABELS: Record<keyof Nutrients, string> = {
  kcal: 'Calorieën',
  protein: 'Eiwitten',
  fibre: 'Vezels',
  fat: 'Vetten',
  carbs: 'Koolhydraten',
};

export function unit(key: keyof Nutrients): string {
  return key === 'kcal' ? 'kcal' : 'g';
}

export function header(title: string, opts: { back?: string; subtitle?: string } = {}): HTMLElement {
  return el(
    'header',
    { class: 'screen-header' },
    opts.back ? el('a', { class: 'back', href: opts.back, 'aria-label': 'Terug' }, '‹ Terug') : null,
    el('h1', null, title),
    opts.subtitle ? el('p', { class: 'subtitle' }, opts.subtitle) : null,
  );
}

export function card(...children: Child[]): HTMLElement {
  return el('section', { class: 'card' }, ...children);
}

/** The five targets as a simple table. */
export function targetTable(target: Nutrients): HTMLElement {
  return el(
    'table',
    { class: 'nutrients' },
    el(
      'tbody',
      null,
      NUTRIENT_KEYS.map((key) =>
        el(
          'tr',
          null,
          el('th', { scope: 'row' }, NUTRIENT_LABELS[key]),
          el('td', null, `${fmt0(target[key])} ${unit(key)}`),
        ),
      ),
    ),
  );
}

/** Target, actual and deviation for each of the five values, coloured green/orange/red. */
export function comparisonTable(target: Nutrients, actual: Nutrients): HTMLElement {
  return el(
    'table',
    { class: 'nutrients compare' },
    el('thead', null, el('tr', null, el('th', null, ''), el('th', null, 'Doel'), el('th', null, 'Werkelijk'), el('th', null, 'Afwijking'))),
    el(
      'tbody',
      null,
      NUTRIENT_KEYS.map((key) => {
        const status = deviationStatus(actual[key], target[key]);
        const pct = deviationPercent(actual[key], target[key]);
        return el(
          'tr',
          null,
          el('th', { scope: 'row' }, NUTRIENT_LABELS[key]),
          el('td', null, `${fmt0(target[key])} ${unit(key)}`),
          el('td', null, `${fmt0(actual[key])} ${unit(key)}`),
          el('td', { class: `dev dev-${status}` }, `${pct >= 0 ? '+' : ''}${fmt0(pct)}%`),
        );
      }),
    ),
  );
}

export function notice(kind: 'info' | 'warn' | 'error', ...children: Child[]): HTMLElement {
  return el('div', { class: `notice notice-${kind}`, role: kind === 'error' ? 'alert' : 'note' }, ...children);
}

export const DISCLAIMER =
  'Bordwijs geeft schattingen en is geen medisch advies. Overleg bij twijfel, zwangerschap, ' +
  'een ziekte of medicijngebruik eerst met je huisarts of een diëtist.';
