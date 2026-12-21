import { describe, expect, it } from 'vitest';
import { BackupError, backupFileName, buildBackup, needsBackupReminder, parseBackup } from './backup';
import { STORES, type StoreName } from './db';

function emptyStores(): Record<StoreName, unknown[]> {
  return Object.fromEntries(STORES.map((s) => [s, []])) as unknown as Record<StoreName, unknown[]>;
}

describe('buildBackup', () => {
  it('contains every store and leaves out the API key and backup dates', () => {
    const stores = emptyStores();
    stores.profiles = [{ id: 'p1', name: 'A' }];
    stores.settings = [
      { id: 'apiKey', value: 'sk-ant-secret' },
      { id: 'model', value: 'claude-opus-5-5' },
      { id: 'lastBackupAt', value: '2026-01-01T00:00:00Z' },
    ];
    const backup = buildBackup(stores, new Date('2026-12-21T10:00:00Z'));
    expect(backup.app).toBe('bordwijs');
    expect(Object.keys(backup.stores).sort()).toEqual([...STORES].sort());
    expect(backup.stores.profiles).toEqual([{ id: 'p1', name: 'A' }]);
    expect(backup.stores.settings).toEqual([{ id: 'model', value: 'claude-opus-5-5' }]);
    expect(JSON.stringify(backup)).not.toContain('sk-ant-secret');
  });
});

describe('parseBackup', () => {
  const valid = () => buildBackup({ ...emptyStores(), profiles: [{ id: 'p1' }] }, new Date('2026-12-21T10:00:00Z'));

  it('reads a backup it made itself', () => {
    const parsed = parseBackup(JSON.stringify(valid()));
    expect(parsed.stores.profiles).toEqual([{ id: 'p1' }]);
    expect(parsed.exportedAt).toBe('2026-12-21T10:00:00.000Z');
  });

  it('fills in stores missing from an older backup', () => {
    const old = valid() as unknown as { stores: Record<string, unknown> };
    delete old.stores.shopping;
    expect(parseBackup(JSON.stringify(old)).stores.shopping).toEqual([]);
  });

  it('drops an API key that somehow ended up in the file', () => {
    const b = valid();
    b.stores.settings = [{ id: 'apiKey', value: 'x' }];
    expect(parseBackup(JSON.stringify(b)).stores.settings).toEqual([]);
  });

  it('rejects files that are not a Bordwijs backup', () => {
    expect(() => parseBackup('not json')).toThrow(BackupError);
    expect(() => parseBackup('{"app":"other"}')).toThrow(/geen Bordwijs/);
    expect(() => parseBackup(JSON.stringify({ ...valid(), format: 99 }))).toThrow(/nieuwere versie/);
    expect(() => parseBackup(JSON.stringify({ ...valid(), stores: null }))).toThrow(/beschadigd/);
    const bad = valid();
    (bad.stores as Record<string, unknown>).profiles = [{ name: 'no id' }];
    expect(() => parseBackup(JSON.stringify(bad))).toThrow(/beschadigd/);
  });
});

describe('backupFileName', () => {
  it('uses the local date', () => {
    expect(backupFileName(new Date(2026, 11, 21, 23, 30))).toBe('bordwijs-backup-2026-12-21.json');
  });
});

describe('needsBackupReminder', () => {
  const now = new Date('2026-12-21T10:00:00Z');

  it('stays quiet without data', () => {
    expect(needsBackupReminder({ now, hasData: false })).toBe(false);
  });

  it('reminds 30 days after the last backup', () => {
    expect(needsBackupReminder({ now, hasData: true, lastBackupAt: '2026-11-22T10:00:00Z' })).toBe(false);
    expect(needsBackupReminder({ now, hasData: true, lastBackupAt: '2026-11-21T10:00:00Z' })).toBe(true);
  });

  it('counts from the first use when there never was a backup', () => {
    expect(needsBackupReminder({ now, hasData: true, firstUseAt: '2026-12-01T10:00:00Z' })).toBe(false);
    expect(needsBackupReminder({ now, hasData: true, firstUseAt: '2026-11-01T10:00:00Z' })).toBe(true);
  });

  it('stays quiet while snoozed', () => {
    expect(
      needsBackupReminder({ now, hasData: true, lastBackupAt: '2026-01-01T00:00:00Z', snoozedUntil: '2026-12-25T00:00:00Z' }),
    ).toBe(false);
  });
});
