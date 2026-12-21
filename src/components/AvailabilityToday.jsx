import AppCard from "./ui/AppCard";
import Button from "./ui/Button";
import { DAILY_AVAILABILITY_GROUPS } from "../utils/dailyAvailability.js";
import { useTranslation } from "../i18n";

const tones = { unavailable: "#f87171", attention: "#fbbf24", pending: "#cbd5e1", available: "#4ade80" };
const stack = { display: "grid", gap: 8, minWidth: 0 };
const row = { display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "4px 12px", overflowWrap: "anywhere", minWidth: 0 };
const muted = { color: "#94a3b8", fontSize: 13, margin: 0 };
const tile = { border: "1px solid rgba(148,163,184,.24)", borderRadius: 12, padding: "0 12px", minWidth: 0 };

export default function AvailabilityToday({ groups, teamGroup, onTeamGroup, hasJuniors, loading, error, onRetry }) {
  const { t } = useTranslation();
  const copy = (key) => t(`pages.availability.todaySummary.${key}`);
  const count = DAILY_AVAILABILITY_GROUPS.reduce((sum, key) => sum + groups[key].length, 0);
  return (
    <AppCard>
      <section aria-labelledby="availability-today-title" style={stack}>
        <div style={row}>
          <div>
            <h2 id="availability-today-title" style={{ fontSize: 17, margin: "0 0 4px" }}>{copy("title")}</h2>
            <p style={muted}>{copy(teamGroup)}</p>
          </div>
          {hasJuniors && (
            <select aria-label={copy("rosterGroup")} value={teamGroup} onChange={(event) => onTeamGroup(event.target.value)}
              style={{ maxWidth: "100%", minHeight: 44, padding: "0 8px", borderRadius: 8, color: "#e2e8f0", background: "#142238", border: "1px solid #475569" }}>
              <option value="prima">{copy("prima")}</option>
              <option value="juniores">{copy("juniores")}</option>
            </select>
          )}
        </div>
        {loading ? <p role="status" style={muted}>{copy("loading")}</p> : error ? (
          <div role="status" style={row}><p style={muted}>{copy("error")}</p><Button variant="ghost" onClick={onRetry}>{copy("retry")}</Button></div>
        ) : !count ? <p style={muted}>{copy("empty")}</p> : (
          DAILY_AVAILABILITY_GROUPS.map((key) => {
            const entries = groups[key];
            const label = <><span>{copy(key)}</span> <strong>{entries.length}</strong></>;
            const heading = { ...row, alignItems: "center", color: entries.length ? tones[key] : muted.color, fontWeight: 700, minHeight: 44 };
            if (!entries.length) return <div key={key} style={{ ...tile, ...heading }}>{label}</div>;
            return (
              <details key={key} open={key === "unavailable" || key === "attention"} style={tile}>
                <summary style={{ minHeight: 44, cursor: "pointer", padding: "11px 0", color: heading.color, fontWeight: heading.fontWeight, overflowWrap: "anywhere" }}>
                  <span style={{ ...row, display: "inline-flex", verticalAlign: "middle", width: "calc(100% - 24px)" }}>{label}</span>
                </summary>
                <ul style={{ ...stack, margin: "0 0 12px", padding: 0, listStyle: "none" }}>
                  {entries.map(({ id, name, detail }) => (
                    <li key={id} style={{ ...row, padding: "6px 0", borderTop: "1px solid rgba(148,163,184,.13)" }}>
                      <strong style={{ color: "#e2e8f0", fontSize: 14 }}>{name}</strong>
                      <span style={muted}>{copy(detail)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })
        )}
      </section>
    </AppCard>
  );
}
