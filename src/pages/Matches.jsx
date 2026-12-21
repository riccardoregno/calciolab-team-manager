import { defaultSeasonDate } from "../utils/seasons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "../i18n";

import PageHeader from "../components/ui/PageHeader";
import ActionBar from "../components/ui/ActionBar";
import AppCard from "../components/ui/AppCard";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";
import Modal from "../components/ui/Modal";
import { useToast } from "../components/ui/Toast";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { useAreaPermission } from "../components/auth/permissionContext";
import { useIsMobile } from "../hooks/useIsMobile";

import { styles } from "../styles/index.js";
import { createId, formatDate, localDateString, normalizeAppSettings, parseMatchResult } from "../utils/helpers";
import { sendTeamNotification } from "../services/notifications";
import SearchBar from "../components/ui/SearchBar";
import { searchNavigationItems } from "../utils/navigationSearch";
import { useTeamMatchRows } from "../hooks/useTeamMatchRows";
import { emptyDraft, getMatchDraftKey, readDraft } from "../utils/matchCompletionDraft";
import { getMatchCompletionTasks } from "../utils/matchCompletion";
import MatchScopeFilters from "../components/statistics/MatchScopeFilters";
import { inheritOpponentWithdrawal, isWithdrawnFixture, markOpponentWithdrawn, withdrawalKey } from "../utils/matchWithdrawal.js";
import { buildHomeAwayScorePayload, isValidMatchScore } from "../utils/matchScore";

const MATCH_MODAL_QUERY = "match";
const MATCH_DRAFT_KEY = "calciolab_match_draft_v2";
const STATUS_LABEL_KEYS = {
  Vinta: "pages.matches.statusWon",
  Persa: "pages.matches.statusLost",
  Pareggio: "pages.matches.statusDraw",
  "In programma": "pages.matches.statusScheduled",
};
const LOCATION_LABEL_KEYS = {
  Casa: "pages.matches.home",
  Trasferta: "pages.matches.away",
  Neutro: "pages.matches.neutral",
};

function getMatchStatusLabel(status, t) {
  return t(STATUS_LABEL_KEYS[status] || STATUS_LABEL_KEYS["In programma"]);
}

function getMatchStatusTone(status) {
  if (status === "Vinta") return "green";
  if (status === "Persa") return "red";
  if (status === "Pareggio") return "orange";
  return "blue";
}

function translateLocation(location, t) {
  return t(LOCATION_LABEL_KEYS[location] || LOCATION_LABEL_KEYS.Casa);
}

function getMatchPlayerIds(match) {
  return [...new Set([
    ...(match?.lineup?.calledUpIds || []),
    ...(match?.lineup?.starterIds || []),
    ...(match?.lineup?.benchIds || []),
    ...(match?.convocazione?.playerIds || []),
  ].map(String).filter(Boolean))];
}

