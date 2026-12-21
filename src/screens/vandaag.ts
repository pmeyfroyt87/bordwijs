// "Vandaag": today's targets per person. The food log and the gym toggle are
// added here in phase 4.

import { needsBackupReminder, snoozeUntil } from '../lib/backup';
import { getSetting, setSetting } from '../lib/db';
import { fmt0, fmtWeekday } from '../lib/format';
import { MEAL_TYPES } from '../lib/model';
import { listProfiles } from '../lib/profiles';
import { dailyTarget, mealTargets } from '../lib/targets';
import { card, header, notice, targetTable } from '../ui/components';
import { el, mount } from '../ui/dom';
import { MEAL_LABELS } from './profielen';

export function isStandalone(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    matchMedia('(display-mode: standalone)').matches
  );
}

export async function renderToday(root: HTMLElement): Promise<void> {
  const [profiles, apiKey, reminder] = await Promise.all([
    listProfiles(),
    getSetting<string>('apiKey'),
    backupReminder(),
  ]);

  const installHint = isStandalone()
    ? null
    : notice(
        'info',
        el('strong', null, 'Zet Bordwijs op je beginscherm. '),
        'Tik in Safari op de deelknop (vierkant met pijl) en kies "Zet op beginscherm". Open Bordwijs daarna altijd via het icoon: ',
        'je gegevens in het icoon staan los van die in Safari.',
      );

  const setup =
    profiles.length === 0 || !apiKey
      ? card(
          el('h2', null, 'Aan de slag'),
          el(
            'ol',
            { class: 'steps' },
            el('li', { class: profiles.length > 0 ? 'done' : '' }, el('a', { href: '#/profiel/nieuw' }, 'Maak een profiel'), ' voor iedereen die meeëet.'),
            el('li', { class: apiKey ? 'done' : '' }, el('a', { href: '#/meer' }, 'Plak je Claude API-sleutel'), ' in Meer.'),
          ),
        )
      : null;

  mount(
    root,
    header('Vandaag', { subtitle: fmtWeekday() }),
    installHint,
    reminder,
    setup,
    profiles.map((p) => {
      const t = dailyTarget(p);
      const meals = mealTargets(t.nutrients, p.mealSplit);
      return card(
        el('div', { class: 'summary-head' },
          el('h2', null, p.name),
          el('a', { class: 'small', href: `#/profiel/${p.id}` }, 'Wijzig'),
        ),
        el('div', { class: 'muted' }, 'Dagdoel'),
        el('div', { class: 'big-number' }, `${fmt0(t.nutrients.kcal)} kcal`),
        targetTable(t.nutrients),
        el('div', { class: 'meal-chips' },
          MEAL_TYPES.map((m) => el('span', { class: 'chip' }, `${MEAL_LABELS[m]} ${fmt0(meals[m].kcal)}`)),
        ),
      );
    }),
  );
}

async function backupReminder(): Promise<HTMLElement | null> {
  const [firstUseAt, lastBackupAt, snoozedUntil, profiles] = await Promise.all([
    getSetting<string>('firstUseAt'),
    getSetting<string>('lastBackupAt'),
    getSetting<string>('backupReminderSnoozedUntil'),
    listProfiles(),
  ]);
  const show = needsBackupReminder({ now: new Date(), firstUseAt, lastBackupAt, snoozedUntil, hasData: profiles.length > 0 });
  if (!show) return null;
  const box = notice(
    'warn',
    el('strong', null, 'Tijd voor een back-up. '),
    'Je gegevens staan alleen op deze telefoon. ',
    el('div', { class: 'row' },
      el('a', { class: 'btn btn-small btn-primary', href: '#/meer/backup' }, 'Back-up maken'),
      el('button', {
        class: 'btn btn-small',
        type: 'button',
        onclick: async () => {
          await setSetting('backupReminderSnoozedUntil', snoozeUntil(new Date()));
          box.remove();
        },
      }, 'Later'),
    ),
  );
  return box;
}

export function renderCooking(root: HTMLElement): void {
  mount(
    root,
    header('Koken'),
    card(
      el('h2', null, 'Binnenkort'),
      el('p', null, 'Hier maak je straks foto’s van je ingrediënten (fase 2) en krijg je recepten met porties per persoon (fase 3).'),
    ),
  );
}
