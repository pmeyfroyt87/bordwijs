// "Meer": Claude settings, usage and cost, backups, storage and the disclaimer.

import { backupFileName, buildBackup, parseBackup } from '../lib/backup';
import { DEFAULT_MODEL, MODELS, describeError, testConnection } from '../lib/claude';
import { deleteSetting, dumpAll, getAll, getSetting, replaceAll, setSetting } from '../lib/db';
import { fmt0, fmtDate } from '../lib/format';
import type { SettingRecord, UsageRecord } from '../lib/model';
import { card, DISCLAIMER, header, notice } from '../ui/components';
import { el, mount, toast } from '../ui/dom';

const usd = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });

export async function renderMore(root: HTMLElement, section?: string): Promise<void> {
  mount(
    root,
    header('Meer'),
    await claudeSection(),
    await usageSection(),
    await backupSection(),
    await storageSection(),
    card(
      el('h2', null, 'Over Bordwijs'),
      el('p', null, DISCLAIMER),
      el('p', { class: 'muted small' }, `Versie ${__APP_VERSION__}`),
    ),
  );
  if (section) document.getElementById(section)?.scrollIntoView({ block: 'start' });
}

async function claudeSection(): Promise<HTMLElement> {
  const savedKey = (await getSetting<string>('apiKey')) ?? '';
  const savedModel = (await getSetting<string>('model')) ?? DEFAULT_MODEL;
  const status = el('div', { 'aria-live': 'polite' });

  const keyInput = el('input', {
    type: 'password',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: savedKey ? 'Sleutel is opgeslagen' : 'sk-ant-…',
    'aria-label': 'API-sleutel',
  });

  const modelSelect = el(
    'select',
    {
      'aria-label': 'Model',
      onchange: async () => {
        await setSetting('model', modelSelect.value);
        toast('Model opgeslagen');
      },
    },
    MODELS.map((m) => el('option', { value: m.id, selected: m.id === savedModel }, m.label)),
  );

  async function runTest(key: string): Promise<void> {
    mount(status, el('p', { class: 'muted' }, 'Verbinding testen…'));
    try {
      const name = await testConnection(key, modelSelect.value);
      mount(status, notice('info', `Het werkt. Bordwijs gebruikt ${name}.`));
    } catch (err) {
      mount(status, notice('error', await describeError(err)));
    }
  }

  return el(
    'section',
    { class: 'card', id: 'claude' },
    el('h2', null, 'Claude'),
    el('p', { class: 'small' },
      'Bordwijs gebruikt je eigen API-sleutel. Die blijft alleen op deze telefoon en gaat nooit mee in een back-up. ',
      'Maak een sleutel in de Claude Console (platform.claude.com) en stel daar een maandlimiet in.',
    ),
    el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'API-sleutel'), keyInput),
    el('div', { class: 'row' },
      el('button', {
        class: 'btn btn-primary',
        type: 'button',
        onclick: async () => {
          const key = keyInput.value.trim();
          if (!key) {
            mount(status, notice('error', 'Plak eerst je sleutel in het veld.'));
            return;
          }
          await setSetting('apiKey', key);
          keyInput.value = '';
          keyInput.placeholder = 'Sleutel is opgeslagen';
          toast('Sleutel opgeslagen');
          await runTest(key);
        },
      }, 'Opslaan en testen'),
      savedKey
        ? el('button', {
            class: 'btn',
            type: 'button',
            onclick: async () => {
              const key = await getSetting<string>('apiKey');
              if (key) await runTest(key);
            },
          }, 'Test')
        : null,
    ),
    savedKey
      ? el('button', {
          class: 'btn btn-link',
          type: 'button',
          onclick: async () => {
            if (!confirm('API-sleutel van deze telefoon verwijderen?')) return;
            await deleteSetting('apiKey');
            toast('Sleutel verwijderd');
            location.reload();
          },
        }, 'Sleutel verwijderen')
      : null,
    status,
    el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Model'), modelSelect),
  );
}

