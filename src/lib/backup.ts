// Backup file format and the monthly reminder. Pure functions; the screen in
// screens/meer.ts does the file handling and the database writes.

import { STORES, type StoreName } from './db';
import type { SettingRecord } from './model';

export const BACKUP_APP = 'bordwijs';
export const BACKUP_FORMAT = 1;

export interface Backup {
  app: typeof BACKUP_APP;
  format: number;
  exportedAt: string;
  stores: Record<StoreName, unknown[]>;
}

/**
 * Settings that never go into a backup file. The API key stays on the phone:
 * a backup may end up in iCloud or a chat, and the key would give access to
 * your Anthropic account. Backup dates belong to this phone, not to the data.
 */
const LOCAL_ONLY_SETTINGS = new Set(['apiKey', 'lastBackupAt', 'backupReminderSnoozedUntil']);

export function buildBackup(stores: Record<StoreName, unknown[]>, now: Date): Backup {
  const copy = {} as Record<StoreName, unknown[]>;
  for (const name of STORES) {
    const records = stores[name] ?? [];
    copy[name] =
      name === 'settings'
        ? records.filter((r) => !LOCAL_ONLY_SETTINGS.has((r as SettingRecord).id))
        : records;
  }
  return { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: now.toISOString(), stores: copy };
}

export class BackupError extends Error {}

/** Reads a backup file and checks that it is one of ours. Messages are in Dutch for the screen. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('Dit bestand is geen geldige back-up (geen JSON).');
  }
  if (typeof data !== 'object' || data === null || (data as Backup).app !== BACKUP_APP) {
    throw new BackupError('Dit bestand is geen Bordwijs-back-up.');
  }
  const backup = data as Backup;
  if (typeof backup.format !== 'number' || backup.format > BACKUP_FORMAT) {
    throw new BackupError('Deze back-up komt uit een nieuwere versie van Bordwijs. Werk de app eerst bij.');
  }
  if (typeof backup.stores !== 'object' || backup.stores === null) {
    throw new BackupError('Deze back-up is beschadigd: de gegevens ontbreken.');
  }
  const stores = {} as Record<StoreName, unknown[]>;
  for (const name of STORES) {
    const records = (backup.stores as Partial<Record<StoreName, unknown>>)[name] ?? [];
    if (!Array.isArray(records)) {
      throw new BackupError(`Deze back-up is beschadigd (${name}).`);
    }
    for (const record of records) {
      if (typeof record !== 'object' || record === null || typeof (record as { id?: unknown }).id !== 'string') {
        throw new BackupError(`Deze back-up is beschadigd (${name}).`);
      }
    }
    stores[name] = name === 'settings'
      ? records.filter((r) => !LOCAL_ONLY_SETTINGS.has((r as SettingRecord).id))
      : records;
  }
  return { app: BACKUP_APP, format: backup.format, exportedAt: String(backup.exportedAt ?? ''), stores };
}

export function backupFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `bordwijs-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const BACKUP_INTERVAL_DAYS = 30;
export const BACKUP_SNOOZE_DAYS = 7;

/**
 * Show the reminder when the last backup (or, if there never was one, the
 * first use) is 30 days or more ago, unless it was snoozed with "Later".
 */
export function needsBackupReminder(opts: {
  now: Date;
  firstUseAt?: string;
  lastBackupAt?: string;
  snoozedUntil?: string;
  hasData: boolean;
}): boolean {
  if (!opts.hasData) return false;
  if (opts.snoozedUntil && new Date(opts.snoozedUntil).getTime() > opts.now.getTime()) return false;
  const since = opts.lastBackupAt ?? opts.firstUseAt;
  if (!since) return true;
  return opts.now.getTime() - new Date(since).getTime() >= BACKUP_INTERVAL_DAYS * DAY_MS;
}

export function snoozeUntil(now: Date): string {
  return new Date(now.getTime() + BACKUP_SNOOZE_DAYS * DAY_MS).toISOString();
}
