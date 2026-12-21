function key(value) {
  return String(value ?? "").normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

function seasonKey(match) {
  if (match.seasonId || match.season_id) return String(match.seasonId || match.season_id);
  const label = key(match.season);
  const date = String(match.date ?? "").match(/^\d{4}-\d{2}-\d{2}(?:$|T)/)?.[0];
  const year = date ? Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 7 ? 1 : 0) : 0;
  const years = label.match(/^(\d{4})\s*[/–-]\s*(\d{2}|\d{4})$/);
  return years ? years[1] + "/" + years[2].slice(-2)
    : label || (year ? year + "/" + String(year + 1).slice(-2) : "");
}

export function withdrawalKey(match, seasonId) {
  const opponent = key(match?.opponent).replace(/^(?:(?:a\.?s\.?d\.?|s\.?s\.?d\.?)\s+)+/u, "");
  if (!opponent) return null;
  const season = (match.seasonId || match.season_id) ? seasonKey(match) : seasonId || seasonKey(match);
  if (!season) return null;
  const kind = key(match.isFriendly || match.friendly ? "Amichevole" : match.matchKind || match.match_kind || "Campionato");
  const competition = key(match.competition || kind);
  return JSON.stringify([season, kind, competition, opponent]);
}

export function isWithdrawnFixture(match) {
  return match?.opponentWithdrawn === true;
}

export function markOpponentWithdrawn(fixtures, reference, withdrawn, seasonId) {
  const group = withdrawalKey(reference, seasonId);
  if (!group) return fixtures;
  return fixtures.map((fixture) =>
    withdrawalKey(fixture, seasonId) === group && isWithdrawnFixture(fixture) !== withdrawn
      ? { ...fixture, opponentWithdrawn: withdrawn } : fixture);
}

// Use on newly created fixtures, so reimporting a return leg doesn't activate it again.
export function inheritOpponentWithdrawal(fixtures, fixture, seasonId) {
  const group = withdrawalKey(fixture, seasonId);
  return group && fixtures.some((existing) => isWithdrawnFixture(existing) && withdrawalKey(existing, seasonId) === group)
    ? { ...fixture, opponentWithdrawn: true } : fixture;
}
