import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTabState } from "../hooks/useTabState";
import { useIsMobile } from "../hooks/useIsMobile";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";

import PageHeader from "../components/ui/PageHeader";
import AppCard from "../components/ui/AppCard";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { useAreaPermission } from "../components/auth/permissionContext";
import { formatShortDate, getAvailabilityGroups, getSessionLoad, createId, parseMatchResult } from "../utils/helpers";
import { inheritOpponentWithdrawal, isWithdrawnFixture } from "../utils/matchWithdrawal.js";
import { styles } from "../styles/index.js";
import { useTranslation } from "../i18n";
import { getAgendaEventTime, getEventTimeUpdate } from '../utils/coachAgenda';

const EVENT_TYPES = [
  { value: "Allenamento", labelKey: "pages.calendar.typeTraining", tone: "green" },
  { value: "Partita",     labelKey: "pages.calendar.typeMatch",    tone: "orange" },
  { value: "Altro",       labelKey: "pages.calendar.typeOther",   tone: "blue" },
];

const MATCH_KIND_OPTIONS = [
  { value: "Campionato", labelKey: "pages.matches.matchKindCampionato" },
  { value: "Coppa", labelKey: "pages.matches.matchKindCoppa" },
  { value: "Amichevole", labelKey: "pages.matches.matchKindAmichevole" },
];

const weekDayKeys = [
  "pages.calendar.weekDayMon",
  "pages.calendar.weekDayTue",
  "pages.calendar.weekDayWed",
  "pages.calendar.weekDayThu",
  "pages.calendar.weekDayFri",
  "pages.calendar.weekDaySat",
  "pages.calendar.weekDaySun",
];

function buildWeek(offsetWeeks = 0) {
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) + offsetWeeks * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + i);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return { date, key: `${y}-${m}-${d}` };
  });
}

// Conversioni per mantenere lo stesso periodo visualizzato quando si passa
// da vista Mese a vista Settimana e viceversa.
function mondayOf(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function weekOffsetForDate(date) {
  const todayMonday  = mondayOf(new Date());
  const targetMonday = mondayOf(date);
  const diffDays = Math.round((targetMonday - todayMonday) / 86400000);
  return Math.round(diffDays / 7);
}


function Calendar({
  events, players, setSessions, setMatches, sessions = [], matches = [], appSettings = {}, canOpenDetails = false, seasonId }) {

  const { t } = useTranslation();
  const [view, setView] = useTabState("view", "week");
  const [monthDate, setMonthDate] = useState(() => new Date());
  const [weekOffset, setWeekOffset] = useState(0);
  const [confirmState, setConfirmState] = useState(null);
  const { canManage } = useAreaPermission();

  // Mantiene lo stesso periodo visualizzato quando si passa da Mese a Settimana
  // e viceversa, invece di tornare sempre alla settimana/mese corrente.
  function changeView(nextView) {
    if (nextView === view) return;
    if (nextView === "week") {
      setWeekOffset(weekOffsetForDate(monthDate));
    } else if (nextView === "month") {
      // Usa la domenica (ultimo giorno) della settimana per scegliere il mese:
      // evita che una settimana che inizia il 28 luglio mostri "luglio"
      // invece di "agosto" quando la maggior parte dei giorni è in agosto.
      setMonthDate(buildWeek(weekOffset)[6].date);
    }
    setView(nextView);
  }

  function quickCreate({ date, type, matchKind, title, time, notes }) {
    if (!canManage) return;
    const base = {
      id:    createId(type === "Partita" ? "match" : "session"),
      date,
      time:  time || "",
      notes: notes || "",
      attendance: {},
    };
    if (type === "Partita") {
      const opponent = title || "Avversario"; // stored data value — not translated
      setMatches?.((fixtures) => [...fixtures, inheritOpponentWithdrawal(fixtures, {
        ...base,
        type:       "Partita",
        matchKind:  matchKind || "Campionato",
        opponent,
        title:      opponent,
        location:   "Casa",
        formation:  "4-2-3-1",
        result:     "",
        homeLogo:   "",
        awayLogo:   "",
        lineup:     { starterIds: [], benchIds: [], calledUpIds: [] },
        matchPlan:  "",
        staffNotes: "",
      }, seasonId)]);
    } else {
      setSessions?.([...sessions, {
        ...base,
        type:      type === "Altro" ? "Altro" : "Allenamento",
        title:     title || (type === "Altro" ? "Evento" : "Allenamento"),
        theme:     "Costruzione",
        objective: "",
        exercises: [],
        duration:  0,
      }]);
    }
  }

  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => new Date(a.date) - new Date(b.date)),
    [events]
  );


  function requestDeleteEvent(event) {
    if (!canManage) return;
    setConfirmState({
      message: t("pages.calendar.deleteTitle", { title: event.title }),
      confirmLabel: t("pages.calendar.deleteLabel"),
      confirmTone: "red",
      onConfirm: () => {
        if (event.type === "Partita") {
          setMatches?.(matches.filter((m) => String(m.id) !== String(event.id)));
        } else {
          setSessions?.(sessions.filter((s) => String(s.id) !== String(event.id)));
        }
      },
    });
  }

  return (
    <div style={styles.page}>
      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
      <PageHeader
        title={t("pages.calendar.title")}
        subtitle={t("pages.calendar.subtitle")}
      />

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 16,
          alignItems: "flex-start",
          marginBottom: 22,
          flexWrap: "wrap",
          padding: 16,
          borderRadius: 18,
          background: "rgba(255,255,255,0.035)",
          border: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div>
          <Badge tone="blue">{t("pages.calendar.eventsBadge", { count: events.length })}</Badge>
          <p style={{ color: "#94a3b8", margin: "8px 0 0", lineHeight: 1.4 }}>
            {t("pages.calendar.planningDesc")}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button
            variant={view === "week" ? "primary" : "ghost"}
            onClick={() => changeView("week")}
          >
            {t("pages.calendar.viewWeek")}
          </Button>
          <Button
            variant={view === "month" ? "primary" : "ghost"}
            onClick={() => changeView("month")}
          >
            {t("pages.calendar.viewMonth")}
          </Button>
        </div>
      </div>

      <div style={{ display: "grid", gap: 24 }}>
        {view === "week" ? (
          <WeekView
            events={sortedEvents}
            canOpenDetails={canOpenDetails}
            players={players}
            onQuickCreate={quickCreate}
            onDeleteEvent={requestDeleteEvent}
            canManage={canManage}
            appSettings={appSettings}
            offset={weekOffset}
            setOffset={setWeekOffset}
            onEditEvent={(event, updates) => {
              if (!canManage) return;
              if (event.type === "Partita") setMatches?.(matches.map((m) => String(m.id) === String(event.id) ? { ...m, ...updates } : m));
              else setSessions?.(sessions.map((s) => String(s.id) === String(event.id) ? { ...s, ...updates } : s));
            }}
          />
        ) : (
          <MonthView
            events={sortedEvents}
            canOpenDetails={canOpenDetails}
            monthDate={monthDate}
            setMonthDate={setMonthDate}
            onQuickCreate={quickCreate}
            onDeleteEvent={requestDeleteEvent}
            canManage={canManage}
            onEditEvent={(event, updates) => {
              if (!canManage) return;
              if (event.type === "Partita") setMatches?.(matches.map((m) => String(m.id) === String(event.id) ? { ...m, ...updates } : m));
              else setSessions?.(sessions.map((s) => String(s.id) === String(event.id) ? { ...s, ...updates } : s));
            }}
          />
        )}
      </div>
    </div>
  );
}

