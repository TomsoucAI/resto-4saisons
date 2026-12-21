import { describe, it, expect } from 'vitest';
import { toMinutes, computeStatus, torontoStamp, isClosureActive, getStatus } from './hours.js';

const schedule = [
  { ouvert: '06:00', ferme: '19:00' }, // dim
  { ouvert: null, ferme: null },       // lun
  { ouvert: null, ferme: null },       // mar
  { ouvert: '06:00', ferme: '20:00' }, // mer
  { ouvert: '06:00', ferme: '20:00' }, // jeu
  { ouvert: '06:00', ferme: '20:00' }, // ven
  { ouvert: '06:00', ferme: '20:00' }, // sam
];

describe('toMinutes', () => {
  it('converts HH:MM to minutes', () => {
    expect(toMinutes('06:00')).toBe(360);
    expect(toMinutes('16:30')).toBe(990);
  });
});

describe('computeStatus', () => {
  it('is open during hours', () => {
    const r = computeStatus(3, 720, schedule); // mercredi 12:00
    expect(r.open).toBe(true);
    expect(r.label).toBe('Ouvert · ferme à 20 h');
  });

  it('is closed before opening, same day', () => {
    const r = computeStatus(3, 300, schedule); // mercredi 05:00
    expect(r.open).toBe(false);
    expect(r.label).toBe('Fermé · ouvre à 6 h');
  });

  it('is closed after closing, points to next day as demain', () => {
    const r = computeStatus(3, 1260, schedule); // mercredi 21:00
    expect(r.open).toBe(false);
    expect(r.label).toBe('Fermé · ouvre demain à 6 h');
  });

  it('is closed on a closed day, names the next open day', () => {
    const r = computeStatus(1, 600, schedule); // lundi 10:00
    expect(r.open).toBe(false);
    expect(r.label).toBe('Fermé · ouvre mercredi à 6 h');
  });
});

describe('holiday closure', () => {
  const fermeture = {
    debut: '2026-12-21T00:00',
    retour: '2027-01-06T06:00',
    statut: 'Fermé pour les Fêtes · de retour le 6 janvier à 6 h',
  };
  // Toronto is UTC-5 in winter.
  const at = (iso) => new Date(iso);

  it('formats Toronto wall-clock time', () => {
    expect(torontoStamp(at('2027-01-06T11:00:00Z'))).toBe('2027-01-06T06:00');
    expect(torontoStamp(at('2026-12-21T05:00:00Z'))).toBe('2026-12-21T00:00');
  });

  it('is inactive before the start and without data', () => {
    expect(isClosureActive(fermeture, at('2026-12-21T04:59:00Z'))).toBe(false);
    expect(isClosureActive(undefined, at('2026-12-25T17:00:00Z'))).toBe(false);
  });

  it('is active during the closure, including a normally open day', () => {
    expect(isClosureActive(fermeture, at('2026-12-21T05:00:00Z'))).toBe(true);
    const r = getStatus(schedule, at('2026-12-26T17:00:00Z'), fermeture); // samedi midi
    expect(r.open).toBe(false);
    expect(r.label).toBe(fermeture.statut);
  });

  it('ends by itself at reopening time', () => {
    expect(isClosureActive(fermeture, at('2027-01-06T10:59:00Z'))).toBe(true);
    expect(isClosureActive(fermeture, at('2027-01-06T11:00:00Z'))).toBe(false);
    const r = getStatus(schedule, at('2027-01-06T11:00:00Z'), fermeture); // mercredi 6 h
    expect(r.open).toBe(true);
  });
});