async function usageSection(): Promise<HTMLElement> {
  const usage = await getAll<UsageRecord>('usage');
  if (usage.length === 0) {
    return card(el('h2', null, 'Gebruik en kosten'), el('p', { class: 'muted' }, 'Nog geen verzoeken aan Claude.'));
  }
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = usage.filter((u) => u.at.startsWith(month));
  const total = (list: UsageRecord[]) => list.reduce((s, u) => s + u.costUsd, 0);
  const tokens = (list: UsageRecord[]) => list.reduce((s, u) => s + u.inputTokens + u.outputTokens + u.cacheReadTokens + u.cacheWriteTokens, 0);
  return card(
    el('h2', null, 'Gebruik en kosten'),
    el('table', { class: 'nutrients' },
      el('tbody', null,
        el('tr', null, el('th', null, 'Deze maand'), el('td', null, `${thisMonth.length} verzoeken · ${fmt0(tokens(thisMonth))} tokens · ${usd.format(total(thisMonth))}`)),
        el('tr', null, el('th', null, 'Totaal'), el('td', null, `${usage.length} verzoeken · ${fmt0(tokens(usage))} tokens · ${usd.format(total(usage))}`)),
      ),
    ),
    el('p', { class: 'muted small' }, 'Geschat met de prijslijst van Anthropic. De Claude Console toont het echte bedrag.'),
  );
}

async function backupSection(): Promise<HTMLElement> {
  const lastBackupAt = await getSetting<string>('lastBackupAt');
  const status = el('div', { 'aria-live': 'polite' });

  const fileInput = el('input', {
    type: 'file',
    accept: 'application/json,.json',
    class: 'visually-hidden',
    'aria-label': 'Kies een back-upbestand',
    onchange: async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        const backup = parseBackup(await file.text());
        const when = backup.exportedAt ? fmtDate(backup.exportedAt) : 'onbekende datum';
        if (!confirm(`Alle gegevens op deze telefoon vervangen door de back-up van ${when}? Dit kan niet ongedaan worden.`)) return;
        // Keep this phone's own settings (API key, backup dates).
        const current = await getAll<SettingRecord>('settings');
        const keep = current.filter((s) => s.id === 'apiKey' || s.id === 'lastBackupAt' || s.id === 'backupReminderSnoozedUntil');
        await replaceAll({ ...backup.stores, settings: [...backup.stores.settings, ...keep] });
        toast('Back-up teruggezet');
        location.hash = '#/vandaag';
      } catch (err) {
        mount(status, notice('error', err instanceof Error ? err.message : String(err)));
      }
    },
  });

  return el(
    'section',
    { class: 'card', id: 'backup' },
    el('h2', null, 'Back-up'),
    el('p', { class: 'small' },
      'Je gegevens staan alleen op deze telefoon. Maak elke maand een back-up en bewaar die bijvoorbeeld in Bestanden of iCloud Drive.',
    ),
    el('p', { class: 'muted small' }, lastBackupAt ? `Laatste back-up: ${fmtDate(lastBackupAt)}` : 'Nog geen back-up gemaakt.'),
    el('div', { class: 'row' },
      el('button', { class: 'btn btn-primary', type: 'button', onclick: () => makeBackup(status) }, 'Back-up maken'),
      el('button', { class: 'btn', type: 'button', onclick: () => fileInput.click() }, 'Back-up terugzetten'),
    ),
    fileInput,
    status,
  );
}

async function makeBackup(status: HTMLElement): Promise<void> {
  const now = new Date();
  const backup = buildBackup(await dumpAll(), now);
  const file = new File([JSON.stringify(backup, null, 1)], backupFileName(now), { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      // On iPhone this opens the share sheet: choose "Bewaar in Bestanden".
      await navigator.share({ files: [file], title: 'Bordwijs back-up' });
    } else {
      const url = URL.createObjectURL(file);
      const a = el('a', { href: url, download: file.name });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
    await setSetting('lastBackupAt', now.toISOString());
    await deleteSetting('backupReminderSnoozedUntil');
    mount(status, notice('info', `Back-up gemaakt: ${file.name}`));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return; // cancelled in the share sheet
    mount(status, notice('error', `Back-up maken lukte niet: ${err instanceof Error ? err.message : String(err)}`));
  }
}

async function storageSection(): Promise<HTMLElement> {
  const persisted = (await navigator.storage?.persisted?.()) ?? false;
  return card(
    el('h2', null, 'Opslag'),
    persisted
      ? el('p', { class: 'small' }, 'De browser bewaart je gegevens blijvend.')
      : el('p', { class: 'small' },
          'De browser heeft nog geen blijvende opslag toegezegd. Gebruik Bordwijs vanaf je beginscherm en maak regelmatig een back-up.',
        ),
  );
}
