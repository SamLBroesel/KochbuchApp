/** Converts timer units as written in recipes ("Minuten", "Std") to milliseconds per unit. */

const MS_PER_UNIT: Readonly<Record<string, number>> = {
  sekunde: 1_000,
  sekunden: 1_000,
  sek: 1_000,
  s: 1_000,
  minute: 60_000,
  minuten: 60_000,
  min: 60_000,
  stunde: 3_600_000,
  stunden: 3_600_000,
  std: 3_600_000,
  h: 3_600_000,
};

export function msPerTimeUnit(unit: string): number | null {
  return MS_PER_UNIT[unit.trim().toLowerCase().replace(/\.$/, '')] ?? null;
}
