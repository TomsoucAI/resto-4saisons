const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatHeure(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

// schedule: array of 7 { ouvert, ferme } (string|null), index 0 = dimanche
export function computeStatus(weekday, minutes, schedule) {
  const today = schedule[weekday];
  if (today && today.ouvert && today.ferme) {
    const open = toMinutes(today.ouvert);
    const close = toMinutes(today.ferme);
    if (minutes >= open && minutes < close) {
      return { open: true, label: `Ouvert · ferme à ${formatHeure(today.ferme)}` };
    }
    if (minutes < open) {
      return { open: false, label: `Fermé · ouvre à ${formatHeure(today.ouvert)}` };
    }
  }
  for (let i = 1; i <= 7; i++) {
    const d = (weekday + i) % 7;
    const day = schedule[d];
    if (day && day.ouvert && day.ferme) {
      const quand = i === 1 ? 'demain' : JOURS[d];
      return { open: false, label: `Fermé · ouvre ${quand} à ${formatHeure(day.ouvert)}` };
    }
  }
  return { open: false, label: 'Fermé' };
}

export function nowInToronto(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = map[parts.weekday];
  const hour = parseInt(parts.hour, 10) % 24;
  const minutes = hour * 60 + parseInt(parts.minute, 10);
  return { weekday, minutes };
}

// Wall-clock time in Toronto as "YYYY-MM-DDTHH:mm". Strings in this format
// compare correctly as text, so no timezone or DST math is needed.
export function torontoStamp(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const hour = String(parseInt(p.hour, 10) % 24).padStart(2, '0');
  return `${p.year}-${p.month}-${p.day}T${hour}:${p.minute}`;
}

// fermeture: { debut, retour } as Toronto wall-clock stamps, or undefined.
// Active from `debut` (inclusive) until `retour` (exclusive), so it turns
// itself off at reopening time with no new deploy.
export function isClosureActive(fermeture, date = new Date()) {
  if (!fermeture || !fermeture.debut || !fermeture.retour) return false;
  const now = torontoStamp(date);
  return now >= fermeture.debut && now < fermeture.retour;
}

const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

function isStamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  // Round-trip through Date to reject dates and times that do not exist (Feb 30, 25:00).
  const parsed = new Date(`${value}:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 16) === value;
}

// Throws on a malformed closure. Called at build time and in the tests, so a
// typo in infos.json stops the deploy instead of publishing a wrong status.
export function validateClosure(fermeture) {
  if (fermeture == null) return;
  for (const key of ['debut', 'retour']) {
    if (!isStamp(fermeture[key])) {
      throw new Error(
        `infos.json: fermeture.${key} must be a real date written "YYYY-MM-DDTHH:mm", got ${JSON.stringify(fermeture[key])}`,
      );
    }
  }
  if (fermeture.debut >= fermeture.retour) {
    throw new Error('infos.json: fermeture.debut must be before fermeture.retour');
  }
}

// Notice texts written from `retour`, so the reopening date lives in one place.
// The optional free-text `note` is shown by the banner on its own line.
export function closureLabels(fermeture) {
  const [date, heure] = fermeture.retour.split('T');
  const [annee, mois, jour] = date.split('-').map(Number);
  const jourSemaine = JOURS[new Date(Date.UTC(annee, mois - 1, jour)).getUTCDay()];
  const quand = `${jour === 1 ? '1er' : jour} ${MOIS[mois - 1]} à ${formatHeure(heure)}`;
  return {
    message: `De retour le ${jourSemaine} ${quand}.`,
    statut: `Fermé · de retour le ${quand}`,
  };
}

export function getStatus(schedule, date = new Date(), fermeture) {
  if (isClosureActive(fermeture, date)) {
    return { open: false, label: closureLabels(fermeture).statut };
  }
  const { weekday, minutes } = nowInToronto(date);
  return computeStatus(weekday, minutes, schedule);
}