function CalendarEventTitle({ event, canOpenDetails, style, children }) {
  const { t } = useTranslation();
  const id = event.id == null ? "" : encodeURIComponent(event.id);
  const match = event.type === "Partita";
  const withdrawn = match && isWithdrawnFixture(event);
  const path = withdrawn || !canOpenDetails || !id || event.type === "Altro" ? null : match
    ? (parseMatchResult(event.result, event) ? "/post-match/" : "/match-day/") + id
    : "/session-attendance/" + id;
  const title = match ? event.opponent || event.title : event.title;
  const label = withdrawn ? `${t(parseMatchResult(event.result, event) ? "pages.matches.voidFixture" : "pages.matches.byeFixture")} · ${title}` : title;
  const content = <>{!withdrawn && children}{label}</>;
  return path
    ? <Link to={path} title={title} style={{ ...style, display: "block", textDecoration: "underline", textUnderlineOffset: 3 }}>{content}</Link>
    : <span title={label} style={{ ...style, display: "block" }}>{content}</span>;
}

function MonthView({ events, monthDate, setMonthDate, onQuickCreate, onDeleteEvent, onEditEvent, canManage = true, canOpenDetails }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [mobileDay, setMobileDay] = useState("");
  const mobileEventsId = useId();
  const [openDay, setOpenDay] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);
  const [activeEvent, setActiveEvent] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor,   { activationConstraint: { delay: 400, tolerance: 10 } }),
  );

  function handleDragStart({ active }) {
    if (!canManage || isMobile) return;
    const ev = events.find((e) => String(e.id) === String(active.id));
    setActiveEvent(ev || null);
  }

  function handleDragEnd({ active, over }) {
    setActiveEvent(null);
    if (!canManage) return;
    if (!over) return;
    const newDate = over.id;
    const ev = events.find((e) => String(e.id) === String(active.id));
    if (ev && ev.date !== newDate) {
      onEditEvent?.(ev, { date: newDate });
    }
  }
  const today = new Date();
  // Data locale, non UTC: toISOString() sbaglierebbe giorno nelle ore vicine alla
  // mezzanotte per chi non è in UTC+0 (stesso bug corretto in WeekView).
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const month = useMemo(() => {
    const year = monthDate.getFullYear();
    const monthIndex = monthDate.getMonth();
    const firstDay = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const days = Array.from({ length: daysInMonth }, (_, index) => {
      const date = new Date(year, monthIndex, index + 1);
      const dateKey = toDateKey(date);

      return {
        date,
        dateKey,
        day: index + 1,
        events: events.filter((event) => event.date === dateKey),
      };
    });

    return {
      label: new Intl.DateTimeFormat("it-IT", {
        month: "long",
        year: "numeric",
      }).format(monthDate),
      cells: [
        ...Array.from({ length: mondayOffset }, (_, index) => ({
          key: `empty-${index}`,
          empty: true,
        })),
        ...days,
      ],
    };
  }, [events, monthDate]);
  const mobileDayIndex = isMobile ? month.cells.findIndex((day) => day.dateKey === mobileDay && day.events.length) : -1;
  const mobileEventsDay = mobileDayIndex >= 0 ? month.cells[mobileDayIndex] : null;
  const mobileWeekEnd = Math.min(mobileDayIndex + 6 - mobileDayIndex % 7, month.cells.length - 1);

  function moveMonth(delta) {
    setMobileDay("");
    setMonthDate(
      new Date(monthDate.getFullYear(), monthDate.getMonth() + delta, 1)
    );
  }

  return (
    <AppCard>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          alignItems: "center",
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <Button variant="ghost" onClick={() => moveMonth(-1)}>
          {t("pages.calendar.prevBtn")}
        </Button>

        <h3 style={{ margin: 0, textTransform: "capitalize", lineHeight: 1.2 }}>
          {month.label}
        </h3>

        <Button variant="ghost" onClick={() => moveMonth(1)}>
          {t("pages.calendar.nextBtn")}
        </Button>
      </div>

      <div
        className="no-mobile-override"
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "repeat(7, 1fr)" : "repeat(7, minmax(90px, 1fr))",
          gap: isMobile ? 2 : 8,
          marginBottom: isMobile ? 4 : 8,
          color: "#94a3b8",
          fontSize: isMobile ? 10 : 12,
          fontWeight: 900,
          textTransform: "uppercase",
          textAlign: isMobile ? "center" : undefined,
        }}
      >
        {weekDayKeys.map((key) => (
          <span key={key}>{isMobile ? t(key).slice(0, 2) : t(key)}</span>
        ))}
      </div>

      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div
          className="no-mobile-override"
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "repeat(7, 1fr)" : "repeat(7, minmax(90px, 1fr))",
            gap: isMobile ? 3 : 10,
            overflowX: isMobile ? undefined : "auto",
          }}
        >
          {month.cells.flatMap((cell, index) => {
            if (cell.empty) {
              return <div key={cell.key} />;
            }

            const isOpen = openDay === cell.dateKey;
            const isToday = cell.dateKey === todayKey;
            const dayCell = (
              <DroppableDay
                key={cell.dateKey}
                dateKey={cell.dateKey}
                style={{
                  minHeight: isMobile ? 44 : 110,
                  borderRadius: isMobile ? 8 : 12,
                  padding: isMobile ? "4px 3px" : 10,
                  background: isOpen
                    ? "rgba(56,189,248,0.06)"
                    : isToday
                    ? "rgba(59,130,246,0.12)"
                    : "rgba(255,255,255,0.04)",
                  border: isOpen
                    ? "1px solid rgba(56,189,248,0.25)"
                    : isToday
                    ? "2px solid #3b82f6"
                    : "1px solid rgba(255,255,255,0.08)",
                  overflow: "hidden",
                }}
              >
                {/* Header cella */}
                {isMobile ? (
                  /* Mobile: solo numero + dot evento */
                  <button type="button" disabled={!cell.events.length}
                    aria-label={t("pages.calendar.eventsForDay", { date: formatShortDate(cell.dateKey) })}
                    aria-expanded={mobileEventsDay?.dateKey === cell.dateKey}
                    aria-controls={mobileEventsDay?.dateKey === cell.dateKey ? mobileEventsId : undefined}
                    onClick={() => setMobileDay((current) => current === cell.dateKey ? "" : cell.dateKey)}
                    style={{ textAlign: "center", width: "100%", minHeight: 34, borderRadius: 6, border: 0, background: mobileDay === cell.dateKey ? "rgba(56,189,248,.18)" : "transparent", cursor: cell.events.length ? "pointer" : "default" }}>
                    <strong style={{ fontSize: 11, color: isToday ? "#38bdf8" : "#94a3b8", display: "block", lineHeight: 1.3 }}>
                      {cell.day}
                    </strong>
                    {cell.events.length > 0 && (
                      <span style={{ display: "flex", justifyContent: "center", gap: 2, flexWrap: "wrap", marginTop: 2 }}>
                        {cell.events.slice(0, 3).map((ev) => (
                          <span
                            key={ev.id}
                            style={{
                              width: 5, height: 5, borderRadius: "50%",
                              background: ev.type === "Partita" ? "#fb923c" : ev.type === "Altro" ? "#38bdf8" : "#22c55e",
                              display: "inline-block",
                            }}
                          />
                        ))}
                      </span>
                    )}
                  </button>
                ) : (
                  /* Desktop: numero + today badge + pulsanti edit/delete/add */
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 3 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, flex: 1 }}>
                      <strong style={{ fontSize: 13 }}>{String(cell.day).padStart(2, "0")}</strong>
                      {isToday && (
                        <span style={{ fontSize: 10, fontWeight: 800, color: "#3b82f6", background: "rgba(59,130,246,0.18)", borderRadius: 6, padding: "1px 5px", lineHeight: 1.5 }}>
                          {t("pages.calendar.today")}
                        </span>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 3, alignItems: "center" }}>
                      {canManage && cell.events.length === 1 && (
                        <>
                          <button onClick={() => setEditingEvent(cell.events[0])} style={wv.addBtnSmall} title="Modifica evento" aria-label="Modifica evento">✏️</button>
                          <button onClick={() => onDeleteEvent?.(cell.events[0])} style={{ ...wv.addBtnSmall, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)" }} title="Elimina evento" aria-label="Elimina evento">🗑️</button>
                        </>
                      )}
                      {canManage && onQuickCreate && (
                        <button onClick={() => setOpenDay(isOpen ? null : cell.dateKey)} style={wv.addBtnSmall} title="Aggiungi evento">
                          {isOpen ? "×" : "+"}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {isOpen && (
                  <QuickAddForm
                    date={cell.dateKey}
                    compact
                    onSave={(data) => { onQuickCreate(data); setOpenDay(null); }}
                    onCancel={() => setOpenDay(null)}
                  />
                )}

                <div style={{ display: "grid", gap: 5, marginTop: 6 }}>
                  {cell.events.map((event) => (
                    <DraggableEvent key={`${event.type}-${event.id}`} event={event} disabled={!canManage || isMobile}>
                      <div
                        style={{
                          borderRadius: 8,
                          padding: "5px 7px",
                          background: event.type === "Partita"
                              ? "rgba(251,146,60,0.18)"
                              : event.type === "Altro"
                              ? "rgba(56,189,248,0.14)"
                              : "rgba(34,197,94,0.14)",
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <CalendarEventTitle event={event} canOpenDetails={canOpenDetails}
                          style={{ flex: 1, fontSize: 11, fontWeight: 700, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                        >
                          {event.type === "Partita" ? "⚽" : event.type === "Altro" ? "📌" : "🏃"}{" "}
                          {event.time && <span style={{ opacity: 0.85 }}>{event.time}{" "}</span>}
                        </CalendarEventTitle>
                        {canManage && cell.events.length > 1 && (
                          <>
                            <button
                              onClick={(e) => { e.stopPropagation(); setEditingEvent(event); }}
                              style={{ ...wv.iconBtn, width: 18, height: 18, fontSize: 9, flexShrink: 0 }}
                              title="Modifica"
                              aria-label="Modifica"
                            >✏️</button>
                            <button
                              onClick={(e) => { e.stopPropagation(); onDeleteEvent?.(event); }}
                              style={{ ...wv.iconBtn, width: 18, height: 18, fontSize: 9, flexShrink: 0, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)" }}
                              title="Elimina"
                              aria-label="Elimina"
                            >🗑️</button>
                          </>
                        )}
                      </div>
                    </DraggableEvent>
                  ))}
                </div>
              </DroppableDay>
            );
            if (!mobileEventsDay || index !== mobileWeekEnd) return dayCell;

            return [
              dayCell,
                <section key={mobileEventsId} id={mobileEventsId} aria-labelledby={mobileEventsId + "-title"}
                  style={{ gridColumn: "1 / -1", margin: "5px 0", padding: 10, background: "rgba(56,189,248,.08)", borderRadius: 8 }}>
                  <h4 id={mobileEventsId + "-title"} style={{ margin: "0 0 6px", fontSize: 13 }}>
                    {t("pages.calendar.eventsForDay", { date: formatShortDate(mobileEventsDay.dateKey) })}
                  </h4>
                  <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                    {mobileEventsDay.events.map((event) => (
                      <li key={`${event.type}-${event.id}`}>
                        <CalendarEventTitle event={event} canOpenDetails={canOpenDetails}
                          style={{ padding: "6px 0", color: "#e2e8f0", fontWeight: 700, fontSize: 13 }}>
                          {event.time ? event.time + " · " : ""}
                        </CalendarEventTitle>
                      </li>
                    ))}
                  </ul>
                </section>,
            ];
          })}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeEvent ? <DragPreviewChip event={activeEvent} /> : null}
        </DragOverlay>
      </DndContext>

      {editingEvent && (
        <EventEditModal
          event={editingEvent}
          onSave={(updates) => {
            onEditEvent?.(editingEvent, updates);
            setEditingEvent(null);
          }}
          onClose={() => setEditingEvent(null)}
        />
      )}
    </AppCard>
  );
}

// ─────────────────────────────────────────────
// Vista Settimana (ex WeekPlan)
// ─────────────────────────────────────────────
function WeekView({ events, players, onQuickCreate, onDeleteEvent, onEditEvent, canManage = true, canOpenDetails, appSettings = {}, offset = 0, setOffset }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const isCompactWeek = useIsMobile(1540);
  const [openDay, setOpenDay] = useState(null); // dateKey del giorno con form aperto
  const [editingEvent, setEditingEvent] = useState(null);
  const [activeEvent, setActiveEvent] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor,   { activationConstraint: { delay: 400, tolerance: 10 } }),
  );

  function handleDragStart({ active }) {
    if (!canManage || isMobile) return;
    const ev = events.find((e) => String(e.id) === String(active.id));
    setActiveEvent(ev || null);
  }

  function handleDragEnd({ active, over }) {
    setActiveEvent(null);
    if (!canManage) return;
    if (!over) return;
    const newDate = over.id;
    const ev = events.find((e) => String(e.id) === String(active.id));
    if (ev && ev.date !== newDate) {
      onEditEvent?.(ev, { date: newDate });
    }
  }

  function handleMatchKindChange(event, matchKind) {
    onEditEvent?.(event, { matchKind });
  }

  const week         = buildWeek(offset);

  // Filtra gli eventi della settimana confrontando le chiavi YYYY-MM-DD come stringhe
  // (non Date object): week[0].date/week[6].date conservano l'orario di "adesso" invece
  // di essere normalizzati a mezzanotte, mentre "2026-06-22" viene interpretato come
  // mezzanotte UTC — il confronto Date >= /<= escludeva quindi gli eventi di oggi ogni
  // volta che l'ora locale corrente era passata la mezzanotte (sempre).
  const weekStartKey = week[0].key;
  const weekEndKey   = week[6].key;
  const weekEvents    = events.filter((e) => e.date >= weekStartKey && e.date <= weekEndKey);
  const sessions     = weekEvents.filter((e) => e.type !== "Partita");
  const matches      = weekEvents.filter((e) => e.type === "Partita" && !isWithdrawnFixture(e));
  const availability = getAvailabilityGroups(players);
  const weeklyLoad   = sessions.reduce((sum, s) => sum + getSessionLoad(s), 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const isCurrentWeek = offset === 0;

  // Label periodo settimana
  const weekLabel = `${formatShortDate(week[0].key)} – ${formatShortDate(week[6].key)}`;
  const weekGridColumns = isMobile
    ? "1fr"
    : isCompactWeek
    ? "repeat(4,minmax(0,1fr))"
    : "repeat(7,minmax(0,1fr))";

  async function exportWeekCalendarPDF() {
    const { generateWeekCalendarPDF } = await import("../utils/generateWeekCalendarPDF");
    await generateWeekCalendarPDF({ weekLabel, weekEvents, availability, appSettings });
  }

  return (
    <div style={wv.page}>
      {/* Navigazione settimana */}
      <div style={{ ...wv.navBar, ...(isMobile ? wv.navBarMobile : {}) }}>
        <Button variant="ghost" onClick={() => setOffset((o) => o - 1)} style={isMobile ? wv.navButtonMobile : undefined}>{t("pages.calendar.prevBtn")}</Button>
        <div style={wv.navCenter}>
          <span style={wv.navLabel}>{weekLabel}</span>
          {!isCurrentWeek && (
            <button onClick={() => setOffset(0)} style={wv.todayBtn}>
              {t("pages.calendar.todayBtn")}
            </button>
          )}
        </div>
        <Button variant="ghost" onClick={() => setOffset((o) => o + 1)} style={isMobile ? wv.navButtonMobile : undefined}>{t("pages.calendar.nextBtn")}</Button>
      </div>

      {/* KPI */}
      <div style={wv.kpiGrid}>
        <WeekKpi label={t("pages.calendar.kpiSessions")} value={sessions.length} tone="green" sub={t("pages.calendar.kpiSessionsSub")} />
        <WeekKpi label={t("pages.calendar.kpiMatches")} value={matches.length} tone="orange" sub={t("pages.calendar.kpiMatchesSub")} />
        <WeekKpi label={t("pages.calendar.kpiLoad")} value={weeklyLoad || "—"} tone="purple" sub={t("pages.calendar.kpiLoadSub")} />
        <WeekKpi label={t("pages.calendar.kpiRisk")} value={availability.injured.length + availability.limited.length} tone="red" sub={t("pages.calendar.kpiRiskSub")} />
      </div>

      {/* Griglia giorni — DnD */}
      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div style={{ ...wv.grid, gridTemplateColumns: weekGridColumns }}>
          {week.map((day, index) => {
            const dayEvents  = weekEvents.filter((e) => e.date === day.key);
            const isToday    = day.key === todayKey;
            const isPast     = day.key < todayKey;
            const isOpen     = openDay === day.key;

            return (
              <DroppableDay
                key={day.key}
                dateKey={day.key}
                style={{
                  ...wv.dayCard,
                  ...(isCompactWeek ? wv.dayCardCompact : {}),
                  ...(isMobile ? wv.dayCardMobile : {}),
                  ...(isToday ? wv.dayCardToday : {}),
                  ...(isPast  ? wv.dayCardPast  : {}),
                  ...(isOpen  ? wv.dayCardOpen  : {}),
                }}
              >
                {/* Header giorno */}
                <div style={isMobile ? wv.dayHeaderMobile : wv.dayHeader}>
                  <div style={isMobile ? { display: "flex", alignItems: "center", gap: 10, minWidth: 0 } : { minWidth: 0 }}>
                    {isMobile ? (
                      <>
                        <span style={{ fontWeight: 900, fontSize: 13, color: isToday ? "#38bdf8" : "#94a3b8", textTransform: "uppercase", minWidth: 34 }}>
                          {t(weekDayKeys[index])}
                        </span>
                        <span style={{ fontSize: 12, color: "#475569" }}>
                          {formatShortDate(day.key).slice(0, 5)}
                        </span>
                      </>
                    ) : (
                      <>
                        <p style={{ margin: 0, fontWeight: 900, fontSize: 13, color: isToday ? "#38bdf8" : "#94a3b8", textTransform: "uppercase" }}>
                          {t(weekDayKeys[index])}
                        </p>
                        <p style={{ margin: "2px 0 0", fontSize: 12, color: "#475569" }}>
                          {formatShortDate(day.key).slice(0, 5)}
                        </p>
                      </>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                    <Badge tone={dayEvents.length ? (isToday ? "blue" : "green") : "purple"}>
                      {dayEvents.length || "Off"}
                    </Badge>
                    {canManage && onQuickCreate && (
                      <button
                        onClick={() => setOpenDay(isOpen ? null : day.key)}
                        style={{ ...wv.addBtn, ...(isCompactWeek ? wv.addBtnCompact : {}) }}
                        title="Aggiungi evento"
                      >
                        {isOpen ? "×" : "+"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Mini-form inline */}
                {isOpen && (
                  <QuickAddForm
                    date={day.key}
                    onSave={(data) => {
                      onQuickCreate(data);
                      setOpenDay(null);
                    }}
                    onCancel={() => setOpenDay(null)}
                  />
                )}

                {/* Lista eventi */}
                <div style={isMobile ? wv.eventListMobile : wv.eventList}>
                  {dayEvents.length ? (
                    dayEvents.map((event) => (
                      <DraggableEvent key={`${event.type}-${event.id}`} event={event} disabled={!canManage || isMobile}>
                        <div
                          style={{
                            ...wv.event,
                            borderLeftColor: event.type === "Partita" ? "#fb923c" : event.type === "Altro" ? "#38bdf8" : "#22c55e",
                            ...(isCompactWeek ? wv.eventCompact : {}),
                            ...(isMobile ? { display: "flex", alignItems: "center", gap: 10, padding: "8px 10px" } : {}),
                          }}
                        >
                          {isMobile ? (
                            <>
                              <span style={{ fontSize: 15 }}>{event.type === "Partita" ? "⚽" : event.type === "Altro" ? "📌" : "🏃"}</span>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <CalendarEventTitle event={event} canOpenDetails={canOpenDetails} style={{ margin: 0, color: "#e2e8f0", fontWeight: 700, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                  {event.time && <span style={{ color: "#38bdf8", marginRight: 5 }}>{event.time}</span>}
                                </CalendarEventTitle>
                                {(event.theme || event.opponent || event.notes) && (
                                  <p style={{ margin: 0, fontSize: 11, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {event.theme || event.opponent || event.notes}
                                  </p>
                                )}
                              </div>
                              {canManage && (
                                <div style={{ display: "flex", gap: 3, flexShrink: 0 }}>
                                  {event.type === "Partita" && (
                                    <MatchKindSelect event={event} onChange={handleMatchKindChange} compact />
                                  )}
                                  <button onClick={(e) => { e.stopPropagation(); setEditingEvent(event); }} style={wv.iconBtn} title="Modifica" aria-label="Modifica">✏️</button>
                                  <button onClick={(e) => { e.stopPropagation(); onDeleteEvent?.(event); }} style={{ ...wv.iconBtn, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)" }} title="Elimina" aria-label="Elimina">🗑️</button>
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4, minWidth: 0 }}>
                                <Badge tone={event.type === "Partita" ? "orange" : event.type === "Altro" ? "blue" : "green"} style={{ flexShrink: 1, overflow: "hidden", minWidth: 0 }}>
                                  {t(EVENT_TYPES.find(et => et.value === event.type)?.labelKey ?? "pages.calendar.typeTraining")}
                                </Badge>
                                {canManage && (
                                  <div style={{ display: "flex", gap: 3, flexShrink: 0 }}>
                                    {event.type === "Partita" && (
                                      <MatchKindSelect event={event} onChange={handleMatchKindChange} compact={isCompactWeek} />
                                    )}
                                    <button onClick={(e) => { e.stopPropagation(); setEditingEvent(event); }} style={{ ...wv.iconBtn, ...(isCompactWeek ? wv.iconBtnCompact : {}) }} title="Modifica evento" aria-label="Modifica evento">✏️</button>
                                    <button onClick={(e) => { e.stopPropagation(); onDeleteEvent?.(event); }} style={{ ...wv.iconBtn, ...(isCompactWeek ? wv.iconBtnCompact : {}), background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)" }} title="Elimina evento" aria-label="Elimina evento">🗑️</button>
                                  </div>
                                )}
                              </div>
                              <CalendarEventTitle event={event} canOpenDetails={canOpenDetails} style={wv.eventTitle}>
                                {event.time && <span style={{ color: "#38bdf8", marginRight: 5 }}>{event.time}</span>}
                              </CalendarEventTitle>
                              {(event.theme || event.opponent || event.objective || event.notes) && (
                                <p style={wv.eventMeta}>
                                  {event.theme || event.opponent || event.objective || event.notes}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </DraggableEvent>
                    ))
                  ) : !isOpen ? (
                    <p style={wv.muted}>{t("pages.calendar.dayRest")}</p>
                  ) : null}
                </div>
              </DroppableDay>
            );
          })}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeEvent ? <DragPreviewChip event={activeEvent} /> : null}
        </DragOverlay>
      </DndContext>

      {/* Alert staff */}
      <AppCard>
        <div style={wv.alertHeader}>
          <div>
            <h3 style={{ margin: 0, lineHeight: 1.2 }}>{t("pages.calendar.alertTitle")}</h3>
            <p style={{ ...wv.muted, marginTop: 6 }}>{t("pages.calendar.alertSubtitle")}</p>
          </div>
          <Button variant="ghost" onClick={exportWeekCalendarPDF}>
            {t("pages.calendar.printWeek")}
          </Button>
        </div>

        <div style={wv.alertGrid}>
          <AlertCol title={t("pages.calendar.alertInjured")}   players={availability.injured}  />
          <AlertCol title={t("pages.calendar.alertRecovery")}  players={availability.limited} />
          <AlertCol title={t("pages.calendar.alertSuspended")} players={availability.suspended} />
        </div>
      </AppCard>

      {/* Modal modifica evento */}
      {editingEvent && (
        <EventEditModal
          event={editingEvent}
          onSave={(updates) => {
            onEditEvent?.(editingEvent, updates);
            setEditingEvent(null);
          }}
          onClose={() => setEditingEvent(null)}
        />
      )}
    </div>
  );
}

function WeekKpi({ label, value, tone, sub }) {
  return (
    <AppCard>
      <Badge tone={tone}>{label}</Badge>
      <h2 style={{ margin: "10px 0 5px", fontSize: 28, lineHeight: 1 }}>{value}</h2>
      {sub && <p style={{ margin: 0, fontSize: 12, color: "#64748b", lineHeight: 1.35 }}>{sub}</p>}
    </AppCard>
  );
}

function MatchKindSelect({ event, onChange, compact = false }) {
  const { t } = useTranslation();

  return (
    <select
      value={event.matchKind || event.match_kind || "Campionato"}
      onChange={(e) => {
        e.stopPropagation();
        onChange?.(event, e.target.value);
      }}
      onClick={(e) => e.stopPropagation()}
      aria-label={t("pages.calendar.fieldMatchKind")}
      title={t("pages.calendar.fieldMatchKind")}
      style={{ ...wv.matchKindSelect, ...(compact ? wv.matchKindSelectCompact : {}) }}
    >
      {MATCH_KIND_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {t(option.labelKey)}
        </option>
      ))}
    </select>
  );
}

function AlertCol({ title, players }) {
  const { t } = useTranslation();
  return (
    <div style={wv.alertCol}>
      <strong style={{ fontSize: 13 }}>{title}</strong>
      {players.length ? (
        players.map((p) => (
          <span key={p.id} style={{ color: "#cbd5e1", fontSize: 13 }}>
            {p.name}{p.expectedReturn ? t("pages.calendar.expectedReturn", { date: p.expectedReturn }) : ""}
          </span>
        ))
      ) : (
        <span style={{ color: "#475569", fontSize: 13 }}>{t("pages.calendar.noPlayers")}</span>
      )}
    </div>
  );
}

const wv = {
  page: {
    display: "grid",
    gap: 20,
    width: "100%",
    minWidth: 0,
  },
  navBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    padding: "10px 12px",
    borderRadius: 12,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
  },
  navBarMobile: {
    display: "grid",
    gridTemplateColumns: "1fr",
    justifyItems: "stretch",
  },
  navButtonMobile: {
    width: "100%",
  },
  navCenter: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
    minWidth: 0,
  },
  navLabel: {
    fontWeight: 700,
    fontSize: 15,
    color: "#e2e8f0",
    textAlign: "center",
    overflowWrap: "anywhere",
  },
  todayBtn: {
    background: "none",
    border: "none",
    color: "#38bdf8",
    cursor: "pointer",
    fontSize: 12,
    fontWeight: 700,
    padding: 0,
  },
  kpiGrid:     { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, minWidth: 0 },
  grid:        { display: "grid", gridTemplateColumns: "repeat(7,minmax(180px,1fr))", gap: 10, minWidth: 0 },
  dayCard:     { borderRadius: 12, padding: 12, background: "#131f2e", border: "1px solid rgba(255,255,255,0.10)", minHeight: 154, display: "grid", alignContent: "start", gap: 8, overflow: "hidden", minWidth: 0 },
  dayCardCompact: { minHeight: 126, padding: 10 },
  dayCardMobile: { minHeight: "auto", padding: "10px 14px" },
  dayCardToday:{ background: "rgba(56,189,248,0.09)", border: "1px solid rgba(56,189,248,0.28)" },
  dayCardPast: { opacity: 0.55 },
  dayCardOpen: { background: "rgba(56,189,248,0.06)", border: "1px solid rgba(56,189,248,0.22)" },
  addBtn: {
    width: 36, height: 36, borderRadius: 8,
    background: "rgba(56,189,248,0.15)", border: "1px solid rgba(56,189,248,0.3)",
    color: "#38bdf8", cursor: "pointer", fontSize: 18, fontWeight: 900,
    display: "grid", placeItems: "center", lineHeight: 1, padding: 0, minHeight: 0,
  },
  addBtnCompact: { width: 32, height: 32, fontSize: 16 },
  addBtnSmall: {
    width: 32, height: 32, borderRadius: 7,
    background: "rgba(56,189,248,0.12)", border: "1px solid rgba(56,189,248,0.25)",
    color: "#38bdf8", cursor: "pointer", fontSize: 15, fontWeight: 900,
    display: "grid", placeItems: "center", lineHeight: 1, padding: 0, minHeight: 0,
  },
  dayHeader:      { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, minWidth: 0 },
  dayHeaderMobile:{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 },
  eventList:      { display: "grid", gap: 6, minWidth: 0 },
  eventListMobile:{ display: "grid", gap: 4 },
  event:       { padding: "8px 10px", borderRadius: 10, background: "#1e2d3d", border: "1px solid rgba(255,255,255,0.10)", borderLeft: "3px solid", minWidth: 0 },
  eventCompact:{ padding: "7px 9px" },
  eventTitle:  { margin: "4px 0 0", fontWeight: 700, fontSize: 13, lineHeight: 1.25, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  eventMeta:   { margin: "2px 0 0", fontSize: 12, lineHeight: 1.25, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  iconBtn: {
    width: 32, height: 32, borderRadius: 7, padding: 0, minHeight: 0,
    background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)",
    cursor: "pointer", fontSize: 13, display: "grid", placeItems: "center", lineHeight: 1,
  },
  iconBtnCompact: { width: 28, height: 28, fontSize: 12 },
  matchKindSelect: {
    height: 32,
    maxWidth: 122,
    borderRadius: 7,
    border: "1px solid rgba(251,146,60,0.35)",
    background: "rgba(15,23,42,0.92)",
    color: "#fed7aa",
    cursor: "pointer",
    fontSize: 11,
    fontWeight: 800,
    padding: "0 6px",
  },
  matchKindSelectCompact: {
    height: 28,
    maxWidth: 104,
    fontSize: 10,
    padding: "0 4px",
  },
  muted:       { color: "#475569", margin: 0, fontSize: 12 },
  alertHeader: { display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 },
  alertGrid:   { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12 },
  alertCol:    { display: "grid", gap: 8, padding: 14, borderRadius: 12, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" },
};

// ─────────────────────────────────────────────
// Mini-form aggiunta rapida evento
// ─────────────────────────────────────────────
function QuickAddForm({ date, onSave, onCancel, compact = false }) {
  const { t } = useTranslation();
  const [type,      setType]      = useState("Allenamento");
  const [matchKind, setMatchKind] = useState("Campionato");
  const [title, setTitle] = useState("");
  const [time,  setTime]  = useState("");
  const [notes, setNotes] = useState("");

  function handleSave() {
    onSave({ date, type, matchKind: type === "Partita" ? matchKind : undefined, title: title.trim(), time, notes: notes.trim() });
    setType("Allenamento");
    setTitle("");
    setTime("");
    setNotes("");
  }

  function selectQuickType(value) {
    if (value === "Amichevole") {
      setType("Partita");
      setMatchKind("Amichevole");
      return;
    }
    setType(value);
    if (value === "Partita" && matchKind === "Amichevole") setMatchKind("Campionato");
  }

  const quickTypes = [
    ...EVENT_TYPES.slice(0, 2),
    { value: "Amichevole", labelKey: "pages.matches.matchKindAmichevole" },
    EVENT_TYPES[2],
  ];

  return (
    <div style={{ ...qa.wrap, ...(compact ? qa.wrapCompact : {}) }}>
      {/* Tipo */}
      <div style={qa.typeRow}>
        {quickTypes.map((et) => {
          const isActive = et.value === "Amichevole"
            ? type === "Partita" && matchKind === "Amichevole"
            : type === et.value && !(et.value === "Partita" && matchKind === "Amichevole");
          return (
          <button
            key={et.value}
            onClick={() => selectQuickType(et.value)}
            style={{
              ...qa.typeBtn,
              ...(isActive ? qa.typeBtnActive : {}),
            }}
          >
            {t(et.labelKey)}
          </button>
          );
        })}
      </div>

      {/* Tipo partita — solo per Partita */}
      {type === "Partita" && (
        <div style={{ display: "flex", gap: 6 }}>
          {["Campionato", "Coppa", "Amichevole"].map((k) => (
            <button
              key={k}
              onClick={() => setMatchKind(k)}
              style={{
                ...qa.typeBtn,
                fontSize: 11,
                padding: "3px 8px",
                ...(matchKind === k ? qa.typeBtnActive : {}),
              }}
            >
              {k}
            </button>
          ))}
        </div>
      )}

      {/* Titolo / avversario + orario */}
      <div style={{ display: "flex", gap: 8 }}>
        <input
          style={{ ...qa.input, flex: 1 }}
          placeholder={type === "Partita" ? t("pages.calendar.opponentPlaceholder") : t("pages.calendar.titlePlaceholder")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />
        <input
          type="time"
          style={{ ...qa.input, flex: "0 0 110px" }}
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
      </div>

      {/* Note — solo in modalità non-compact */}
      {!compact && (
        <input
          style={qa.input}
          placeholder={t("pages.calendar.notePlaceholder")}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      )}

      {/* Azioni */}
      <div style={qa.actions}>
        <button onClick={onCancel} style={qa.cancelBtn}>{t("pages.calendar.cancel")}</button>
        <button
          onClick={handleSave}
          disabled={type === "Partita" && !title.trim()}
          style={{
            ...qa.saveBtn,
            opacity: type === "Partita" && !title.trim() ? 0.45 : 1,
          }}
        >
          {t("pages.calendar.addEventBtn")}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Modal modifica evento calendario
// ─────────────────────────────────────────────
function EventEditModal({ event, onSave, onClose }) {
  const { t } = useTranslation();
  const isMatch = event.type === "Partita";

  const [form, setForm] = useState({
    title:    isMatch ? (event.opponent || "") : (event.title || ""),
    date:     event.date || "",
    time:     isMatch ? (event.time || "") : getAgendaEventTime(event),
    notes:    event.notes || "",
    // match-only
    matchKind: event.matchKind || event.match_kind || "Campionato",
    location: event.location || "Casa",
    result:   event.result || "",
    // session-only
    duration: event.duration || 0,
    theme:    event.theme || "",
  });

  function handleSave() {
    const updates = isMatch
      ? {
          opponent: form.title,
          title:    form.title,
          date:     form.date,
          time:     form.time,
          notes:    form.notes,
          matchKind: form.matchKind,
          location: form.location,
          result:   form.result,
        }
      : {
          title:    form.title,
          date:     form.date,
          ...getEventTimeUpdate(form.time),
          notes:    form.notes,
          duration: Number(form.duration) || 0,
          theme:    form.theme,
        };
    onSave(updates);
  }

  return (
    <div style={em.overlay} onClick={onClose}>
      <div style={em.modal} onClick={(e) => e.stopPropagation()}>
        <div style={em.header}>
          <h3 style={{ margin: 0, fontSize: 16 }}>
            {isMatch ? t("pages.calendar.editMatchTitle") : t("pages.calendar.editSessionTitle")}
          </h3>
          <button onClick={onClose} style={em.closeBtn} aria-label="Chiudi">×</button>
        </div>

        <div style={{ display: "grid", gap: 10 }}>
          <label style={em.label}>{isMatch ? t("pages.calendar.fieldOpponent") : t("pages.calendar.fieldTitle")}</label>
          <input
            style={em.input}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder={isMatch ? t("pages.calendar.opponentNamePlaceholder") : t("pages.calendar.sessionTitlePlaceholder")}
            autoFocus
          />

          <label style={em.label}>{t("pages.calendar.fieldDate")}</label>
          <input
            type="date"
            style={em.input}
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />

          <label style={em.label}>{t("pages.calendar.fieldTime")}</label>
          <input
            type="time"
            style={em.input}
            value={form.time}
            onChange={(e) => setForm({ ...form, time: e.target.value })}
          />

          {isMatch && (
            <>
              <label style={em.label}>{t("pages.calendar.fieldMatchKind")}</label>
              <select style={em.input} value={form.matchKind} onChange={(e) => setForm({ ...form, matchKind: e.target.value })}>
                <option value="Campionato">{t("pages.matches.matchKindCampionato")}</option>
                <option value="Coppa">{t("pages.matches.matchKindCoppa")}</option>
                <option value="Amichevole">{t("pages.matches.matchKindAmichevole")}</option>
              </select>

              <label style={em.label}>{t("pages.calendar.fieldLocation")}</label>
              <select style={em.input} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })}>
                <option value="Casa">{t("pages.calendar.locationHome")}</option>
                <option value="Trasferta">{t("pages.calendar.locationAway")}</option>
                <option value="Neutro">{t("pages.calendar.locationNeutral")}</option>
              </select>

              <label style={em.label}>{t("pages.calendar.fieldResult")}</label>
              <input
                style={em.input}
                value={form.result}
                onChange={(e) => setForm({ ...form, result: e.target.value })}
                placeholder={t("pages.calendar.resultPlaceholder")}
              />
            </>
          )}

          {!isMatch && (
            <>
              <label style={em.label}>{t("pages.calendar.fieldTheme")}</label>
              <input
                style={em.input}
                value={form.theme}
                onChange={(e) => setForm({ ...form, theme: e.target.value })}
                placeholder={t("pages.calendar.themePlaceholder")}
              />

              <label style={em.label}>{t("pages.calendar.fieldDuration")}</label>
              <input
                type="number"
                style={em.input}
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value })}
                placeholder="90"
                min={0}
              />
            </>
          )}

          <label style={em.label}>{t("pages.calendar.fieldNotes")}</label>
          <textarea
            style={{ ...em.input, minHeight: 72, resize: "vertical" }}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder={t("pages.calendar.notesPlaceholder")}
          />
        </div>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
          <button onClick={onClose} style={em.cancelBtn}>{t("pages.calendar.cancel")}</button>
          <button onClick={handleSave} style={em.saveBtn}>{t("pages.calendar.saveChanges")}</button>
        </div>
      </div>
    </div>
  );
}

const em = {
  overlay: {
    position: "fixed", inset: 0, zIndex: 1000,
    background: "rgba(0,0,0,0.65)", backdropFilter: "blur(4px)",
    display: "flex", alignItems: "center", justifyContent: "center",
    padding: 16,
  },
  modal: {
    background: "#0f172a",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 18,
    padding: 24,
    width: "100%",
    maxWidth: 420,
    boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
  },
  header: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    marginBottom: 18,
  },
  closeBtn: {
    background: "none", border: "none", color: "#94a3b8",
    fontSize: 22, cursor: "pointer", lineHeight: 1, padding: 0,
  },
  label: {
    fontSize: 11, fontWeight: 800, textTransform: "uppercase",
    color: "#64748b", letterSpacing: 0, marginBottom: 2,
  },
  input: {
    width: "100%", boxSizing: "border-box",
    padding: "9px 12px", borderRadius: 10,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(255,255,255,0.06)",
    color: "#e2e8f0", fontSize: 13, outline: "none",
  },
  cancelBtn: {
    background: "none", border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 10, padding: "8px 16px",
    color: "#94a3b8", cursor: "pointer", fontWeight: 700, fontSize: 13,
  },
  saveBtn: {
    background: "linear-gradient(135deg,#2563eb,#1d4ed8)",
    border: "none", borderRadius: 10, padding: "8px 18px",
    color: "white", cursor: "pointer", fontWeight: 800, fontSize: 13,
  },
};

const qa = {
  wrap: {
    padding: "10px 0 6px",
    borderTop: "1px solid rgba(255,255,255,0.08)",
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    marginBottom: 8,
    display: "grid",
    gap: 6,
  },
  wrapCompact: { padding: "8px 0 4px" },
  typeRow: { display: "flex", gap: 4, flexWrap: "wrap" },
  typeBtn: {
    borderRadius: 9,
    padding: "4px 9px",
    fontSize: 11,
    fontWeight: 700,
    cursor: "pointer",
    color: "white",
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.10)",
  },
  typeBtnActive: {
    background: "rgba(56,189,248,0.22)",
    border: "1px solid rgba(56,189,248,0.45)",
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "6px 8px",
    borderRadius: 8,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(255,255,255,0.06)",
    color: "#e2e8f0",
    fontSize: 12,
    outline: "none",
  },
  actions: { display: "flex", gap: 6, justifyContent: "flex-end" },
  cancelBtn: {
    background: "none", border: "none",
    color: "#64748b", cursor: "pointer", fontSize: 12, fontWeight: 700,
  },
  saveBtn: {
    borderRadius: 8, padding: "5px 10px",
    background: "rgba(56,189,248,0.22)",
    border: "1px solid rgba(56,189,248,0.4)",
    color: "white", cursor: "pointer", fontSize: 12, fontWeight: 800,
  },
};

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// ─────────────────────────────────────────────
// DnD — Draggable event wrapper
// ─────────────────────────────────────────────
function DraggableEvent({ event, children, disabled = false }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: String(event.id),
    data: { event },
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: transform
          ? `translate(${transform.x}px, ${transform.y}px)`
          : undefined,
        opacity: isDragging ? 0.35 : 1,
        cursor: disabled ? "default" : isDragging ? "grabbing" : "grab",
        touchAction: disabled ? "auto" : "none",
        zIndex: isDragging ? 999 : "auto",
        position: isDragging ? "relative" : undefined,
      }}
      {...(disabled ? {} : listeners)}
      {...(disabled ? {} : attributes)}
    >
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────
// DnD — Droppable day cell wrapper
// ─────────────────────────────────────────────
function DroppableDay({ dateKey, style, children }) {
  const { isOver, setNodeRef } = useDroppable({ id: dateKey });

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        outline: isOver ? "2px solid rgba(56,189,248,0.7)" : undefined,
        transition: "outline 0.1s",
      }}
    >
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────
// DnD — Drag overlay preview chip
// ─────────────────────────────────────────────
function DragPreviewChip({ event }) {
  const { t } = useTranslation();
  return (
    <div
      style={{
        padding: "8px 10px",
        borderRadius: 10,
        background: event.type === "Partita"
          ? "rgba(251,146,60,0.35)"
          : event.type === "Altro"
          ? "rgba(56,189,248,0.35)"
          : "rgba(34,197,94,0.35)",
        border: `2px solid ${event.type === "Partita" ? "#fb923c" : event.type === "Altro" ? "#38bdf8" : "#22c55e"}`,
        boxShadow: "0 8px 30px rgba(0,0,0,0.45)",
        fontWeight: 700,
        fontSize: 13,
        color: "white",
        maxWidth: 200,
        cursor: "grabbing",
        backdropFilter: "blur(8px)",
      }}
    >
      <Badge tone={event.type === "Partita" ? "orange" : event.type === "Altro" ? "blue" : "green"}>
        {t(EVENT_TYPES.find((et) => et.value === event.type)?.labelKey ?? "pages.calendar.typeTraining")}
      </Badge>
      <p style={{ margin: "4px 0 0" }}>{event.type === "Partita" ? (event.opponent || event.title) : event.title}</p>
    </div>
  );
}

export default Calendar;