function Matches({ matches, matchScope, setMatches, players = [], appSettings = {}, loading = false, teamId = null, seasonBounds = null }) {
  const { t } = useTranslation();
  const defaultDate = defaultSeasonDate(seasonBounds, localDateString());
  const draftPrefix = MATCH_DRAFT_KEY + ":" + (teamId || "local") + ":" + (seasonBounds?.id || "legacy");
  const isMobile = useIsMobile();
  const location = useLocation();
  const navigate = useNavigate();
  const { canManage } = useAreaPermission();
  const { showToast, ToastContainer } = useToast();
  const [confirmState, setConfirmState] = useState(null);
  const workspaceProfile = normalizeAppSettings(appSettings).workspaceProfile;
  const clubName = workspaceProfile.teamName || workspaceProfile.clubName || "CalcioLab";
  const clubLogo = workspaceProfile.logo || "";
  const clubLogoSize = Number(workspaceProfile.logoSize || 100);
  const searchParams = new URLSearchParams(location.search);
  const openModal = searchParams.get("modal") === MATCH_MODAL_QUERY;
  const modalEditId = searchParams.get("edit") || "";
  const modalKeyRef = useRef("");
  const [editingId, setEditingId] = useState(null);
  const [resultEditId, setResultEditId] = useState(null);
  const [resultDraft, setResultDraft] = useState({ home: "", away: "" });
  const [matchSearch, setMatchSearch] = useState("");
  const matchView = searchParams.get("view") || "all";
  const matchRows = useTeamMatchRows(teamId);
  const [form, setForm] = useState(() => loadMatchDraft(`${draftPrefix}:new`, emptyMatch(clubLogo, defaultDate)));
  const [formErrors, setFormErrors] = useState({});
  const [importSummary, setImportSummary] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const savingRef = useRef(false);
  const importFileRef = useRef(null);
  const scopedMatches = matchScope?.fixtures ?? matchScope?.matches ?? matches;
  const validFixtures = useMemo(() => scopedMatches.filter((match) => !isWithdrawnFixture(match)), [scopedMatches]);
  const sortedMatches = useMemo(
    () => [...scopedMatches].sort((a, b) => compareMatchesByEncounterOrder(a, b, localDateString())),
    [scopedMatches]
  );
  const focusMatch = useMemo(
    () => getFocusMatch(validFixtures, localDateString()),
    [validFixtures]
  );
  const playedMatchIds = useMemo(
    () => new Set(validFixtures.filter((match) => parseMatchResult(match.result, match)).map((match) => String(match.id))),
    [validFixtures]
  );
  const searching = Boolean(matchSearch.trim());
  const searchedMatches = useMemo(() => searchNavigationItems(sortedMatches, matchSearch, (match) =>
    [match.opponent, match.date, formatDate(match.date), match.competition, match.location].filter(Boolean).join(" ")
  ), [sortedMatches, matchSearch]);
  const archiveMatches = searchedMatches.filter((match) => searching || String(match.id) !== String(focusMatch?.id));
  const completionTasks = useMemo(() => getMatchCompletionTasks({
    matches: searchedMatches.filter((match) => !isWithdrawnFixture(match)), players, rows: matchRows.rows,
    canCheckMinutes: !matchRows.unavailable && !matchRows.error,
  }), [searchedMatches, players, matchRows.rows, matchRows.unavailable, matchRows.error]);

  const tasksByMatch = new Map(completionTasks.map((task) => [task.match.id, task]));
  const draftMatches = [];
  for (const match of searchedMatches) {
    if (!canManage || isWithdrawnFixture(match) || readDraft(getMatchDraftKey(teamId, match.id)) === emptyDraft) continue;
    draftMatches.push({ ...tasksByMatch.get(match.id), match, hasDraft: true });
    tasksByMatch.delete(match.id);
  }
  const pendingMatches = [...draftMatches, ...tasksByMatch.values()];

  function setMatchView(view) {
    const params = new URLSearchParams(location.search);
    if (view === "all") params.delete("view");
    else params.set("view", view);
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  }
  const visibleMatches = archiveMatches.filter((match) => {
    const played = playedMatchIds.has(String(match.id));
    return matchView === "played" ? played : matchView === "upcoming" ? !played && !isWithdrawnFixture(match) : true;
  });

  function openResultEdit(match) {
    const parsed = parseMatchResult(match.result, match);
    setResultDraft({
      home: parsed ? String(parsed.homeGoals) : "",
      away: parsed ? String(parsed.awayGoals) : "",
    });
    setResultEditId(match.id);
  }

  function saveResult(matchId) {
    if (!canManage || !isValidMatchScore(resultDraft.home, resultDraft.away)) {
      showToast("Inserisci entrambi i punteggi con numeri interi da zero in su, oppure lascia entrambi vuoti.", "warn");
      return;
    }
    const h = resultDraft.home.trim();
    const a = resultDraft.away.trim();
    setMatches((prev) => prev.map((m) => {
      if (m.id !== matchId) return m;
      return {
        ...m,
        ...buildHomeAwayScorePayload(m, h, a),
      };
    }));
    setResultEditId(null);
  }

  useEffect(() => {
    if (!openModal) {
      modalKeyRef.current = "";
      return;
    }

    const draftKey = `${draftPrefix}:${modalEditId || "new"}`;
    if (modalKeyRef.current === draftKey) return;

    modalKeyRef.current = draftKey;

    if (modalEditId) {
      const match = matches.find((item) => String(item.id) === String(modalEditId));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEditingId(modalEditId);
      clearMatchDraft(modalEditId, draftPrefix);
      setForm(match ? matchToForm(match) : emptyMatch(clubLogo, defaultDate));
      return;
    }

    setEditingId(null);
    const fallback = emptyMatch(clubLogo, defaultDate);
    let stored = null;
    try { stored = localStorage.getItem(draftKey); } catch { /* noop */ }
    setForm(loadMatchDraft(draftKey, fallback));
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if ((parsed.opponent || "").trim() || parsed.date) {
          showToast(t("pages.matches.draftRestored"), "info", {
            action: {
              label: t("pages.matches.discardDraft"),
              fn: () => {
                try { localStorage.removeItem(draftKey); } catch { /* noop */ }
                setForm(emptyMatch(clubLogo, defaultDate));
              },
            },
            duration: 6000,
          });
        }
      } catch { /* noop */ }
    }
  }, [clubLogo, matches, modalEditId, openModal, showToast, t, defaultDate, draftPrefix]);

  useEffect(() => {
    if (!openModal || !modalKeyRef.current || modalEditId) return;
    try {
      localStorage.setItem(modalKeyRef.current, JSON.stringify(form));
    } catch {
      /* localStorage can be unavailable in restricted browsers */
    }
  }, [form, modalEditId, openModal]);

  function handleLogoUpload(field, file) {
    if (!canManage) return;
    if (!file) return;

    const reader = new FileReader();

    reader.onloadend = () => {
      setForm((prev) => ({
        ...prev,
        [field]: reader.result,
      }));
    };

    reader.readAsDataURL(file);
  }

  function saveMatch() {
    if (!canManage) return;
    if (savingRef.current) return;
    if (seasonBounds && (form.date < seasonBounds.start_date || form.date > seasonBounds.end_date)) { showToast(t("seasons.errors.SEASON_EVENT_DATE"), "warn"); return; }
    const errors = {};
    if (!form.opponent.trim()) errors.opponent = true;
    if (!form.date) errors.date = true;
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      showToast(t("pages.matches.missingOpponent"), "warn");
      return;
    }
    if (!isValidMatchScore(form.goalsFor, form.goalsAgainst)) {
      showToast("Inserisci entrambi i punteggi con numeri interi da zero in su, oppure lascia entrambi vuoti.", "warn");
      return;
    }
    setFormErrors({});
    savingRef.current = true;

    // Calcola result dalla coppia strutturata; se i campi sono vuoti la partita è "In programma"
    const scorePayload = buildHomeAwayScorePayload(form, form.goalsFor, form.goalsAgainst);

    const payload = {
      ...form,
      ...scorePayload,
      id: editingId || createId("match"),
      type: "Partita",
      title: getMatchTitle(form, clubName).plain,
      homeLogo: form.homeLogo || clubLogo,
    };

    if (editingId) {
      const existing = matches.find((m) => m.id === editingId);
      const changed = existing && (
        existing.date !== payload.date ||
        existing.time !== payload.time ||
        existing.venue !== payload.venue
      );
      setMatches((prevMatches) => prevMatches.map((m) => (m.id === editingId ? payload : m)));
      if (changed && teamId) {
        sendTeamNotification({
          teamId,
          type: "match_update",
          payload: { opponent: payload.opponent, date: payload.date, time: payload.time || "", venue: payload.venue || "" },
        });
      }
    } else {
      setMatches((prevMatches) => [...prevMatches, inheritOpponentWithdrawal(prevMatches, payload, seasonBounds?.id)]);
    }

    clearMatchDraft(editingId || "new", draftPrefix);
    setForm(emptyMatch(clubLogo, defaultDate));
    closeMatchModal();
    showToast(editingId ? t("pages.matches.matchUpdated") : t("pages.matches.matchSaved"), "ok");
    setTimeout(() => { savingRef.current = false; }, 500);
  }

  function editMatch(match) {
    if (!canManage) return;
    openMatchModal(match.id);
  }

  function openNewMatch() {
    if (!canManage) return;
    openMatchModal();
  }

  function openMatchModal(editId = "") {
    const params = new URLSearchParams(location.search);
    params.set("modal", MATCH_MODAL_QUERY);
    if (editId) params.set("edit", String(editId));
    else params.delete("edit");
    navigate({ pathname: location.pathname, search: `?${params.toString()}` }, { replace: false });
  }

  function closeMatchModal({ resetDraft = false } = {}) {
    if (resetDraft) clearMatchDraft(editingId || modalEditId || "new", draftPrefix);
    const params = new URLSearchParams(location.search);
    params.delete("modal");
    params.delete("edit");
    const nextSearch = params.toString();
    setEditingId(null);
    setForm(emptyMatch(clubLogo, defaultDate));
    setFormErrors({});
    navigate(
      { pathname: location.pathname, search: nextSearch ? `?${nextSearch}` : "" },
      { replace: true }
    );
  }

  function importCalendar(file) {
    if (!canManage) return;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let imported = [];
      const rawText = String(reader.result || "").trim();
      // Prova JSON prima (inizia con '[' o '{'), poi fallback CSV
      if (rawText.startsWith("[") || rawText.startsWith("{")) {
        try {
          const parsed = JSON.parse(rawText);
          const arr = Array.isArray(parsed) ? parsed : [parsed];
          imported = arr.map((m) => ({
            ...emptyMatch(clubLogo, defaultDate),
            ...m,
            id: m.id || createId("match"),
          }));
        } catch {
          // JSON non valido, prova come CSV
        }
      }
      if (!imported.length) {
        const rows = parseCsv(rawText);
        imported = rows.map((row) => calendarRowToMatch(row, clubLogo, clubName)).filter(Boolean);
      }

      if (!imported.length) {
        showToast(t("pages.matches.noValidMatches"), "warn");
        return;
      }

      const existingKeys = new Set(matches.map(getMatchIdentity));
      const uniqueImported = imported.filter((match) => !existingKeys.has(getMatchIdentity(match)));
      const duplicates = imported.filter((match) => existingKeys.has(getMatchIdentity(match)));

      setImportPreview({
        fileName: file.name,
        total: imported.length,
        newMatches: uniqueImported.sort(sortMatchesByDate),
        duplicates,
      });
    };
    reader.readAsText(file);
  }

  function confirmCalendarImport() {
    if (!canManage) return;
    const newMatches = importPreview?.newMatches || [];
    setMatches((prevMatches) => [...prevMatches, ...newMatches.map((match) => inheritOpponentWithdrawal(prevMatches, match, seasonBounds?.id))].sort(sortMatchesByDate));
    setImportSummary({
      total: importPreview?.total || 0,
      added: newMatches.length,
      skipped: importPreview?.duplicates?.length || 0,
      fileName: importPreview?.fileName || "",
    });
    setImportPreview(null);
    showToast(t("pages.matches.matchesImported", { count: newMatches.length }), newMatches.length ? "ok" : "info");
  }

  function toggleWithdrawal(match) {
    if (!canManage || !withdrawalKey(match)) return;
    const withdraw = !isWithdrawnFixture(match);
    const action = withdraw ? "withdrawOpponent" : "restoreOpponent";
    setConfirmState({
      message: t(`pages.matches.${action}Confirm`, { opponent: match.opponent }),
      confirmLabel: t(`pages.matches.${action}`),
      onConfirm: () => setMatches((fixtures) => markOpponentWithdrawn(fixtures, match, withdraw, seasonBounds?.id)),
    });
  }

  function deleteMatch(id) {
    if (!canManage) return;
    const removed = matches.find((m) => m.id === id);
    if (!removed) return;
    setConfirmState({
      message: t("pages.matches.deleteConfirm"),
      confirmLabel: t("common.delete"),
      confirmTone: "red",
      onConfirm: () => {
        setMatches((prev) => prev.filter((m) => m.id !== id));
        showToast(t("pages.matches.matchDeleted"), "info", {
          duration: 5000,
          action: {
            label: t("common.undo"),
            fn: () => setMatches((prev) => [...prev, removed].sort(sortMatchesByDate)),
          },
        });
      },
    });
  }

  return (
    <div style={styles.page}>
      <ToastContainer />
      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
      <PageHeader
        title={t("pages.matches.title")}
        subtitle={t("pages.matches.subtitle")}
        action={
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Link to="/match-day" style={{ textDecoration: "none" }}>
              <Button variant="ghost">{t("pages.matches.matchDay")}</Button>
            </Link>
            {canManage && (
              <>
                <input
                  ref={importFileRef}
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={(event) => {
                    importCalendar(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                  style={{ display: "none" }}
                />
                <Button variant="ghost" onClick={() => importFileRef.current?.click()}>
                  {t("pages.matches.importCsv")}
                </Button>
                <Button onClick={openNewMatch}>{t("pages.matches.newMatch")}</Button>
              </>
            )}
          </div>
        }
      />

      <ActionBar
        eyebrow={t("pages.matches.title")}
        title="Centro partite"
        subtitle="Gestisci convocazioni e risultati. Apri il tabellino per minuti, gol, assist e gol subiti dei portieri."
        meta={<Badge tone="blue">{validFixtures.length} {t("pages.matches.matchesCount")}</Badge>}
      />

      <MatchScopeFilters scope={matchScope} />
      {!loading && focusMatch && !searching && matchView !== "pending" && (
        <MatchFocusCard
          match={focusMatch}
          clubName={clubName}
          players={players}
          t={t}
          isMobile={isMobile}
          canManage={canManage}
          resultEditId={resultEditId}
          resultDraft={resultDraft}
          setResultDraft={setResultDraft}
          openResultEdit={openResultEdit}
          saveResult={saveResult}
          closeResultEdit={() => setResultEditId(null)}
          editMatch={editMatch}
          deleteMatch={deleteMatch}
          toggleWithdrawal={toggleWithdrawal}
        />
      )}

      {importSummary && (
        <AppCard>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <div>
              <h3 style={{ margin: "0 0 6px", lineHeight: 1.2 }}>{t("pages.matches.importCompleted")}</h3>
              <p style={{ color: "#94a3b8", margin: 0 }}>
                {importSummary.fileName} · {importSummary.added} {t("pages.matches.matchesAdded")}
                {importSummary.skipped > 0 ? ` · ${importSummary.skipped} ${t("pages.matches.duplicatesIgnored")}` : ""}
              </p>
            </div>
            <Button variant="ghost" onClick={() => setImportSummary(null)}>{t("pages.matches.hideImport")}</Button>
          </div>
        </AppCard>
      )}

      {loading && matches.length === 0 ? (
        <SkeletonList rows={4} cols={3} />
      ) : scopedMatches.length === 0 ? (
        <EmptyState
          icon="🏟️"
          title={t("pages.matches.noMatchesTitle")}
          text={t("pages.matches.noMatchesText")}
          steps={canManage ? [
            { title: "Aggiungi la prima partita", text: "Clicca il pulsante qui sotto e inserisci avversario e data." },
            { title: "Gestisci la convocazione", text: "Seleziona i giocatori convocati — riceveranno una notifica automatica." },
            { title: "Inserisci il risultato", text: "Dopo la gara, tocca il punteggio nella card per aggiornarlo." },
          ] : undefined}
          action={
            canManage ? <button
              onClick={openNewMatch}
              style={{
                marginTop: 12, padding: "9px 20px", borderRadius: 10,
                background: "rgba(96,165,250,0.15)", border: "1px solid rgba(96,165,250,0.35)",
                color: "#93c5fd", fontSize: 13, fontWeight: 700, cursor: "pointer",
              }}
            >
              {t("pages.matches.newMatch")}
            </button> : null
          }
        />
      ) : (
        <div
          style={{
            display: "grid",
            gap: 14,
          }}
        >
          <MatchListToolbar
            t={t}
            activeView={matchView}
            onChange={setMatchView}
            search={matchSearch}
            onSearch={setMatchSearch}
            counts={{
              all: archiveMatches.length,
              played: archiveMatches.filter((match) => playedMatchIds.has(String(match.id))).length,
              upcoming: archiveMatches.filter((match) => !isWithdrawnFixture(match) && !playedMatchIds.has(String(match.id))).length,
              pending: pendingMatches.length,
            }}
          />
          {matchView === "pending" ? (
            <>
              {matchRows.loading && <p role="status">{t("pages.matches.completionLoading")}</p>}
              {matchRows.error && (
                <AppCard>
                  <p role="alert">{t("pages.matches.completionError")}</p>
                  <Button variant="ghost" onClick={matchRows.retry}>{t("pages.matches.completionRetry")}</Button>
                </AppCard>
              )}
              {pendingMatches.map(({ match, missingResult, missingFormation, missingMinutes = 0, hasDraft }) => (
                <AppCard key={match.id} title={getMatchTitle(match, clubName).plain}
                  subtitle={[formatDate(match.date), match.competition].filter(Boolean).join(" / ")}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {hasDraft && <Badge tone="blue">{t("pages.matches.localMatchDraft")}</Badge>}
                    {missingResult && <Badge tone="orange">{t("pages.matches.completionResult")}</Badge>}
                    {missingFormation && <Badge tone="orange">{t("pages.matches.completionFormation")}</Badge>}
                    {missingMinutes > 0 && <Badge tone="orange">{t("pages.matches.completionMinutes", { count: missingMinutes })}</Badge>}
                  </div>
                  {canManage && (
                    <Link to={`/match-completion/${encodeURIComponent(match.id)}`} style={{ ...matchStyles.completionLink, marginTop: 12 }}>
                      {t(hasDraft ? "pages.matches.resumeMatchDraft" : "pages.matches.completeMatchSheet")}
                    </Link>
                  )}
                </AppCard>
              ))}
              {!pendingMatches.length && !matchRows.loading && !matchRows.error && (
                <AppCard><p style={{ margin: 0 }}>{t(matchSearch ? "pages.matches.noViewMatches" : "pages.matches.completionEmpty")}</p></AppCard>
              )}
            </>
          ) : <>
          {visibleMatches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              clubName={clubName}
              clubLogo={match.homeLogo}
              clubLogoSize={clubLogoSize}
              players={players}
              t={t}
              isMobile={isMobile}
              canManage={canManage}
              resultEditId={resultEditId}
              resultDraft={resultDraft}
              setResultDraft={setResultDraft}
              openResultEdit={openResultEdit}
              saveResult={saveResult}
              closeResultEdit={() => setResultEditId(null)}
              editMatch={editMatch}
              deleteMatch={deleteMatch}
              toggleWithdrawal={toggleWithdrawal}
            />
          ))}
          {visibleMatches.length === 0 && (
            <AppCard>
              <p style={{ color: "#94a3b8", margin: 0 }}>{t("pages.matches.noViewMatches")}</p>
              {matchSearch && <Button variant="ghost" onClick={() => setMatchSearch("")}>Cancella ricerca</Button>}
            </AppCard>
          )}
          </>}
        </div>
      )}

      {openModal && (
        <Modal
          title={editingId ? t("pages.matches.editMatch") : t("pages.matches.newMatchTitle")}
          onClose={() => closeMatchModal()}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
              gap: 14,
            }}
          >
            <div>
              <input
                placeholder={t("pages.matches.opponentPlaceholder")}
                value={form.opponent}
                onChange={(e) => { setForm(previous => ({ ...previous, opponent: e.target.value })); if (formErrors.opponent) setFormErrors((p) => ({ ...p, opponent: false })); }}
                style={{ ...styles.input, ...(formErrors.opponent ? matchStyles.inputError : {}) }}
              />
              {formErrors.opponent && <span style={matchStyles.errorMsg}>{t("pages.matches.missingOpponent")}</span>}
            </div>

            <div>
              <input
                type="date" min={seasonBounds?.start_date} max={seasonBounds?.end_date}
                value={form.date}
                onChange={(e) => { setForm(previous => ({ ...previous, date: e.target.value })); if (formErrors.date) setFormErrors((p) => ({ ...p, date: false })); }}
                style={{ ...styles.input, ...(formErrors.date ? matchStyles.inputError : {}) }}
              />
              {formErrors.date && <span style={matchStyles.errorMsg}>{t("pages.matches.dateRequired")}</span>}
            </div>

            <input
              type="time"
              value={form.time}
              onChange={(e) => setForm({ ...form, time: e.target.value })}
              style={styles.input}
            />

            <select
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              style={styles.input}
            >
              <option value="Casa">{t("pages.matches.home")}</option>
              <option value="Trasferta">{t("pages.matches.away")}</option>
              <option value="Neutro">{t("pages.matches.neutral")}</option>
            </select>

            <select
              value={form.matchKind}
              onChange={(e) => setForm({ ...form, matchKind: e.target.value })}
              style={styles.input}
              title={t("pages.matches.matchKindHint")}
            >
              <option value="Campionato">{t("pages.matches.matchKindCampionato")}</option>
              <option value="Coppa">{t("pages.matches.matchKindCoppa")}</option>
              <option value="Amichevole">{t("pages.matches.matchKindAmichevole")}</option>
            </select>

            {/* Risultato strutturato: due campi numerici separati da "–" */}
            <label style={{ display: "grid", gap: 6, color: "#94a3b8", fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>
              <span>{t("pages.matches.scoreHomeAwayLabel")}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="number"
                  min="0"
                  max="99"
                  aria-label={t("pages.matches.scoreHome")}
                  placeholder="0"
                  value={form.goalsFor}
                  onChange={(e) => setForm({ ...form, goalsFor: e.target.value })}
                  style={{ ...styles.input, textAlign: "center", flex: 1 }}
                />
                <span style={{ color: "#94a3b8", fontWeight: 900, fontSize: 22, lineHeight: 1, flexShrink: 0 }}>–</span>
                <input
                  type="number"
                  min="0"
                  max="99"
                  aria-label={t("pages.matches.scoreAway")}
                  placeholder="0"
                  value={form.goalsAgainst}
                  onChange={(e) => setForm({ ...form, goalsAgainst: e.target.value })}
                  style={{ ...styles.input, textAlign: "center", flex: 1 }}
                />
              </div>
            </label>

            <input
              placeholder={t("pages.matches.competitionPlaceholder")}
              value={form.competition}
              onChange={(e) => setForm({ ...form, competition: e.target.value })}
              style={styles.input}
            />

            <input
              placeholder={t("pages.matches.matchdayPlaceholder")}
              value={form.matchday}
              onChange={(e) => setForm({ ...form, matchday: e.target.value })}
              style={styles.input}
            />

            <input
              placeholder={t("pages.matches.venueNamePlaceholder")}
              value={form.venueName}
              onChange={(e) => setForm({ ...form, venueName: e.target.value })}
              style={styles.input}
            />

            <input
              placeholder={t("pages.matches.venueAddressPlaceholder")}
              value={form.venueAddress}
              onChange={(e) => setForm({ ...form, venueAddress: e.target.value })}
              style={styles.input}
            />

            <select
              value={form.formation}
              onChange={(e) => setForm({ ...form, formation: e.target.value })}
              style={styles.input}
            >
              <option>4-2-3-1</option>
              <option>4-3-3</option>
              <option>4-4-2</option>
              <option>3-5-2</option>
              <option>3-4-1-2</option>
              <option>3-4-2-1</option>
              <option>4-3-1-2</option>
            </select>

            <LogoUploader
              label={t("pages.matches.homeLogo")}
              value={form.homeLogo}
              onChange={(file) => handleLogoUpload("homeLogo", file)}
            />

            <LogoUploader
              label={t("pages.matches.awayLogo")}
              value={form.awayLogo}
              onChange={(file) => handleLogoUpload("awayLogo", file)}
            />

            <textarea
              placeholder={t("pages.matches.notesPlaceholder")}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              style={{
                ...styles.input,
                minHeight: 120,
                gridColumn: "1 / -1",
              }}
            />
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 12,
              marginTop: 24,
            }}
          >
            <Button
              variant="ghost"
              onClick={() => closeMatchModal({ resetDraft: true })}
            >
              {t("common.cancel")}
            </Button>

            <Button onClick={saveMatch}>
              {editingId ? t("pages.matches.updateMatch") : t("pages.matches.saveMatch")}
            </Button>
          </div>
        </Modal>
      )}

      {importPreview && (
        <Modal
          title={t("pages.matches.importPreviewTitle")}
          onClose={() => setImportPreview(null)}
        >
          <div style={{ display: "grid", gap: 16 }}>
            <div style={previewStyles.summaryGrid}>
              <PreviewStat label={t("pages.matches.importFile")} value={importPreview.fileName} />
              <PreviewStat label={t("pages.matches.importRead")} value={importPreview.total} />
              <PreviewStat label={t("pages.matches.importNew")} value={importPreview.newMatches.length} tone="#86efac" />
              <PreviewStat label={t("pages.matches.importDuplicates")} value={importPreview.duplicates.length} tone="#fbbf24" />
            </div>

            <div>
              <h3 style={previewStyles.title}>{t("pages.matches.matchesToImport")}</h3>
              {importPreview.newMatches.length === 0 ? (
                <p style={previewStyles.muted}>{t("pages.matches.noNewMatches")}</p>
              ) : (
                <div style={previewStyles.tableWrap}>
                  <table style={previewStyles.table}>
                    <thead>
                      <tr>
                        <th style={previewStyles.th}>{t("common.date")}</th>
                        <th style={previewStyles.th}>{t("pages.matches.importTimeCol")}</th>
                        <th style={previewStyles.th}>{t("pages.matches.opponentPlaceholder")}</th>
                        <th style={previewStyles.th}>{t("pages.matches.importVenueType")}</th>
                        <th style={previewStyles.th}>{t("pages.matches.importVenueName")}</th>
                        <th style={previewStyles.th}>{t("pages.matches.importCompetition")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importPreview.newMatches.map((match) => (
                        <tr key={getMatchIdentity(match)}>
                          <td style={previewStyles.td}>{formatDate(match.date)}</td>
                          <td style={previewStyles.td}>{match.time || "-"}</td>
                          <td style={previewStyles.td}>{match.opponent}</td>
                          <td style={previewStyles.td}>{translateLocation(match.location, t)}</td>
                          <td style={previewStyles.td}>{formatMatchVenue(match, t)}</td>
                          <td style={previewStyles.td}>{[match.competition, match.matchday].filter(Boolean).join(" · ") || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {importPreview.duplicates.length > 0 && (
              <div>
                <h3 style={previewStyles.title}>{t("pages.matches.ignoredDuplicates")}</h3>
                <div style={previewStyles.duplicateGrid}>
                  {importPreview.duplicates.slice(0, 8).map((match) => (
                    <span key={getMatchIdentity(match)} style={previewStyles.duplicatePill}>
                      {formatDate(match.date)} · {match.time || "--:--"} · {match.opponent}
                    </span>
                  ))}
                  {importPreview.duplicates.length > 8 && (
                    <span style={previewStyles.duplicatePill}>+{importPreview.duplicates.length - 8} {t("pages.matches.moreItems")}</span>
                  )}
                </div>
              </div>
            )}

            <div style={previewStyles.actions}>
              <Button variant="ghost" onClick={() => setImportPreview(null)}>
                {t("common.cancel")}
              </Button>
              <Button onClick={confirmCalendarImport} disabled={importPreview.newMatches.length === 0}>
                {t("pages.matches.confirmImport")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function PreviewStat({ label, value, tone = "#e2e8f0" }) {
  return (
    <div style={previewStyles.stat}>
      <span style={previewStyles.statLabel}>{label}</span>
      <strong style={{ ...previewStyles.statValue, color: tone }}>{value}</strong>
    </div>
  );
}

function MatchListToolbar({ t, activeView, onChange, counts, search, onSearch }) {
  const views = [
    ["all", t("pages.matches.viewAll"), counts.all],
    ["played", t("pages.matches.viewPlayed"), counts.played],
    ["upcoming", t("pages.matches.viewUpcoming"), counts.upcoming],
    ["pending", t("pages.matches.viewPending"), counts.pending],
  ];

  return (
    <div className="daily-archive-toolbar" style={matchStyles.listToolbar}>
      <div>
        <h3 style={matchStyles.listTitle}>{t("pages.matches.historyAccessTitle")}</h3>
        <p style={matchStyles.listSubtitle}>{t("pages.matches.historyAccessSubtitle")}</p>
      </div>
      <SearchBar value={search} onChange={onSearch} placeholder="Cerca avversario, competizione o data…" />
      <div style={matchStyles.segmented} role="group" aria-label="Filtra partite">
        {views.map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            aria-pressed={activeView === key}
            style={{
              ...matchStyles.segmentButton,
              ...(activeView === key ? matchStyles.segmentButtonActive : {}),
            }}
          >
            {label} <span style={matchStyles.segmentCount}>{count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function MatchFocusCard({
  match,
  clubName,
  t,
  canManage,
  resultEditId,
  resultDraft,
  setResultDraft,
  openResultEdit,
  saveResult,
  closeResultEdit,
  editMatch,
  deleteMatch,
  toggleWithdrawal,
}) {
  const score = parseMatchResult(match.result, match);
  const status = getMatchStatus(score);
  const isPast = String(match.date || "") <= localDateString();
  const actionTitle = isPast ? "Ultima partita" : "Prossima partita";
  const matchTitle = getMatchTitle(match, clubName);
  const detail = [
    formatDate(match.date),
    match.time,
    match.location ? translateLocation(match.location, t) : "",
    [match.competition, match.matchday].filter(Boolean).join(" · "),
  ].filter(Boolean).join(" · ");

  return (
    <AppCard style={matchStyles.focusCard}>
      <div
        style={{
          ...matchStyles.focusLayout,
          gridTemplateColumns: "1fr",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <Badge tone={isPast ? "orange" : "blue"}>{actionTitle}</Badge>
          <h2 style={matchStyles.focusTitle}>
            {matchTitle.home} <span style={{ color: "#64748b" }}>vs</span> {matchTitle.away}
          </h2>
          <p style={matchStyles.focusMeta}>{detail || "-"}</p>
          <div style={matchStyles.focusBadges}>
            <Badge tone={getMatchStatusTone(status)}>{getMatchStatusLabel(status, t)}</Badge>
            <Badge tone={match.lineup?.ready ? "green" : "blue"}>
              {match.lineup?.ready ? "Distinta pronta" : "Scheda gara"}
            </Badge>
          </div>
        </div>

        <div style={matchStyles.focusActions}>
          <div style={matchStyles.focusScoreBox}>
            {resultEditId === match.id ? (
              <div style={matchStyles.scoreEditWrap}>
                <span style={matchStyles.scoreEditLabel}>{t("pages.matches.scoreHomeShort")}</span>
                <input
                  type="number"
                  min="0"
                  aria-label={t("pages.matches.scoreHome")} inputMode="numeric" step="1" value={resultDraft.home}
                  onChange={(e) => setResultDraft((draft) => ({ ...draft, home: e.target.value }))}
                  style={matchStyles.scoreInput}
                />
                <span style={matchStyles.scoreEditLabel}>{t("pages.matches.scoreAwayShort")}</span>
                <input
                  type="number"
                  min="0"
                  aria-label={t("pages.matches.scoreAway")} inputMode="numeric" step="1" value={resultDraft.away}
                  onChange={(e) => setResultDraft((draft) => ({ ...draft, away: e.target.value }))}
                  style={matchStyles.scoreInput}
                />
                <button onClick={() => saveResult(match.id)} style={matchStyles.iconSave} aria-label="Salva risultato">✓</button>
                <button onClick={closeResultEdit} style={matchStyles.iconClose} aria-label="Chiudi">×</button>
              </div>
            ) : (
              <Button variant={score ? "ghost" : "primary"} onClick={canManage ? () => openResultEdit(match) : undefined} style={{ width: "100%" }}>
                {score ? `${t("pages.matches.resultPrefix")} ${formatHomeAwayScore(score)}` : t("pages.matches.addResult")}
              </Button>
            )}
          </div>
          <Link to={`/match-stats/${match.id}`} style={{ textDecoration: "none", minWidth: 0 }}>
            <Button style={{ width: "100%" }}>
              Inserisci dati giocatori
            </Button>
          </Link>
          <Link to={`/match-day/${match.id}`} style={{ textDecoration: "none", minWidth: 0 }}>
            <Button variant="ghost" style={{ width: "100%" }}>
              Distinta e modulo
            </Button>
          </Link>
          <Link to={`/match-convocation/${match.id}`} style={{ textDecoration: "none", minWidth: 0 }}>
            <Button variant="ghost" style={{ width: "100%" }}>
              Convocazione
            </Button>
          </Link>
          {canManage && (
            <>
              <Button variant="ghost" onClick={() => editMatch(match)} style={{ minWidth: 0 }}>
                {t("common.edit")}
              </Button>
              {withdrawalKey(match) && <Button variant="ghost" onClick={() => toggleWithdrawal(match)}>
                  {t("pages.matches.withdrawOpponent")}
                </Button>}
              <Button variant="danger" onClick={() => deleteMatch(match.id)} style={{ minWidth: 0 }}>
                {t("common.delete")}
              </Button>
            </>
          )}
        </div>
      </div>

    </AppCard>
  );
}

function MatchCard({
  match,
  clubName,
  clubLogo,
  clubLogoSize,
  players,
  t,
  isMobile,
  canManage,
  resultEditId,
  resultDraft,
  setResultDraft,
  openResultEdit,
  saveResult,
  closeResultEdit,
  editMatch,
  deleteMatch,
  toggleWithdrawal,
}) {
  const score = parseMatchResult(match.result, match);
  const status = getMatchStatus(score);
  if (isWithdrawnFixture(match)) {
    const title = getMatchTitle(match, clubName).plain;
    return (
      <AppCard title={title} subtitle={formatDate(match.date)}>
        <Badge tone="orange">{t(score ? "pages.matches.voidFixture" : "pages.matches.byeFixture")}</Badge>
        {score && <p>{t("pages.matches.resultPrefix")} {formatHomeAwayScore(score)}</p>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {score && <Link to={`/match-stats/${match.id}`}>
            <Button variant="ghost">{t("pages.matches.historicalStats")}</Button>
          </Link>}
          {canManage && <Button variant="ghost" onClick={() => toggleWithdrawal(match)}>
            {t("pages.matches.restoreOpponent")}
          </Button>}
        </div>
      </AppCard>
    );
  }
  const calledUpCount = getMatchPlayerIds(match).length;
  const convocationCount = match.convocazione?.playerIds?.length || 0;
  const matchTeams = getMatchTeams(match, clubName, clubLogo);
  const competitionLine = [match.competition, match.matchday].filter(Boolean).join(" · ");

  return (
    <AppCard>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr",
          gap: 16,
          alignItems: "start",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "48px minmax(0,1fr) 48px" : "56px minmax(0,1fr) 56px",
              gap: 12,
              alignItems: "center",
              minWidth: 0,
            }}
          >
            <MatchLogo
              logo={matchTeams.home.logo}
              logoSize={clubLogoSize}
              name={matchTeams.home.name}
              fallback={matchTeams.home.fallback}
              color={matchTeams.home.isClub ? "#38bdf8" : "#a78bfa"}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                <h3 style={{ margin: 0, fontSize: isMobile ? 18 : 21, lineHeight: 1.15, color: "#f8fafc" }}>
                  {matchTeams.titleParts.home} <span style={{ color: "#64748b" }}>vs</span> {matchTeams.titleParts.away}
                </h3>
                <Badge tone={getMatchStatusTone(status)}>{getMatchStatusLabel(status, t)}</Badge>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", color: "#94a3b8", fontSize: 13 }}>
                <span>{formatDate(match.date)}</span>
                {match.time && <span>{match.time}</span>}
                {competitionLine && <span>{competitionLine}</span>}
              </div>
            </div>

            <MatchLogo
              logo={matchTeams.away.logo}
              logoSize={matchTeams.away.isClub ? clubLogoSize : undefined}
              name={matchTeams.away.name}
              fallback={matchTeams.away.fallback}
              color={matchTeams.away.isClub ? "#38bdf8" : "#a78bfa"}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(3,minmax(0,1fr))",
              gap: 10,
              marginTop: 18,
            }}
          >
            <MatchDetail label={t("pages.matches.field")} value={formatMatchVenue(match, t)} wide={!isMobile} />
            <MatchDetail label={t("pages.matches.formation")} value={match.formation || "-"} />
            <MatchDetail label={t("pages.matches.calledUp")} value={`${calledUpCount}/${players.length}`} />
            {match.notes && <MatchDetail label={t("pages.matches.matchNotes")} value={match.notes} wide />}
          </div>

          {(match.convocazione?.published || (match.convocazione && !match.convocazione.published && convocationCount > 0)) && (
            <div style={{ marginTop: 12 }}>
              <Badge tone={match.convocazione?.published ? "green" : "orange"}>
                {match.convocazione?.published
                  ? `✓ ${t("pages.matches.convocationPublished")} · ${convocationCount} ${t("common.players")}`
                  : `${t("pages.matches.convocationDraft")} · ${convocationCount} ${t("pages.matches.selected")}`}
              </Badge>
            </div>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(auto-fit,minmax(170px,1fr))",
            gap: 8,
            alignItems: "stretch",
          }}
        >
          <div
            style={{
              borderRadius: 12,
              padding: "10px 12px",
              background: "rgba(15,23,42,0.72)",
              border: "1px solid rgba(148,163,184,0.18)",
              textAlign: "center",
            }}
          >
            {resultEditId === match.id ? (
              <div style={matchStyles.scoreEditWrap}>
                <span style={matchStyles.scoreEditLabel}>{t("pages.matches.scoreHomeShort")}</span>
                <input
                  type="number"
                  min="0"
                  aria-label={t("pages.matches.scoreHome")} inputMode="numeric" step="1" value={resultDraft.home}
                  onChange={(e) => setResultDraft((draft) => ({ ...draft, home: e.target.value }))}
                  style={matchStyles.scoreInput}
                />
                <span style={matchStyles.scoreEditLabel}>{t("pages.matches.scoreAwayShort")}</span>
                <input
                  type="number"
                  min="0"
                  aria-label={t("pages.matches.scoreAway")} inputMode="numeric" step="1" value={resultDraft.away}
                  onChange={(e) => setResultDraft((draft) => ({ ...draft, away: e.target.value }))}
                  style={matchStyles.scoreInput}
                />
                <button onClick={() => saveResult(match.id)} style={matchStyles.iconSave} aria-label="Salva risultato">✓</button>
                <button onClick={closeResultEdit} style={matchStyles.iconClose} aria-label="Chiudi">×</button>
              </div>
            ) : (
                <button
                  onClick={canManage ? () => openResultEdit(match) : undefined}
                  style={{
                    width: "100%",
                    height: "100%",
                    background: "transparent",
                    border: "none",
                    color: score ? "#f8fafc" : "#94a3b8",
                    cursor: canManage ? "pointer" : "default",
                    fontSize: score ? 18 : 15,
                    fontWeight: 900,
                    lineHeight: 1.1,
                    padding: 0,
                }}
                title={canManage ? t("pages.matches.editResult") : undefined}
              >
                {score ? formatHomeAwayScore(score) : (canManage ? `+ ${t("pages.matches.addResult")}` : "-")}
              </button>
            )}
          </div>

          <Link to={`/match-convocation/${match.id}`} style={{ textDecoration: "none", minWidth: 0 }}>
            <Button variant={match.convocazione?.published ? "ghost" : "primary"} style={{ width: "100%" }}>
              {match.convocazione?.published ? `✓ ${t("pages.matches.convocation")}` : t("pages.matches.callUp")}
            </Button>
          </Link>
          <Link to={`/match-day/${match.id}`} style={{ textDecoration: "none", minWidth: 0 }}>
            <Button variant="ghost" style={{ width: "100%" }}>{t("pages.matches.openMatch")}</Button>
          </Link>
          <Link to={`/match-stats/${match.id}`} style={{ textDecoration: "none", minWidth: 0 }}>
            <Button variant="ghost" style={{ width: "100%" }}>{t("pages.matches.statistics")}</Button>
          </Link>
          {canManage && (
            <>
              <Button variant="ghost" onClick={() => editMatch(match)} style={{ minWidth: 0 }}>
                {t("common.edit")}
              </Button>
              {withdrawalKey(match) && <Button variant="ghost" onClick={() => toggleWithdrawal(match)}>
                  {t("pages.matches.withdrawOpponent")}
                </Button>}
              <Button variant="danger" onClick={() => deleteMatch(match.id)} style={{ minWidth: 0 }}>
                {t("common.delete")}
              </Button>
            </>
          )}
        </div>
      </div>

    </AppCard>
  );
}

function MatchLogo({ logo, logoSize = 100, name, fallback, color }) {
  return (
    <div
      style={{
        width: 48,
        height: 48,
        borderRadius: 10,
        overflow: "hidden",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        background: `linear-gradient(135deg,${color},rgba(255,255,255,0.08))`,
        border: "1px solid rgba(255,255,255,0.14)",
        color: "#f8fafc",
        fontSize: 16,
        fontWeight: 900,
      }}
      title={name}
    >
      {logo ? (
        <img
          src={logo}
          alt={name}
          style={{
            width: `${Number(logoSize || 100)}%`,
            height: `${Number(logoSize || 100)}%`,
            objectFit: "contain",
            maxWidth: "160%",
            maxHeight: "160%",
          }}
        />
      ) : fallback}
    </div>
  );
}

function MatchDetail({ label, value, wide = false }) {
  return (
    <div style={{ minWidth: 0, gridColumn: wide ? "span 2" : undefined }}>
      <span style={matchStyles.detailLabel}>{label}</span>
      <strong style={matchStyles.detailValue} title={String(value || "")}>{value}</strong>
    </div>
  );
}

function LogoUploader({ label, value, onChange }) {
  return (
    <div>
      <div
        style={{
          color: "#94a3b8",
          fontSize: 12,
          fontWeight: 800,
          marginBottom: 8,
          textTransform: "uppercase",
        }}
      >
        {label}
      </div>

      <input
        type="file"
        accept="image/*"
        onChange={(e) => onChange(e.target.files[0])}
        style={styles.input}
      />

      {value && (
        <img
          src={value}
          alt={label}
          style={{
            width: 58,
            height: 58,
            objectFit: "cover",
            borderRadius: 14,
            marginTop: 10,
            border: "1px solid rgba(255,255,255,0.12)",
          }}
        />
      )}
    </div>
  );
}

function loadMatchDraft(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? { ...fallback, ...JSON.parse(stored) } : fallback;
  } catch {
    return fallback;
  }
}

function clearMatchDraft(id = "new", prefix = MATCH_DRAFT_KEY) {
  try {
    localStorage.removeItem(`${prefix}:${id}`);
  } catch {
    /* localStorage can be unavailable in restricted browsers */
  }
}

function matchToForm(match) {
  const parsed = parseMatchResult(match.result, match);
  return {
    opponent: match.opponent || "",
    date: match.date || localDateString(),
    time: match.time || "",
    location: match.location || "Casa",
    result: match.result || "",
    goalsFor:     parsed ? String(parsed.homeGoals)     : "",
    goalsAgainst: parsed ? String(parsed.awayGoals) : "",
    formation: match.formation || "4-2-3-1",
    notes: match.notes || "",
    matchKind: match.matchKind || "Campionato",
    competition: match.competition || "",
    matchday: match.matchday || "",
    venueName: match.venueName || "",
    venueAddress: match.venueAddress || "",
    attendance: match.attendance || {},
    homeLogo: match.homeLogo || "",
    awayLogo: match.awayLogo || "",
    lineup: match.lineup || emptyLineup(),
    matchPlan: match.matchPlan || "",
    staffNotes: match.staffNotes || "",
  };
}

function formatHomeAwayScore(score) {
  return `${score.homeGoals}-${score.awayGoals}`;
}

function emptyMatch(homeLogo = "", defaultDate = localDateString()) {
  return {
    opponent: "",
    date: defaultDate,
    time: "",
    location: "Casa",
    result: "",
    goalsFor: "",
    goalsAgainst: "",
    formation: "4-2-3-1",
    notes: "",
    matchKind: "Campionato",
    competition: "",
    matchday: "",
    venueName: "",
    venueAddress: "",
    attendance: {},
    lineup: emptyLineup(),
    matchPlan: "",
    staffNotes: "",
    homeLogo,
    awayLogo: "",
  };
}

function emptyLineup() {
  return {
    calledUpIds: [],
    starterIds: [],
    benchIds: [],
  };
}

function parseCsv(text) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((header) => normalizeHeader(header));
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    return headers.reduce((row, header, index) => {
      row[header] = values[index] || "";
      return row;
    }, {});
  });
}

function splitCsvLine(line) {
  const result = [];
  let current = "";
  let quoted = false;

  for (const char of line) {
    if (char === "\"") {
      quoted = !quoted;
    } else if ((char === "," || char === ";") && !quoted) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result.map((value) => value.replace(/^"|"$/g, ""));
}

function normalizeHeader(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[àá]/g, "a")
    .replace(/[èé]/g, "e")
    .replace(/[ìí]/g, "i")
    .replace(/[òó]/g, "o")
    .replace(/[ùú]/g, "u");
}

function pick(row, keys) {
  return keys.map((key) => row[key]).find((value) => String(value || "").trim()) || "";
}

function calendarRowToMatch(row, clubLogo, clubName) {
  const opponent = pick(row, ["avversario", "opponent", "squadra", "team", "contro"]);
  const date = normalizeDate(pick(row, ["data", "date", "giorno"]));
  if (!opponent || !date) return null;

  const locationRaw = pick(row, ["campo", "location", "casa_trasferta", "sede"]);
  const location = /trasf|away|fuori/i.test(locationRaw)
    ? "Trasferta"
    : /neut/i.test(locationRaw)
      ? "Neutro"
      : "Casa";
  const competition = pick(row, ["competizione", "competition", "campionato", "torneo"]);
  const time = normalizeTime(pick(row, ["ora", "orario", "time", "kickoff", "inizio"]));
  const venueName = pick(row, ["nome_campo", "campo_nome", "impianto", "stadio", "venue", "field"]);
  const venueAddress = pick(row, ["indirizzo", "indirizzo_campo", "address", "via"]);

  return {
    ...emptyMatch(clubLogo),
    id: createId("match"),
    type: "Partita",
    opponent,
    date,
    time,
    location,
    competition,
    matchday: pick(row, ["giornata", "turno", "round", "matchday"]),
    venueName,
    venueAddress,
    result: pick(row, ["risultato", "result"]),
    formation: pick(row, ["modulo", "formation"]) || "4-2-3-1",
    notes: pick(row, ["note", "notes"]),
    title: `${clubName} - ${opponent}`,
  };
}

function normalizeDate(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!match) return "";

  const day = match[1].padStart(2, "0");
  const month = match[2].padStart(2, "0");
  const year = match[3].length === 2 ? `20${match[3]}` : match[3];
  return `${year}-${month}-${day}`;
}

function normalizeTime(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const match = raw.match(/^(\d{1,2})(?::|\.)(\d{2})$/);
  if (!match) return "";
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function getMatchIdentity(match) {
  return [
    String(match.date || "").trim(),
    String(match.time || "").trim(),
    String(match.opponent || "").trim().toLowerCase(),
    String(match.location || "").trim().toLowerCase(),
  ].join("|");
}

function sortMatchesByDate(a, b) {
  const aKey = `${a.date || ""}T${a.time || "00:00"}`;
  const bKey = `${b.date || ""}T${b.time || "00:00"}`;
  return new Date(aKey) - new Date(bKey);
}

function compareMatchesByEncounterOrder(a, b, todayKey) {
  const aDate = String(a.date || "");
  const bDate = String(b.date || "");
  const aUpcoming = aDate >= todayKey;
  const bUpcoming = bDate >= todayKey;

  if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;

  const direction = aUpcoming ? 1 : -1;
  return direction * compareMatchDateTime(a, b);
}

function getFocusMatch(matches, todayKey) {
  const dated = matches.filter((match) => match.date);
  const past = dated
    .filter((match) => String(match.date) <= todayKey)
    .sort((a, b) => -compareMatchDateTime(a, b));
  if (past.length > 0) return past[0];

  return dated
    .filter((match) => String(match.date) > todayKey)
    .sort(compareMatchDateTime)[0] || matches[0] || null;
}

function compareMatchDateTime(a, b) {
  const aKey = `${a.date || "9999-12-31"}T${normalizeSortTime(a.time)}`;
  const bKey = `${b.date || "9999-12-31"}T${normalizeSortTime(b.time)}`;
  return aKey.localeCompare(bKey);
}

function normalizeSortTime(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "00:00";
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function getMatchStatus(parsed) {
  if (!parsed) return "In programma";

  if (parsed.goalsFor > parsed.goalsAgainst) return "Vinta";
  if (parsed.goalsFor < parsed.goalsAgainst) return "Persa";
  return "Pareggio";
}

function formatMatchVenue(match, t) {
  return [
    t ? translateLocation(match.location, t) : match.location,
    match.venueName,
    match.venueAddress,
  ].filter(Boolean).join(" · ") || "-";
}

function getMatchTitle(match, clubName) {
  const teams = getMatchTeams(match, clubName);
  return {
    home: teams.home.name,
    away: teams.away.name,
    plain: `${teams.home.name} vs ${teams.away.name}`,
  };
}

function getMatchTeams(match, clubName, clubLogo = "") {
  const opponentName = match.opponent || "Avversario";
  const isAway = match.location === "Trasferta";
  const club = {
    name: clubName,
    logo: match.homeLogo || clubLogo,
    fallback: clubName.slice(0, 2).toUpperCase(),
    isClub: true,
  };
  const opponent = {
    name: opponentName,
    logo: isAway ? match.homeLogo || match.awayLogo || "" : match.awayLogo || "",
    fallback: opponentName.slice(0, 2).toUpperCase(),
    isClub: false,
  };
  const home = isAway ? opponent : club;
  const away = isAway ? club : opponent;

  return {
    home,
    away,
    titleParts: {
      home: home.name,
      away: away.name,
    },
  };
}

const matchStyles = {
  inputError: { border: "1px solid #f87171", boxShadow: "0 0 0 2px rgba(248,113,113,0.15)" },
  errorMsg:   { display: "block", marginTop: 4, fontSize: 11, fontWeight: 700, color: "#f87171" },
  focusCard: {
    background: "linear-gradient(135deg, rgba(37,99,235,0.14), rgba(15,23,42,0.78))",
    border: "1px solid rgba(96,165,250,0.24)",
  },
  focusLayout: {
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: 16,
    alignItems: "center",
  },
  focusTitle: {
    margin: "10px 0 6px",
    color: "#f8fafc",
    fontSize: 24,
    lineHeight: 1.16,
  },
  focusMeta: {
    margin: 0,
    color: "#94a3b8",
    fontSize: 14,
    lineHeight: 1.45,
  },
  focusBadges: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  focusActions: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
    gap: 8,
    alignItems: "center",
  },
  focusScoreBox: {
    minHeight: 42,
  },
  scoreInput: {
    width: 46,
    textAlign: "center",
    fontSize: 24,
    fontWeight: 900,
    background: "rgba(255,255,255,0.08)",
    border: "1px solid rgba(255,255,255,0.2)",
    borderRadius: 8,
    color: "#f1f5f9",
    padding: "5px 2px",
  },
  scoreEditWrap: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    justifyContent: "center",
    flexWrap: "wrap",
  },
  scoreEditLabel: {
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: 900,
    textTransform: "uppercase",
  },
  iconSave: {
    minWidth: 44, minHeight: 44,
    background: "#22c55e",
    border: "none",
    borderRadius: 8,
    color: "white",
    fontSize: 16,
    padding: "6px 9px",
    cursor: "pointer",
  },
  iconClose: {
    minWidth: 44, minHeight: 44,
    background: "rgba(255,255,255,0.08)",
    border: "none",
    borderRadius: 8,
    color: "#94a3b8",
    fontSize: 16,
    padding: "6px 9px",
    cursor: "pointer",
  },
  listToolbar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
    padding: "2px 2px 4px",
  },
  listTitle: {
    margin: 0,
    color: "#f8fafc",
    fontSize: 18,
    lineHeight: 1.2,
  },
  listSubtitle: {
    margin: "4px 0 0",
    color: "#94a3b8",
    fontSize: 13,
  },
  completionLink: {
    display: "inline-flex", alignItems: "center", minHeight: 44, padding: "8px 12px",
    border: "1px solid rgba(148,163,184,0.28)", borderRadius: 8, color: "#bfdbfe", fontWeight: 700,
  },
  segmented: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  segmentButton: {
    border: "1px solid rgba(148,163,184,0.22)",
    background: "rgba(15,23,42,0.7)",
    color: "#cbd5e1",
    borderRadius: 8,
    padding: "9px 12px",
    fontSize: 13,
    fontWeight: 900,
    cursor: "pointer",
  },
  segmentButtonActive: {
    borderColor: "rgba(56,189,248,0.55)",
    background: "rgba(14,165,233,0.18)",
    color: "#f8fafc",
  },
  segmentCount: {
    color: "#7dd3fc",
    marginLeft: 4,
  },
  detailLabel: {
    display: "block",
    color: "#94a3b8",
    fontSize: 10,
    fontWeight: 900,
    textTransform: "uppercase",
    letterSpacing: 0,
    marginBottom: 4,
  },
  detailValue: {
    display: "block",
    minHeight: 18,
    color: "#e2e8f0",
    fontSize: 14,
    lineHeight: 1.28,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },

};

const previewStyles = {
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))",
    gap: 10,
  },
  stat: {
    borderRadius: 12,
    padding: 12,
    background: "rgba(255,255,255,0.055)",
    border: "1px solid rgba(255,255,255,0.08)",
    minWidth: 0,
  },
  statLabel: {
    display: "block",
    color: "#94a3b8",
    fontSize: 11,
    fontWeight: 900,
    textTransform: "uppercase",
    letterSpacing: 0,
    marginBottom: 6,
  },
  statValue: {
    display: "block",
    fontSize: 18,
    lineHeight: 1.2,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  title: {
    margin: "0 0 10px",
    fontSize: 16,
    lineHeight: 1.2,
  },
  muted: {
    color: "#94a3b8",
    margin: 0,
  },
  tableWrap: {
    overflowX: "auto",
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.08)",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    minWidth: 720,
  },
  th: {
    padding: "10px 12px",
    textAlign: "left",
    color: "#94a3b8",
    fontSize: 11,
    fontWeight: 900,
    textTransform: "uppercase",
    background: "rgba(255,255,255,0.055)",
    borderBottom: "1px solid rgba(255,255,255,0.08)",
  },
  td: {
    padding: "10px 12px",
    color: "#e2e8f0",
    fontSize: 13,
    borderBottom: "1px solid rgba(255,255,255,0.06)",
    verticalAlign: "top",
  },
  duplicateGrid: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  duplicatePill: {
    borderRadius: 999,
    padding: "7px 10px",
    background: "rgba(251,191,36,0.1)",
    border: "1px solid rgba(251,191,36,0.22)",
    color: "#fde68a",
    fontSize: 12,
    fontWeight: 800,
  },
  actions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 10,
    flexWrap: "wrap",
  },
};

export default Matches;
