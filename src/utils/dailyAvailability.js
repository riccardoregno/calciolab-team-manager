import { getPlayerUnavailabilityOnDate, isPlayerEligibleForTraining } from "./helpers.js";

export const DAILY_AVAILABILITY_GROUPS = ["unavailable", "attention", "pending", "available"];

const unavailableStatuses = new Map([
  ["Infortunato", "injured"], ["Squalificato", "suspended"], ["Permesso", "leave"], ["Assente", "absent"],
]);

function byCurrentDeclaration(first, second) {
  return String(first.date_from).localeCompare(String(second.date_from))
    || String(first.updated_at || first.created_at || "").localeCompare(String(second.updated_at || second.created_at || ""))
    || String(first.id ?? "").localeCompare(String(second.id ?? ""));
}

export function groupDailyAvailability({ players, declarations, date, group = "prima" }) {
  const latest = new Map();
  for (const record of declarations) {
    if (record.player_id == null || !record.date_from || record.date_from > date ||
      (record.date_to && record.date_to < date)) continue;
    const playerId = String(record.player_id);
    const previous = latest.get(playerId);
    if (!previous || byCurrentDeclaration(record, previous) > 0) latest.set(playerId, record);
  }

  const result = Object.fromEntries(DAILY_AVAILABILITY_GROUPS.map((key) => [key, []]));
  const collator = new Intl.Collator("it", { sensitivity: "base" });
  const eligible = players
    .filter((player) => player.id != null && (player.gruppo || "prima") === group && isPlayerEligibleForTraining(player, date))
    .sort((a, b) => collator.compare(a.lastName || a.name || a.firstName || "", b.lastName || b.name || b.firstName || "")
      || collator.compare(a.firstName || "", b.firstName || "") || String(a.id).localeCompare(String(b.id)));
  for (const player of eligible) {
    const declaration = latest.get(String(player.id));
    const status = player.status;
    const dated = getPlayerUnavailabilityOnDate(player, date);
    const limited = status === "Differenziato" || status === "Recupero";
    const plannedAbsence = dated?.type === "absence" || (dated?.type === "injury" && (player.absences || []).some(
      ({ dateStart, dateEnd }) => dateStart && dateEnd && dateStart <= date && dateEnd >= date,
    ));
    const officialStop = unavailableStatuses.get(status);
    let key = "pending";
    let detail = "noReply";
    if (plannedAbsence || officialStop || (dated?.type === "injury" && !limited) || declaration?.status === "unavailable") {
      key = "unavailable";
      detail = plannedAbsence ? "leave" : officialStop || (dated?.type === "injury" && !limited ? "injured" : "reportedAbsent");
    } else if (limited || declaration?.status === "doubtful") {
      key = "attention";
      detail = limited ? (status === "Recupero" ? "recovery" : "differentiated") : "doubtful";
    } else if (declaration?.status === "available") {
      key = "available";
      detail = "confirmed";
    }
    result[key].push({
      id: String(player.id),
      name: [player.firstName, player.lastName].filter(Boolean).join(" ") || player.name || "—",
      detail,
    });
  }
  return result;
}
