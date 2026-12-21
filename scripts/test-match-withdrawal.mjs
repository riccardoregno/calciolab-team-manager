import assert from "node:assert/strict";
import { buildMatchScope, buildStatisticsEvents } from "../src/utils/matchScope.js";
import { getPlayerMatchTotals, getSeasonRecord, parseMatchResult } from "../src/utils/helpers.js";
import { inheritOpponentWithdrawal, isWithdrawnFixture, markOpponentWithdrawn } from "../src/utils/matchWithdrawal.js";
import { buildCoachAnalysis } from "../src/utils/coachAnalysis.js";
import { buildLeagueSeasonTrend } from "../src/utils/seasonTrend.js";

const fixture = { type: "Partita", opponent: "San Marino", matchKind: "Campionato" };
const first = { ...fixture, id: "andata", date: "2020-09-27", result: "1-1", attendance: { p: { minutes: 90, goals: 1 } } };
const second = { ...fixture, id: "ritorno", date: "2021-01-31", opponent: " san  marino " };
const rest = Array.from({ length: 16 }, (_, i) => ({ ...first, id: "m" + i, opponent: "Avversario " + i }));
const cup = { ...first, id: "cup", matchKind: "Coppa" };
const nextSeason = { ...first, id: "next", date: "2021-09-27" };
const fixtures = [first, second, ...rest, cup, nextSeason];
const marked = markOpponentWithdrawn(fixtures, first, true);
assert.deepEqual(marked.filter(isWithdrawnFixture).map(m => m.id), ["andata", "ritorno"]);
assert.equal(marked[0].attendance, first.attendance);
assert.deepEqual(parseMatchResult(marked[0].result, marked[0]), parseMatchResult(first.result, first));
const select = { season: "2020/21", competition: "league" };
for (const [list, count] of [[fixtures, 17], [marked, 16]]) {
  const scope = buildMatchScope(list, select);
  assert.equal(scope.fixtures.length, 18);
  const events = buildStatisticsEvents([], list, scope);
  assert.equal(getSeasonRecord(events).played, count);
  assert.equal(getPlayerMatchTotals({ id: "p" }, events).minutes, 90 * count);
  assert.equal(getPlayerMatchTotals({ id: "p" }, events).goals, count);
}
assert.equal(getSeasonRecord(marked).played, 18);
assert.equal(getPlayerMatchTotals({ id: "p" }, marked).minutes, 17 * 90);
assert.equal(inheritOpponentWithdrawal(marked, { ...second, id: "imported" }).opponentWithdrawn, true);
assert.deepEqual(markOpponentWithdrawn(marked, second, false).filter(isWithdrawnFixture), []);
const mixed = [{ ...first, seasonId: "season" }, second];
assert.equal(markOpponentWithdrawn(mixed, mixed[0], true, "season").filter(isWithdrawnFixture).length, 2);
assert.equal(markOpponentWithdrawn([first, { ...second, competition: "Altro girone" }], first, true).filter(isWithdrawnFixture).length, 1);

// Exact totals from the reported dashboard, with synthetic scorelines outside
// the verified 0-0 withdrawal fixture. Do not copy production roster data.
const actualScope = { season: "2026/27", competition: "league" };
const baseLeague = { type: "Partita", matchKind: "Campionato", competition: "Eccellenza Girone B" };
const outbound = { ...baseLeague, id: "sm-out", opponent: "A.S.D. San Marino Calcio", date: "2026-09-27", result: "0-0",
  attendance: { p: { minutes: 71 } }, lineup: { starterIds: ["p"] } };
const inbound = { ...baseLeague, id: "sm-in", opponent: "SAN MARINO CALCIO", date: "2027-01-31" };
const unaffected = [...Array(9).fill("2-0"), ...Array(5).fill("1-1"), "2-5", "2-6"].map((result, i) => ({
  ...baseLeague, date: `2026-11-${String(i+1).padStart(2, "0")}`, opponent: i === 0 ? "Inter SM Sammaurese" : `Avversario ${i}`, id: String(i), result,
}));
const future = { ...baseLeague, id: "jan-6", date: "2027-01-06", opponent: "Vis Novafeltria" };
const cupSameClub = { ...outbound, id: "cup-preserved", matchKind: "Coppa", competition: "Coppa Eccellenza" };
const priorSeason = { ...outbound, id: "old-preserved", seasonId: "previous", date: "2025-09-27" };
const before = [outbound, inbound, ...unaffected, future, cupSameClub, priorSeason];
const after = markOpponentWithdrawn(before, outbound, true);
assert.deepEqual(after.filter(isWithdrawnFixture).map(m => m.id), ["sm-out", "sm-in"]);
assert.deepEqual(after[0], { ...outbound, opponentWithdrawn: true });
assert.deepEqual(after[1], { ...inbound, opponentWithdrawn: true });
for (const [source, points, played, draws] of [[before, 33, 17, 6], [after, 32, 16, 5]]) {
  const { matches } = buildMatchScope(source, actualScope);
  const model = buildCoachAnalysis({ matches, now: new Date(2026, 11, 21, 12) });
  assert.deepEqual([model.points, model.record.played, model.record.wins, model.record.draws, model.record.losses], [points, played, 9, draws, 2]);
  assert.deepEqual([model.record.goalsFor, model.record.goalsAgainst], [27, 16]);
  assert.equal(model.trend.at(-1).cumulative, points);
  assert.equal(buildLeagueSeasonTrend(matches).at(-1).cumPts, points);
}
for (const [source, nextId] of [[before, "sm-in"], [after, null]]) {
  const { matches } = buildMatchScope(source, actualScope);
  const jan30 = buildCoachAnalysis({ matches, now: new Date(2027, 0, 30, 12) });
  assert.equal(jan30.nextMatch?.id ?? null, nextId);
}
assert.deepEqual(markOpponentWithdrawn([{ ...outbound, seasonId: "current" }, { ...inbound, seasonId: "other" }], { ...outbound, seasonId: "current" }, true, "current").map(isWithdrawnFixture), [true, false]);
console.log("Withdrawal: Castenaso dashboard 33/17 → 32/16, 9V–5N–2P, 27/16; history and competition isolation passed.");
