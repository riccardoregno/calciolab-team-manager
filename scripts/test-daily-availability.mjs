import test from "node:test";
import assert from "node:assert/strict";
import { groupDailyAvailability } from "../src/utils/dailyAvailability.js";

const day = "2026-12-21";
function p(id, lastName, extras = {}) { return { id, firstName: "Alex", lastName, ...extras }; }
function r(id, player_id, status, extras = {}) { return { id, player_id, status, date_from: day, ...extras }; }
function groups(players, declarations = [], group = "prima") {
  return groupDailyAvailability({ players, declarations, group, date: day });
}

test("absent first, then limited or doubtful, then no response, then confirmed", () => {
  const view = groups([p(4, "D"), p(2, "B"), p(3, "C"), p(1, "A")], [
    r("a", "1", "unavailable"), r("b", 2, "doubtful"), r("d", 4, "available"),
  ]);
  assert.deepEqual(Object.keys(view), ["unavailable", "attention", "pending", "available"]);
  assert.deepEqual(Object.values(view).map((section) => section.map((entry) => entry.id)), [["1"], ["2"], ["3"], ["4"]]);
});

test("registered stops and planned absences trump declarations, including on the last day", () => {
  const view = groups([
    p(1, "S", { status: "Squalificato" }),
    p(2, "P", { status: "Recupero", absences: [{ dateStart: "2026-12-20", dateEnd: day }] }),
    p(3, "I", { injuries: [{ startDate: day, endDate: "2026-12-22" }] }),
    p(4, "D", { status: "Differenziato" }),
  ], [1, 2, 3, 4].map((id) => r(id, id, "available")));
  assert.deepEqual(view.unavailable.map((entry) => entry.detail), ["injured", "leave", "suspended"]);
  assert.equal(view.attention[0].detail, "differentiated");
  assert.equal(view.available.length, 0);
});

test("only applicable declarations count; late update wins a same-date tie", () => {
  const players = [p(1, "A"), p(2, "B"), p(3, "C")];
  const view = groups(players, [
    r("old", 1, "unavailable", { date_from: "2026-12-19", date_to: "2026-12-20" }),
    r("future", 2, "available", { date_from: "2026-12-22" }),
    r("first", 3, "unavailable", { updated_at: "2026-12-21T07:00:00Z" }),
    r("second", 3, "available", { updated_at: "2026-12-21T08:00:00Z" }),
  ]);
  assert.deepEqual(view.pending.map(({ id }) => id), ["1", "2"]);
  assert.deepEqual(view.available.map(({ id }) => id), ["3"]);
});

test("sorts alphabetically, excludes transferred and not-yet-in-roster players, keeps Juniores separate", () => {
  const players = [
    p(2, "Zeta"), p(1, "Alfa"), p(5, "Juniores", { gruppo: "juniores" }),
    p(3, "Via", { transferDate: day }), p(4, "Nuovo", { rosterEntryDate: "2026-12-22" }),
  ];
  assert.deepEqual(groups(players).pending.map(({ id }) => id), ["1", "2"]);
  assert.deepEqual(groups(players, [], "juniores").pending.map(({ id }) => id), ["5"]);
});

test("no comment or raw record leaks into the view model and unknown status isn't confirmation", () => {
  const view = groups([p(1, "A"), p(2, "B")], [
    r(1, 1, "unavailable", { reason: "private" }), r(2, 2, "invalid"),
  ]);
  assert.deepEqual(view.unavailable, [{ id: "1", name: "Alex A", detail: "reportedAbsent" }]);
  assert.equal(view.pending[0].detail, "noReply");
});
