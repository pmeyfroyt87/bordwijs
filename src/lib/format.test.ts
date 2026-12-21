import { describe, expect, it } from 'vitest';
import { fmtInput, localDate, parseList, parseNumber } from './format';

describe('parseNumber', () => {
  it('reads a decimal comma and a decimal point', () => {
    expect(parseNumber('72,5')).toBe(72.5);
    expect(parseNumber('72.5')).toBe(72.5);
    expect(parseNumber(' 180 ')).toBe(180);
  });

  it('accepts a number still being typed', () => {
    expect(parseNumber('72,')).toBe(72);
  });

  it('returns null for empty or invalid input', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('7,2,5')).toBeNull();
  });
});

describe('fmtInput', () => {
  it('writes a decimal comma without thousands separator', () => {
    expect(fmtInput(72.5)).toBe('72,5');
    expect(fmtInput(1850)).toBe('1850');
    expect(fmtInput(1.6)).toBe('1,6');
  });
});

describe('parseList', () => {
  it('splits on commas and drops empty items', () => {
    expect(parseList('pinda, schaaldieren ,, ')).toEqual(['pinda', 'schaaldieren']);
  });
});

describe('localDate', () => {
  it('formats as YYYY-MM-DD in local time', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
