export function egpToPiasters(egp: number): number {
  if (!Number.isFinite(egp) || egp < 0) {
    throw new Error("Invalid EGP amount");
  }
  return Math.round(egp * 100);
}

export function piastersToEgp(piasters: number): number {
  return Number((piasters / 100).toFixed(2));
}

export function formatEgp(piasters: number, locale: "en" | "ar" = "en"): string {
  const amount = (piasters / 100).toFixed(2);
  if (locale === "ar") {
    return `${amount} ج.م`;
  }
  return `${amount} EGP`;
}

/**
 * Generates an unused unique piaster suffix (1..99) among currently open sessions
 * for the same base amount so incoming bank SMS amounts match unambiguously.
 */
export function pickUniqueSuffix(usedSuffixes: Set<number>): number {
  const candidates: number[] = [];
  for (let i = 1; i <= 99; i++) {
    if (!usedSuffixes.has(i)) {
      candidates.push(i);
    }
  }
  if (candidates.length === 0) {
    return Math.floor(Math.random() * 99) + 1;
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}
