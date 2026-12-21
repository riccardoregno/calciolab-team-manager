import { COACH_PREMIUM_MONTHLY_CENTS } from "../../supabase/functions/_shared/coachSubscription.js";

import { isWithdrawnFixture } from "./matchWithdrawal.js";

/** Restituisce la data odierna come stringa YYYY-MM-DD nel fuso orario locale.
 *  toISOString() usa UTC: in Italia (UTC+2) dopo le 22:00 restituisce domani. */
export function localDateString(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ── Ruoli canonici del giocatore ──────────────────────────────────────────────
export const PLAYER_ROLES = [
  { value: "Portiere",              group: "Portieri" },
  { value: "Difensore",             group: "Difensori" },
  { value: "Difensore Centrale",    group: "Difensori" },
  { value: "Terzino Destro",        group: "Difensori" },
  { value: "Terzino Sinistro",      group: "Difensori" },
  { value: "Terzino",               group: "Difensori" },
  { value: "Mediano",               group: "Centrocampisti" },
  { value: "Centrocampista",        group: "Centrocampisti" },
  { value: "Mezzala",               group: "Centrocampisti" },
  { value: "Regista",               group: "Centrocampisti" },
  { value: "Esterno Destro",        group: "Centrocampisti" },
  { value: "Esterno Sinistro",      group: "Centrocampisti" },
  { value: "Esterno",               group: "Centrocampisti" },
  { value: "Trequartista",          group: "Centrocampisti" },
  { value: "Attaccante",           group: "Attaccanti" },
  { value: "Ala Destra",            group: "Attaccanti" },
  { value: "Ala Sinistra",          group: "Attaccanti" },
  { value: "Ala",                   group: "Attaccanti" },
  { value: "Seconda Punta",         group: "Attaccanti" },
  { value: "Centravanti",           group: "Attaccanti" },
];

export const ROLE_GROUPS = ["Portieri", "Difensori", "Centrocampisti", "Attaccanti"];

export function normalizeRoleToGroup(role = "") {
  if (!role) return "Altro";
  const found = PLAYER_ROLES.find((r) => r.value.toLowerCase() === role.toLowerCase());
  if (found) return found.group;
  const r = role.toLowerCase();
  if (r.includes("port")) return "Portieri";
  if (r.includes("dif") || r.includes("terzin") || r.includes("liber") || r.includes("stopper") || r.includes("later")) return "Difensori";
  if (r.includes("med") || r.includes("cen") || r.includes("mez") || r.includes("inter") || r.includes("trequart") || r.includes("pivot")) return "Centrocampisti";
  if (r.includes("att") || r.includes("punta") || r.includes("ala") || r.includes("second")) return "Attaccanti";
  return "Altro";
}
// ──────────────────────────────────────────────────────────────────────────────

function getAppLocale() {
  try {
    const lang = typeof window !== "undefined"
      ? window.localStorage.getItem("calciolab_language")
      : null;
    const map = { it: "it-IT", en: "en-GB" };
    return map[lang] || "it-IT";
  } catch {
    return "it-IT";
  }
}

export function formatDate(d, locale){
  if(!d) return "-";

  return new Intl.DateTimeFormat(locale || getAppLocale(),{
    weekday:"long",
    day:"2-digit",
    month:"long",
    year:"numeric"
  }).format(new Date(d));
}

export function formatShortDate(d, locale){
  if(!d) return "-";

  return new Intl.DateTimeFormat(locale || getAppLocale(),{
    day:"2-digit",
    month:"2-digit",
    year:"numeric"
  }).format(new Date(d));
}

export function defaultPlayerEventData(){
  return {
    status:"Presente",
    minutes:"",
    goals:"0",
    assists:"0",
    rating:"",
    rpe:"",
    yellowCards:"0",
    redCards:"0"
  };
}

export function normalizeSession(s){
  if(!s) return s;

  return {
    ...s,
    // FIX #12: ID sempre stringa
    id: s.id ? String(s.id) : s.id,
    type:s.type || "Allenamento",
    date:s.date || "",
    title:s.title || "Seduta",
    exercises:s.exercises || [],
    attendance:s.attendance || {},
    completed:Boolean(s.completed),
    completedAt:s.completedAt || ""
  };
}

export function getSessionLoad(session){
  const duration = Number(session.duration || 0);
  const rpeValues = Object.values(session.attendance || {})
    .map((entry) => Number(entry.rpe || 0))
    .filter(Boolean);
  const avgRpe = rpeValues.length
    ? Math.round(rpeValues.reduce((sum, value) => sum + value, 0) / rpeValues.length)
    : Number(session.rpe || 0);

  return duration * avgRpe;
}

export function createId(prefix = "id"){
  if(typeof crypto !== "undefined" && crypto.randomUUID){
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createUuid(){
  if(typeof crypto !== "undefined" && crypto.randomUUID){
    return crypto.randomUUID();
  }

  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => {
    const random = typeof crypto !== "undefined" && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint8Array(1))[0]
      : Math.floor(Math.random() * 256);
    return (Number(c) ^ (random & (15 >> (Number(c) / 4)))).toString(16);
  });
}

// Ordinamento standard dei giocatori per cognome + nome, usato in tutte le
// tabelle dell'app. Se firstName/lastName non sono disponibili separatamente
// (es. solo un campo "name" unico), si usa l'ultima parola come cognome —
// approssimazione accettabile per i casi legacy.
export function getPlayerSortKey(player) {
  const firstName = player?.firstName || player?.first_name || "";
  const lastName = player?.lastName || player?.last_name || "";
  if (firstName || lastName) {
    return `${lastName} ${firstName}`.trim().toLowerCase();
  }
  const fullName = String(player?.name || "").trim();
  if (!fullName) return "";
  const parts = fullName.split(/\s+/);
  const last = parts.length > 1 ? parts.pop() : "";
  return `${last} ${parts.join(" ")}`.trim().toLowerCase();
}

export function comparePlayersByName(a, b) {
  return getPlayerSortKey(a).localeCompare(getPlayerSortKey(b));
}

export function normalizePlayer(player){
  // Fast-path: skip normalization if player already has all required fields
  if (
    player?._normalized === true &&
    typeof player.id === "string" &&
    Array.isArray(player.injuries) &&
    Array.isArray(player.absences)
  ) return player;

  // Rimuove il prefisso "?" da firstName/lastName (artefatto dell'import CSV)
  const cleanFirst = (player.firstName || player.first_name || "").trim().replace(/^\?+\s*/, "");
  const cleanLast  = (player.lastName  || player.last_name  || "").trim().replace(/^\?+\s*/, "");

  // Se firstName/lastName sono vuoti (o erano solo "?"), derivali dal name
  const derivedFirstName = cleanFirst || (() => {
    if (!player.name) return "";
    const parts = player.name.trim().replace(/^\?+\s*/, "").split(/\s+/).filter(Boolean);
    return parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] || "";
  })();
  const derivedLastName = cleanLast || (() => {
    if (!player.name) return "";
    const parts = player.name.trim().replace(/^\?+\s*/, "").split(/\s+/).filter(Boolean);
    return parts.length > 1 ? parts[parts.length - 1] : "";
  })();
  const derivedName = player.name
    ? player.name.trim().replace(/^\?+\s*/, "")
    : [derivedFirstName, derivedLastName].filter(Boolean).join(" ");

  return {
    ...player,
    // FIX #12: ID sempre stringa — elimina type mismatch tra numeric initialData e UUID creati dall'utente
    id: String(player.id),
    firstName: derivedFirstName,
    lastName: derivedLastName,
    name: derivedName,
    shirtNumber: player.shirtNumber || player.number || "",
    status: player.status || "Disponibile",
    returnPhase: player.returnPhase || "",
    weeklyGoal: player.weeklyGoal || "",
    strengths: player.strengths || "",
    improvements: player.improvements || "",
    individualGoals: player.individualGoals || "",
    thirtyDayGoal: player.thirtyDayGoal || "",
    developmentFocus: player.developmentFocus || "",
    trainingActions: player.trainingActions || "",
    videoReviewNotes: player.videoReviewNotes || "",
    successMetrics: player.successMetrics || "",
    coachFeedback: player.coachFeedback || "",
    ratings: player.ratings || {},
    gruppo: player.gruppo || "prima",
    photo: player.photo || "",
    photoSize:    Math.min(180, Math.max(60, Number(player.photoSize || 100))),
    photoOffsetX: Math.min(50, Math.max(-50, Number(player.photoOffsetX || 0))),
    photoOffsetY: Math.min(50, Math.max(-50, Number(player.photoOffsetY || 0))),
    injuries: Array.isArray(player.injuries) ? player.injuries : [],
    // Periodi di assenza programmata (ferie, permessi, studio, lavoro, ecc.)
    // — usati nella scheda giocatore (sezione "Permessi e assenze") e nella
    // pianificazione preparazione di Availability.jsx per stimare quanti
    // giocatori saranno disponibili giorno per giorno.
    absences: Array.isArray(player.absences) ? player.absences : [],
    _normalized: true,
  };
}

/**
 * Determina se un giocatore è indisponibile in una certa data, controllando
 * sia gli infortuni attivi (injuries, senza data di fine o con scadenza
 * futura) sia i periodi di assenza programmata (absences). Restituisce un
 * oggetto { type: "injury" | "absence", label } con il motivo, oppure null
 * se il giocatore risulta disponibile quel giorno.
 *
 * Usata per la pianificazione "giorno per giorno" della preparazione
 * (Availability.jsx) — una stima, non un dato definitivo: un infortunio
 * senza data di rientro nota viene considerato indisponibile a oltranza.
 */
export function hasPlayerTransferred(player, date = localDateString()) {
  const transferDate = normalizeStatsDate(player?.transferDate);
  const referenceDate = normalizeStatsDate(date);
  return Boolean(transferDate && referenceDate && transferDate <= referenceDate);
}

export function getPlayerUnavailabilityOnDate(player, dateStr) {
  if (hasPlayerTransferred(player, dateStr)) return { type: "transfer", label: "Trasferito" };
  if (!dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;

  for (const injury of player?.injuries || []) {
    const startRaw = injury?.startDate || injury?.dateStart;
    if (!startRaw) continue;
    const start = new Date(startRaw);
    if (Number.isNaN(start.getTime()) || date < start) continue;

    const endRaw = injury.endDate || injury.dateEnd || injury.expectedReturn || null;
    const end = endRaw ? new Date(endRaw) : null;
    if (end && !Number.isNaN(end.getTime()) && date > end) continue;

    return { type: "injury", label: injury.injuryType || injury.differentiatedType || "Infortunio" };
  }

  for (const absence of player?.absences || []) {
    if (!absence?.dateStart || !absence?.dateEnd) continue;
    const start = new Date(absence.dateStart);
    const end = new Date(absence.dateEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
    if (date >= start && date <= end) {
      return { type: "absence", label: absence.type || "Assenza" };
    }
  }

  return null;
}

export function normalizeExercise(exercise){
  return {
    ...exercise,
    fieldSize: exercise.fieldSize || exercise.space || "",
    premium: Boolean(exercise.premium),
    tags: Array.isArray(exercise.tags)
      ? exercise.tags
      : String(exercise.tags || "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    ageGroup: exercise.ageGroup || "Tutte",
    playersRange: exercise.playersRange || exercise.players || "",
    goal: exercise.goal || exercise.objective || "",
  };
}

export function normalizeMatch(match){
  return {
    ...match,
    // FIX #12: ID sempre stringa
    id: match.id ? String(match.id) : match.id,
    type: "Partita",
    title: match.title || `CalcioLab - ${match.opponent || "Avversario"}`,
    homeLogo: match.homeLogo || "",
    awayLogo: match.awayLogo || "",
    attendance: match.attendance || {},
    lineup: {
      calledUpIds: match.lineup?.calledUpIds || [],
      starterIds: match.lineup?.starterIds || [],
      benchIds: match.lineup?.benchIds || [],
      captainId: match.lineup?.captainId || "",
      viceCaptainId: match.lineup?.viceCaptainId || "",
      roles: match.lineup?.roles || {},
      shirtNumbers: match.lineup?.shirtNumbers || {},
      ready: Boolean(match.lineup?.ready),
      subsMade: Number(match.lineup?.subsMade || 0),
      formationPlans: match.lineup?.formationPlans || {},
    },
    matchPlan: match.matchPlan || "",
    opponentNotes: match.opponentNotes || "",
    opponentScouting: {
      formation: match.opponentScouting?.formation || "",
      lineup: (match.opponentScouting?.lineup || []).map((player) => ({
        ...player,
        birthYear: player.birthYear || "",
      })),
      keyPlayers: match.opponentScouting?.keyPlayers || "",
      strengths: match.opponentScouting?.strengths || "",
      weaknesses: match.opponentScouting?.weaknesses || "",
      setPiecesFor: match.opponentScouting?.setPiecesFor || "",
      setPiecesAgainst: match.opponentScouting?.setPiecesAgainst || "",
      returnLegNotes: match.opponentScouting?.returnLegNotes || "",
      attachment: normalizeAttachment(match.opponentScouting?.attachment),
    },
    videoAnalysis: (match.videoAnalysis || []).map((clip) => ({
      id: clip.id || createId("clip"),
      minute: clip.minute || "",
      category: clip.category || "Tattica",
      phase: clip.phase || "Possesso",
      playerId: clip.playerId ? String(clip.playerId) : "",
      audience: clip.audience || "Staff",
      url: clip.url || "",
      tags: clip.tags || "",
      note: clip.note || "",
    })),
    staffNotes: match.staffNotes || "",
  };
}

export function compareMatchDateTime(a, b) {
  const aKey = `${a.date || "9999-12-31"}T${normalizeSortTime(a.time)}`;
  const bKey = `${b.date || "9999-12-31"}T${normalizeSortTime(b.time)}`;
  return aKey.localeCompare(bKey);
}

function normalizeSortTime(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "00:00";
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function normalizeAttachment(attachment) {
  if (!attachment) return null;
  return {
    name: attachment.name || "",
    type: attachment.type || "",
    size: attachment.size || 0,
    bucket: attachment.bucket || "",
    path: attachment.path || "",
    url: attachment.url || "",
    uploadedAt: attachment.uploadedAt || "",
    // Compatibilità temporanea con allegati salvati prima del passaggio a Storage.
    dataUrl: attachment.url || attachment.path ? "" : attachment.dataUrl || "",
  };
}

export function normalizePhysicalTest(test){
  return {
    ...test,
    // FIX #12: ID e playerId sempre stringa
    id:       test.id       ? String(test.id)       : test.id,
    playerId: test.playerId ? String(test.playerId) : "",
    date:     test.date || new Date().toISOString().slice(0, 10),
    gaconLevel: test.gaconLevel || "",
  };
}

export function normalizeInjuryRecord(r = {}) {
  return {
    // FIX: spread iniziale — senza, qualsiasi campo non elencato qui sotto
    // (es. aggiunto in futuro o da un'altra fonte) veniva silenziosamente
    // perso a ogni normalizzazione, stesso bug già riscontrato e corretto
    // per `inviteToken` in normalizeAppSettings.
    ...r,
    id:               r.id               || "",
    playerId:         r.playerId         ? String(r.playerId) : "",
    dateStart:        r.dateStart        || new Date().toISOString().slice(0, 10),
    dateEndExpected:  r.dateEndExpected  || "",
    dateEndActual:    r.dateEndActual    || "",
    bodyArea:         r.bodyArea         || "Coscia",
    injuryType:       r.injuryType       || "Muscolare",
    severity:         ["lieve", "media", "grave"].includes(r.severity)    ? r.severity  : "media",
    status:           ["attivo", "recupero", "rientrato"].includes(r.status) ? r.status : "attivo",
    recurrence:       Boolean(r.recurrence),
    daysLost:         Number(r.daysLost  || 0),
    notes:            r.notes            || "",
    preventionPlan: {
      focus:             r.preventionPlan?.focus             || "",
      exercises:         r.preventionPlan?.exercises         || "",
      weeklyRoutine:     r.preventionPlan?.weeklyRoutine     || "",
      loadLimits:        r.preventionPlan?.loadLimits        || "",
      returnToPlayNotes: r.preventionPlan?.returnToPlayNotes || "",
    },
  };
}

export function normalizeGpsSession(s = {}) {
  return {
    // FIX: vedi commento in normalizeInjuryRecord — spread iniziale per non
    // perdere campi non esplicitamente elencati a ogni normalizzazione.
    ...s,
    id:     s.id     || "",
    date:   s.date   || new Date().toISOString().slice(0, 10),
    title:  s.title  || "",
    type:   s.type   || "training",   // "training" | "match" | "test"
    source: s.source || "manual_csv",
    notes:  s.notes  || "",
    rows: (s.rows || []).map((r) => ({
      ...r,
      id:               r.id               || "",
      playerId:         r.playerId         || "",
      playerName:       r.playerName       || "",
      duration:         Number(r.duration         || 0),
      totalDistance:    Number(r.totalDistance     || 0),
      highSpeedDistance:Number(r.highSpeedDistance || 0),
      sprintDistance:   Number(r.sprintDistance    || 0),
      maxSpeed:         Number(r.maxSpeed          || 0),
      accelerations:    Number(r.accelerations     || 0),
      decelerations:    Number(r.decelerations     || 0),
      playerLoad:       Number(r.playerLoad        || 0),
      rpe:              Number(r.rpe               || 0),
      notes:            r.notes           || "",
    })),
  };
}

export function normalizeStaffTask(task = {}) {
  return {
    // FIX: vedi commento in normalizeInjuryRecord — spread iniziale per non
    // perdere campi non esplicitamente elencati a ogni normalizzazione.
    ...task,
    id: task.id || createId("task"),
    title: task.title || "",
    description: task.description || "",
    status: ["todo", "doing", "done"].includes(task.status) ? task.status : "todo",
    priority: ["high", "medium", "low"].includes(task.priority) ? task.priority : "medium",
    ownerRole: task.ownerRole || "headCoach",
    dueDate: task.dueDate || "",
    playerId: task.playerId ? String(task.playerId) : "",
    sourceType: task.sourceType || "manual",
    sourceId: task.sourceId ? String(task.sourceId) : "",
    createdAt: task.createdAt || new Date().toISOString(),
    completedAt: task.completedAt || "",
  };
}

function expandSetPlayAssignments(rows = [], length, fallback = {}) {
  return Array.from({ length }, (_, index) => ({
    id: index + 1,
    ...fallback,
    ...(rows[index] || {}),
  }));
}

function normalizeSetPlayPresets(presets = []) {
  if (!Array.isArray(presets)) return [];

  return presets
    .filter((preset) => preset && preset.id && preset.sectionKey)
    .map((preset) => ({
      id: String(preset.id),
      sectionKey: preset.sectionKey,
      name: preset.name || "Preset",
      payload: preset.payload || {},
      updatedAt: preset.updatedAt || "",
    }));
}

export function normalizeSetPlays(sp = {}) {
  const empty = {
    corners: {
      offSchemeName: "", offCallCode: "", offVariant: "", offTrigger: "", offQuickNote: "",
      offTakerLeft: "", offTakerRight: "", offSecondTakerLeft: "", offSecondTakerRight: "",
      offAssignments: Array.from({length:8}, (_,i) => ({id:i+1,playerId:"",zone:"",role:""})),
      offNotes: "",
      defSchemeName: "", defCallCode: "", defVariant: "", defTrigger: "", defQuickNote: "",
      defSystem: "zona", defPoleSx: "", defPoleDx: "",
      defAssignments: Array.from({length:10}, (_,i) => ({id:i+1,playerId:"",task:"",opponent:"",zone:""})),
      defNotes: "",
    },
    freekicks: {
      offSchemeName: "", offCallCode: "", offVariant: "", offTrigger: "", offQuickNote: "",
      offTaker1:"", offTaker2:"", offSchema:"diretto",
      offAssignments: Array.from({length:6}, (_,i) => ({id:i+1,playerId:"",zone:""})),
      offNotes: "",
      defSchemeName: "", defCallCode: "", defVariant: "", defTrigger: "", defQuickNote: "",
      defWall:["","","","","",""],
      defAssignments: Array.from({length:6}, (_,i) => ({id:i+1,playerId:"",task:"",opponent:"",zone:""})),
      defNotes:"",
    },
    penalties: { takers:["","","","",""], notes:"" },
    presets: [],
  };

  const corners = { ...empty.corners, ...(sp.corners || {}) };
  const freekicks = { ...empty.freekicks, ...(sp.freekicks || {}) };

  return {
    corners: {
      ...corners,
      defAssignments: expandSetPlayAssignments(
        corners.defAssignments,
        10,
        { playerId: "", task: "", opponent: "", zone: "" }
      ),
    },
    freekicks: {
      ...freekicks,
      defWall: [...(freekicks.defWall || []), "", "", "", "", "", ""].slice(0, 6),
      defAssignments: expandSetPlayAssignments(
        freekicks.defAssignments,
        6,
        { playerId: "", task: "", opponent: "", zone: "" }
      ),
    },
    penalties: { ...empty.penalties, ...(sp.penalties || {}) },
    presets: normalizeSetPlayPresets(sp.presets || empty.presets),
  };
}

export function normalizeAppState(state = {}){
  return {
    players: (state.players || []).map(normalizePlayer),
    seasonPlayers: (state.seasonPlayers || []).map(row => ({ ...row, id: String(row.id) })),
    exercises: (state.exercises || []).map(normalizeExercise),
    sessions: (state.sessions || []).map(normalizeSession),
    matches: (state.matches || []).map(normalizeMatch).sort(compareMatchDateTime),
    physicalTests: (state.physicalTests || []).map(normalizePhysicalTest),
    gpsSessions: (state.gpsSessions || []).map(normalizeGpsSession),
    staffTasks: (state.staffTasks || []).map(normalizeStaffTask),
    injuryRecords: (state.injuryRecords || []).map(normalizeInjuryRecord),
    appSettings: normalizeAppSettings(state.appSettings || {}),
    setPlays: normalizeSetPlays(state.setPlays || {}),
  };
}

export const subscriptionPlans = {
  free: {
    id: "free",
    name: "Free",
    price: "0",
    description: "Rosa, partite, presenze e statistiche della squadra.",
  },
  premium: {
    id: "premium",
    name: "Premium Coach",
    price: (COACH_PREMIUM_MONTHLY_CENTS / 100).toFixed(2).replace(".", ","),
    description: "Per approfondire le partite con report tecnici, scouting e dati fisici.",
  },
  club: {
    id: "club",
    name: "Club",
    price: "49,90",
    yearlyTotal: "449",
    description: "Per condividere il lavoro della squadra con giocatori e sponsor.",
  },
};

const planRank = {
  free: 0,
  premium: 1,
  club: 2,
};

const activeBillingStatuses = ["trialing", "active"];
const developmentPreviewPlans = ["free", "premium", "club"];
const developmentPreviewStorageKey = "calciolab_plan_preview";
const developmentPreviewRoles = ["owner", "headCoach", "assistantCoach", "athleticTrainer", "director", "player", "sponsor"];
const developmentPreviewRoleStorageKey = "calciolab_role_preview";

export function getDevelopmentPreviewPlan(settings = {}){
  if (!import.meta.env?.DEV) return "";

  const explicitPlan = settings.developmentPreviewPlan;
  if (developmentPreviewPlans.includes(explicitPlan)) {
    return explicitPlan;
  }

  if (typeof window !== "undefined") {
    const storedPlan = window.localStorage.getItem(developmentPreviewStorageKey);
    if (developmentPreviewPlans.includes(storedPlan)) {
      return storedPlan;
    }
  }

  return import.meta.env?.VITE_UNLOCK_PREMIUM === "true" ? "club" : "";
}

export function isDevelopmentPremiumUnlocked(settings = {}){
  const plan = getDevelopmentPreviewPlan(settings);
  return plan === "premium" || plan === "club";
}

export function getDevelopmentPreviewRole(settings = {}){
  if (!import.meta.env?.DEV) return "";

  const explicitRole = settings.developmentPreviewRole;
  if (developmentPreviewRoles.includes(explicitRole)) {
    return explicitRole;
  }

  if (typeof window !== "undefined") {
    const storedRole = window.localStorage.getItem(developmentPreviewRoleStorageKey);
    if (developmentPreviewRoles.includes(storedRole)) {
      return storedRole;
    }
  }

  return "";
}

export const premiumFeatures = {
  physicalTests: {
    label: "Test fisici",
    plan: "premium",
    description: "Test Gacon, Yo-Yo, sprint e riferimenti per i lavori.",
  },
  physicalWorkouts: {
    label: "Lavori fisici",
    plan: "premium",
    description: "Gruppi e metri personalizzati in base ai test.",
  },
  matchDay: {
    label: "Match Day avanzato",
    plan: "premium",
    description: "Distinta, ruoli, piano gara e scouting avversario.",
  },
  postMatch: {
    label: "Report post gara",
    plan: "premium",
    description: "Analisi tecnica, focus settimanale e alert fisici.",
  },
  opponents: {
    label: "Scouting avversari",
    plan: "premium",
    description: "Archivio avversari, ritorno e informazioni condivisibili.",
  },
  exports: {
    label: "Export PDF",
    plan: "premium",
    description: "Template professionali per staff, giocatori e societa'.",
  },
  sessionGenerator: {
    label: "Builder guidato sedute",
    plan: "premium",
    description: "Funzione legacy integrata nel flusso Sedute.",
  },
  aiSessionBuilder: {
    label: "Genera sedute con AI",
    plan: "premium",
    description: "Sedute generate da obiettivo, durata, categoria, campo e giocatori disponibili.",
  },
  playerPortal: {
    label: "Area giocatori",
    plan: "premium",
    description: "Accesso giocatori a rendimento, obiettivi e programmi.",
  },
  sponsors: {
    label: "Sponsor hub",
    plan: "club",
    description: "Spazi sponsor, offerte, report visibilita' e contatti.",
  },
  marketplace: {
    label: "Marketplace professionisti",
    plan: "club",
    description: "Preparatore, fisioterapista, nutrizionista e consulenze.",
  },
  exerciseLibrary: {
    label: "Eserciziario Premium",
    plan: "premium",
    description: "893 esercizi con diagrammi tattici SVG, descrizioni complete e varianti.",
  },
};

export const memberRoles = {
  owner: {
    label: "Owner",
    description: "Gestisce piano, impostazioni, ruoli e tutti i dati.",
    permissions: ["manageBilling", "manageMembers", "manageTeam", "manageSessions", "managePlayers", "viewReports", "manageSponsors"],
  },
  headCoach: {
    label: "Head Coach",
    description: "Gestisce sedute, rosa, gare, test e report tecnici.",
    permissions: ["manageTeam", "manageSessions", "managePlayers", "viewReports"],
  },
  assistantCoach: {
    label: "Assistant Coach",
    description: "Collabora su sedute, presenze e osservazioni tecniche.",
    permissions: ["manageSessions", "viewReports"],
  },
  athleticTrainer: {
    label: "Preparatore",
    description: "Gestisce test fisici, lavori individuali e carichi.",
    permissions: ["managePhysical", "viewReports"],
  },
  director: {
    label: "Dirigente",
    description: "Consulta report, sponsor, export e stato Club.",
    permissions: ["viewReports", "manageSponsors"],
  },
  player: {
    label: "Giocatore",
    description: "Vede solo il proprio rendimento e programma.",
    permissions: ["viewOwnProfile"],
  },
  sponsor: {
    label: "Sponsor",
    description: "Vede solo visibilita', offerte e report dedicati.",
    permissions: ["viewSponsorReports"],
  },
};

export const DEFAULT_PHYSICAL_METRICS = [
  { key: "gaconLevel", label: "Gacon",         unit: "",    higherIsBetter: true,  icon: "🏃", enabled: true,  custom: false },
  { key: "yoYo",       label: "Yo-Yo",         unit: "",    higherIsBetter: true,  icon: "🔄", enabled: true,  custom: false },
  { key: "sprint10m",  label: "Sprint 10m",    unit: "s",   higherIsBetter: false, icon: "⚡", enabled: true,  custom: false },
  { key: "sprint30m",  label: "Sprint 30m",    unit: "s",   higherIsBetter: false, icon: "⚡", enabled: true,  custom: false },
  { key: "jumpCm",     label: "Salto",         unit: "cm",  higherIsBetter: true,  icon: "↑",  enabled: true,  custom: false },
  { key: "weight",     label: "Peso",          unit: "kg",  higherIsBetter: null,  icon: "⚖️", enabled: true,  custom: false },
  { key: "bodyFat",    label: "Massa grassa",  unit: "%",   higherIsBetter: false, icon: "📊", enabled: true,  custom: false },
  { key: "agility",    label: "Agilità",       unit: "s",   higherIsBetter: false, icon: "🔀", enabled: false, custom: false },
  { key: "restingHR",  label: "FC riposo",     unit: "bpm", higherIsBetter: false, icon: "❤️", enabled: false, custom: false },
  { key: "height",     label: "Altezza",       unit: "cm",  higherIsBetter: null,  icon: "📏", enabled: true,  custom: false },
];

/** Returns "YYYY/YYYY+1" for the current football season.
 *  Season is considered to start in July (month >= 7). */
function getDefaultSeason() {
  const now = new Date();
  const year = now.getFullYear();
  const start = now.getMonth() >= 6 ? year : year - 1; // getMonth() 6 = July
  return `${start}/${start + 1}`;
}

export function normalizeAppSettings(settings = {}){
  const workspaceCategory = settings.workspaceProfile?.category === "Adulti"
    ? "Prima squadra"
    : settings.workspaceProfile?.category;

  return {
    experienceMode: settings.experienceMode === "advanced" ? "advanced" : "essential",
    subscription: {
      plan: settings.subscription?.plan || "free",
      billingCycle: settings.subscription?.billingCycle || "monthly",
      billingStatus: settings.subscription?.billingStatus || "free",
      trialPlan: settings.subscription?.trialPlan || "",
      trialStartedAt: settings.subscription?.trialStartedAt || "",
      trialEndsAt: settings.subscription?.trialEndsAt || "",
      customerId: settings.subscription?.customerId || "",
      subscriptionId: settings.subscription?.subscriptionId || "",
      priceId: settings.subscription?.priceId || "",
      currentPeriodEnd: settings.subscription?.currentPeriodEnd || "",
      cancelAtPeriodEnd: Boolean(settings.subscription?.cancelAtPeriodEnd),
    },
    coachParameters: {
      method: settings.coachParameters?.method || "standard",
      category: settings.coachParameters?.category || "adulti",
      groupA: Number(settings.coachParameters?.groupA || 19),
      groupB: Number(settings.coachParameters?.groupB || 17),
      groupC: Number(settings.coachParameters?.groupC || 15),
      workBlocks: settings.coachParameters?.workBlocks || [
        { label: "15/15", seconds: 15, percent: 0.95, reps: 10, sets: 2, recovery: "2' tra serie" },
        { label: "30/30", seconds: 30, percent: 0.9, reps: 8, sets: 2, recovery: "3' tra serie" },
        { label: "45/15", seconds: 45, percent: 0.85, reps: 6, sets: 2, recovery: "3' tra serie" },
      ],
    },
    dashboardWidgets: {
      hero: true,
      nextEvent: true,
      kpis: true,
      weekFocus: true,
      rosterStatus: true,
      weeklyLoad: true,
      coachAlerts: true,
      recentActivities: true,
      quickActions: true,
      rewardCenter: true,
      ...(settings.dashboardWidgets && typeof settings.dashboardWidgets === "object" && !Array.isArray(settings.dashboardWidgets)
        ? settings.dashboardWidgets
        : null),
    },
    dashboardSectionOrder: Array.isArray(settings.dashboardSectionOrder)
      ? settings.dashboardSectionOrder
      : null,
    notifications: {
      enabled: Boolean(settings.notifications?.enabled),
      remindersEnabled: Boolean(settings.notifications?.remindersEnabled),
      push: settings.notifications?.push !== false,
      reminderMinutes: Number(settings.notifications?.reminderMinutes || 60),
    },
    pendingInvites: Array.isArray(settings.pendingInvites) ? settings.pendingInvites : [],
    playerPortal: {
      enabled: Boolean(settings.playerPortal?.enabled),
      welcomeMessage: settings.playerPortal?.welcomeMessage || "",
      visibleMetrics: settings.playerPortal?.visibleMetrics || ["minutes", "tests", "goals", "load"],
      programs: settings.playerPortal?.programs || {},
      goals: settings.playerPortal?.goals || {},
      staffNotes: settings.playerPortal?.staffNotes || {},
      playerPrefs: settings.playerPortal?.playerPrefs || {},
    },
    seasonGoals: {
      teamGoals: Array.isArray(settings.seasonGoals?.teamGoals) ? settings.seasonGoals.teamGoals : [],
      playerGoals: Array.isArray(settings.seasonGoals?.playerGoals) ? settings.seasonGoals.playerGoals : [],
    },
    sponsorHub: {
      enabled: Boolean(settings.sponsorHub?.enabled),
      mainSponsorId: settings.sponsorHub?.mainSponsorId || "",
      sponsors: (settings.sponsorHub?.sponsors || []).map(normalizeSponsor),
      reportNotes: settings.sponsorHub?.reportNotes || "",
    },
    onboarding: {
      completed: Boolean(settings.onboarding?.completed),
      completedAt: settings.onboarding?.completedAt || "",
      currentStep: Number(settings.onboarding?.currentStep || 0),
    },
    workspaceProfile: {
      clubName: settings.workspaceProfile?.clubName || "CalcioLab",
      teamName: settings.workspaceProfile?.teamName || "",
      logo: settings.workspaceProfile?.logo || "",
      logoSize: Number(settings.workspaceProfile?.logoSize || 100),
      category: workspaceCategory || "Prima squadra",
      homeFieldName: settings.workspaceProfile?.homeFieldName || "",
      homeFieldAddress: settings.workspaceProfile?.homeFieldAddress || "",
      homeFieldSurface: settings.workspaceProfile?.homeFieldSurface || "Erba naturale",
      seasonGoal: settings.workspaceProfile?.seasonGoal || "",
      currentSeason: settings.workspaceProfile?.currentSeason || getDefaultSeason(),
      userRole: settings.workspaceProfile?.userRole || "headCoach",
      recommendedPlan: settings.workspaceProfile?.recommendedPlan || "premium",
      modules: settings.workspaceProfile?.modules || ["trainings", "matches", "players"],
      teamLevel: settings.workspaceProfile?.teamLevel || "prima",
      managesJuniores: Boolean(settings.workspaceProfile?.managesJuniores),
    },
    physicalMetrics: Array.isArray(settings.physicalMetrics) && settings.physicalMetrics.length > 0
      ? settings.physicalMetrics
      : DEFAULT_PHYSICAL_METRICS,
    members: (settings.members || []).map(normalizeMember),
    // FIX: inviteToken veniva perso ad ogni normalizzazione (non era riportato
    // qui), causando "Invito non trovato o non valido" non appena l'utente
    // toccava qualsiasi altra impostazione dopo aver generato/copiato il link.
    inviteToken: settings.inviteToken || null,
    inviteTokenExpiresAt: settings.inviteTokenExpiresAt || null,
    communications: (settings.communications || []).map(normalizeComm),
    developmentPreviewPlan: settings.developmentPreviewPlan || "",
    developmentPreviewRole: settings.developmentPreviewRole || "",
    torelloFines: settings.torelloFines && typeof settings.torelloFines === "object" ? settings.torelloFines : {},
    torelloFinesWeekly: settings.torelloFinesWeekly && typeof settings.torelloFinesWeekly === "object" ? settings.torelloFinesWeekly : {},
    // FIX: il sistema di codici promo è stato spostato lato server
    // (Edge Function redeem-promo-code + tabelle promo_codes/promo_redemptions,
    // non leggibili/scrivibili dal client). Prima la lista dei codici era
    // hardcoded nel bundle JS (leggibile da chiunque con devtools) e il
    // riscatto scriveva qui, in teams.settings (JSON owner-writable):
    // un owner poteva crearsi un codice permanente e ottenere un piano
    // "club" gratuito per sempre, bypassando Stripe. Ora il riscatto
    // aggiorna direttamente subscription_plan/billing_status — le colonne
    // trusted lette da App.jsx — quindi questi campi locali non servono più.
  };
}

export function normalizeComm(c = {}) {
  return {
    id:         c.id       || createId("comm"),
    title:      c.title    || "",
    body:       c.body     || "",
    date:       c.date     || new Date().toISOString().slice(0, 10),
    priority:   c.priority === "urgent" ? "urgent" : "info",
    attachment: c.attachment || null,
  };
}

export function normalizeMember(member = {}){
  const role = memberRoles[member.role] ? member.role : "assistantCoach";

  return {
    id: member.id || createId("member"),
    name: member.name || "",
    email: member.email || "",
    role,
    status: member.status || "Invitato",
    linkedPlayerId: member.linkedPlayerId || "",
    sponsorId: member.sponsorId || "",
    // Per-area access overrides: { [areaKey]: "none" | "view" | "manage" | "role" }
    customAreas: member.customAreas || {},
    // VIP — granted via permanent promo code or manually by owner
    vip: Boolean(member.vip),
  };
}

export function normalizeSponsor(sponsor = {}){
  return {
    id: sponsor.id || createId("sponsor"),
    name: sponsor.name || "",
    package: sponsor.package || "Bronze",
    contact: sponsor.contact || "",
    website: sponsor.website || "",
    logo: sponsor.logo || "",
    offer: sponsor.offer || "",
    visibility: sponsor.visibility || "Dashboard, report PDF e materiali squadra",
    notes: sponsor.notes || "",
    active: sponsor.active !== false,
  };
}

export function getSubscriptionPlan(settings = {}){
  const developmentPreviewPlan = getDevelopmentPreviewPlan(settings);
  if (developmentPreviewPlan) {
    return subscriptionPlans[developmentPreviewPlan] || subscriptionPlans.free;
  }

  const normalized = normalizeAppSettings(settings);
  const planId = getEffectivePlanId(normalized);
  return subscriptionPlans[planId] || subscriptionPlans.free;
}

export function isFeatureUnlocked(featureKey, settings = {}){
  const feature = premiumFeatures[featureKey];
  if(!feature) return true;

  const plan = getSubscriptionPlan(settings);
  return (planRank[plan.id] || 0) >= (planRank[feature.plan] || 0);
}

export function getEffectivePlanId(settings = {}){
  const developmentPreviewPlan = getDevelopmentPreviewPlan(settings);
  if (developmentPreviewPlan) {
    return developmentPreviewPlan;
  }

  const normalized = normalizeAppSettings(settings);
  // FIX: i piani concessi via codice promo ora arrivano qui attraverso
  // subscription_plan/billing_status (aggiornati server-side da
  // redeem-promo-code), quindi rientrano già nel ramo "billing attivo" sotto
  // — niente più bisogno di un percorso promo locale separato e bypassabile.
  const subscription = normalized.subscription;

  if (subscription.billingStatus === "trialing" && isTrialActive(normalized)) {
    return subscription.trialPlan || subscription.plan || "free";
  }

  if (activeBillingStatuses.includes(subscription.billingStatus) && subscription.plan !== "free") {
    return subscription.plan;
  }

  return "free";
}

export function isTrialActive(settings = {}){
  const normalized = normalizeAppSettings(settings);

  const subscription = normalized.subscription;
  if (subscription.billingStatus !== "trialing" || !subscription.trialEndsAt) return false;
  return new Date(subscription.trialEndsAt).getTime() >= Date.now();
}

export function getTrialDaysLeft(settings = {}){
  const subscription = normalizeAppSettings(settings).subscription;
  if (!subscription.trialEndsAt) return 0;

  const diff = new Date(subscription.trialEndsAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function getBillingStatus(settings = {}){
  const normalized = normalizeAppSettings(settings);
  const subscription = normalized.subscription;
  const effectivePlanId = getEffectivePlanId(normalized);
  const trialActive = isTrialActive(normalized);
  const trialExpired = subscription.billingStatus === "trialing" && !trialActive && Boolean(subscription.trialEndsAt);

  return {
    ...subscription,
    effectivePlanId,
    effectivePlan: subscriptionPlans[effectivePlanId] || subscriptionPlans.free,
    developerUnlocked: Boolean(getDevelopmentPreviewPlan(normalized)),
    developerPreviewPlan: getDevelopmentPreviewPlan(normalized),
    trialActive,
    trialExpired,
    trialDaysLeft: getTrialDaysLeft(normalized),
    canStartTrial: subscription.billingStatus === "free" || subscription.billingStatus === "canceled",
  };
}

export function startSubscriptionTrial(settings = {}, plan = "premium", days = 14){
  const normalized = normalizeAppSettings(settings);
  const startedAt = new Date();
  const endsAt = new Date(startedAt);
  endsAt.setDate(startedAt.getDate() + days);

  return {
    ...normalized,
    subscription: {
      ...normalized.subscription,
      plan: "free",
      billingStatus: "trialing",
      trialPlan: plan,
      trialStartedAt: startedAt.toISOString(),
      trialEndsAt: endsAt.toISOString(),
      currentPeriodEnd: endsAt.toISOString(),
      priceId: `${plan}_monthly_demo`,
      cancelAtPeriodEnd: false,
    },
  };
}

export function hasPermission(role, permission){
  const roleConfig = memberRoles[role];
  return Boolean(roleConfig?.permissions.includes(permission));
}

export function getCurrentUserRole(settings = {}){
  const developmentPreviewRole = getDevelopmentPreviewRole(settings);
  if (developmentPreviewRole) return developmentPreviewRole;

  const normalized = normalizeAppSettings(settings);
  return memberRoles[normalized.workspaceProfile.userRole]
    ? normalized.workspaceProfile.userRole
    : "headCoach";
}

export function isRoleAllowed(role, allowedRoles = []){
  if (!allowedRoles.length) return true;
  if (role === "owner") return true;
  return allowedRoles.includes(role);
}

export function getSetupProgress({
  players = [],
  sessions = [],
  matches = [],
  appSettings = {},
} = {}){
  const settings = normalizeAppSettings(appSettings);
  const checks = [
    {
      key: "onboarding",
      labelKey: "common.setupChecks.onboarding",
      label: "Completa onboarding",
      done: settings.onboarding.completed,
      path: "/onboarding",
    },
    {
      key: "workspace",
      labelKey: "common.setupChecks.workspace",
      label: "Configura squadra e obiettivo",
      done: Boolean(settings.workspaceProfile.teamName && settings.workspaceProfile.seasonGoal),
      path: "/settings?tab=club",
    },
    {
      key: "members",
      labelKey: "common.setupChecks.members",
      label: "Invita staff o ruoli Club",
      done: settings.members.length > 0,
      path: "/settings?tab=club&modal=invite-member",
    },
    {
      key: "players",
      labelKey: "common.setupChecks.players",
      label: "Inserisci almeno 18 giocatori",
      done: players.length >= 18,
      path: "/players",
    },
    {
      key: "sessions",
      labelKey: "common.setupChecks.sessions",
      label: "Crea la prima seduta",
      done: sessions.length > 0,
      path: "/trainings",
    },
    {
      key: "matches",
      labelKey: "common.setupChecks.matches",
      label: "Inserisci la prima partita",
      done: matches.length > 0,
      path: "/matches",
    },
  ];
  const completed = checks.filter((check) => check.done).length;

  return {
    checks,
    completed,
    total: checks.length,
    percent: Math.round((completed / checks.length) * 100),
    next: checks.find((check) => !check.done),
  };
}

export function getCoachRewardProfile({
  players = [],
  exercises = [],
  sessions = [],
  matches = [],
  physicalTests = [],
} = {}){
  const completeSessions = sessions.filter((session) =>
    session.objective || session.exercises?.length || (session.attendance && Object.keys(session.attendance).length)
  ).length;
  const scoutedMatches = matches.filter((match) =>
    match.opponentScouting?.formation || match.opponentScouting?.lineup?.length || match.matchPlan
  ).length;
  const postMatchReports = matches.filter((match) =>
    match.postMatch?.worked || match.postMatch?.notWorked || match.postMatch?.nextWeekFocus
  ).length;

  const points =
    players.length * 12 +
    exercises.length * 16 +
    sessions.length * 22 +
    completeSessions * 18 +
    matches.length * 20 +
    scoutedMatches * 26 +
    postMatchReports * 30 +
    physicalTests.length * 28;

  const levels = [
    { level: 1, title: "Coach Starter", min: 0, discount: 0 },
    { level: 2, title: "Coach Attivo", min: 150, discount: 5 },
    { level: 3, title: "Coach Pro", min: 450, discount: 10 },
    { level: 4, title: "Coach Elite", min: 900, discount: 15 },
    { level: 5, title: "Academy Partner", min: 1600, discount: 25 },
  ];

  const current = [...levels].reverse().find((item) => points >= item.min) || levels[0];
  const next = levels.find((item) => item.min > points);
  const previousMin = current.min;
  const nextMin = next?.min || current.min;
  const progress = next
    ? Math.min(100, Math.round(((points - previousMin) / (nextMin - previousMin)) * 100))
    : 100;

  const suggestedActions = [
    players.length < 18 ? "Completa la rosa con almeno 18 giocatori" : null,
    exercises.length < 20 ? "Aggiungi esercizi alla libreria" : null,
    sessions.length < 4 ? "Programma piu' sedute del mese" : null,
    physicalTests.length < players.length ? "Aggiorna i test fisici della rosa" : null,
    scoutedMatches < matches.length ? "Compila scouting e distinta avversaria" : null,
  ].filter(Boolean);

  return {
    points,
    level: current.level,
    title: current.title,
    discount: current.discount,
    nextLevel: next,
    progress,
    suggestedActions: suggestedActions.slice(0, 4),
  };
}

export function generateGuidedSession({
  exercises = [],
  duration = 90,
  objective = "Possesso",
  players = 18,
  intensity = "Media",
  field = "Campo intero",
  category = "Prima squadra",
  matchDayDistance = "MD-3",
} = {}){
  const targetDuration = Number(duration || 90);
  const objectiveText = objective.toLowerCase();
  const selected = [];
  let total = 0;

  const categoryAliases = category === "Prima squadra" ? ["Prima squadra", "Adulti"] : [category];
  const scoreExercise = (exercise) => {
    const haystack = [
      exercise.title,
      exercise.category,
      exercise.phase,
      exercise.objective,
      exercise.goal,
      exercise.description,
      ...(exercise.tags || []),
    ].join(" ").toLowerCase();
    const intensityScore = exercise.intensity === intensity ? 2 : 0;
    const objectiveScore = haystack.includes(objectiveText) ? 5 : 0;
    const categoryScore = categoryAliases.includes(exercise.ageGroup) || exercise.ageGroup === "Tutte" ? 1 : 0;
    return objectiveScore + intensityScore + categoryScore;
  };

  const ordered = [...exercises]
    .filter((exercise) => Number(exercise.duration || 0) > 0)
    .sort((a, b) => scoreExercise(b) - scoreExercise(a));

  ordered.forEach((exercise) => {
    if (total >= targetDuration) return;
    const minutes = Number(exercise.duration || 15);
    selected.push({
      exerciseId: exercise.id,
      customDuration: Math.min(minutes, Math.max(8, targetDuration - total)),
      customPlayers: exercise.players || players,
      variantNotes: buildSessionVariantNote({ exercise, field, matchDayDistance }),
    });
    total += minutes;
  });

  if (!selected.length && exercises.length) {
    const fallback = exercises[0];
    selected.push({
      exerciseId: fallback.id,
      customDuration: targetDuration,
      customPlayers: players,
      variantNotes: buildSessionVariantNote({ exercise: fallback, field, matchDayDistance }),
    });
  }

  return {
    title: `Seduta ${objective} ${matchDayDistance}`,
    date: new Date().toISOString().slice(0, 10),
    type: "Allenamento",
    theme: objective,
    objective: `Allenare ${objective} con ${players} giocatori, ${field.toLowerCase()}, intensita' ${intensity.toLowerCase()}.`,
    notes: `Generata da AI Session Builder locale. Categoria: ${category}. Vincolo gara: ${matchDayDistance}.`,
    exercises: selected,
    attendance: {},
  };
}

function buildSessionVariantNote({ exercise, field, matchDayDistance }){
  const fieldNote = field === "Mezzo campo" ? "adatta spazi e tempi di recupero al mezzo campo" : "mantieni ampiezza e riferimenti reali";
  const loadNote = matchDayDistance === "MD-1" ? "riduci contatti e volume" : matchDayDistance === "MD+1" ? "usa come recupero tecnico" : "mantieni intensita' coerente";
  return `${fieldNote}; ${loadNote}; focus ${exercise.goal || exercise.objective || exercise.category || "principio"}.`;
}

export function getAvailabilityGroups(players = []){
  players = players.filter((player) => !hasPlayerTransferred(player));
  return {
    available: players.filter((player) => player.status === "Disponibile"),
    limited: players.filter((player) =>
      ["Recupero", "Differenziato"].includes(player.status)
    ),
    injured: players.filter((player) => player.status === "Infortunato"),
    suspended: players.filter((player) => player.status === "Squalificato"),
    unavailable: players.filter((player) =>
      ["Permesso", "Assente"].includes(player.status)
    ),
  };
}

export function getLineup(match){
  return {
    calledUpIds: match?.lineup?.calledUpIds || [],
    starterIds: match?.lineup?.starterIds || [],
    benchIds: match?.lineup?.benchIds || [],
    captainId: match?.lineup?.captainId || "",
    viceCaptainId: match?.lineup?.viceCaptainId || "",
    roles: match?.lineup?.roles || {},
    shirtNumbers: match?.lineup?.shirtNumbers || {},
    ready: Boolean(match?.lineup?.ready),
    subsMade: Number(match?.lineup?.subsMade || 0),
    formationPlans: match?.lineup?.formationPlans || {},
  };
}

export function uniqueIds(ids){
  return Array.from(new Set(ids));
}

export function estimateMasFromGacon(level){
  const value = Number(level || 0);
  if(!value) return 0;

  return Number((8 + value * 0.5).toFixed(1));
}

export function estimateMasFromYoYo(distance){
  const value = Number(distance || 0);
  if(!value) return 0;

  return Number((10 + value / 400).toFixed(1));
}

export function getPhysicalReference(test = {}, parameters = {}){
  const settings = normalizeAppSettings({ coachParameters: parameters }).coachParameters;
  const gaconMas = estimateMasFromGacon(test.gaconLevel);
  const yoYoMas = estimateMasFromYoYo(test.yoYo);
  const mas = gaconMas || yoYoMas;

  if(!mas){
    return {
      mas: 0,
      group: "Da testare",
      intensity: "Inserisci Gacon o Yo-Yo",
      reps: [],
    };
  }

  const group = mas >= settings.groupA ? "Gruppo A"
    : mas >= settings.groupB ? "Gruppo B"
    : mas >= settings.groupC ? "Gruppo C"
    : "Gruppo D";

  const intensity = mas >= settings.groupA ? "Alta capacita aerobica"
    : mas >= settings.groupB ? "Intermedio alto"
    : mas >= settings.groupC ? "Costruzione"
    : "Da proteggere";

  const distanceForSeconds = (seconds, percent) =>
    Math.round((mas * 1000 / 3600) * seconds * percent);

  return {
    mas,
    group,
    intensity,
    reps: settings.workBlocks.map((block) => ({
      ...block,
      meters: distanceForSeconds(block.seconds, block.percent),
    })),
  };
}

export function generatePhysicalWorkout(players = [], tests = [], parameters = {}){
  return players.map((player) => {
    const latest = tests
      .filter((test) => String(test.playerId) === String(player.id))
      .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    const reference = getPhysicalReference(latest, parameters);

    return { player, latest, reference };
  });
}

// Parsa un risultato tipo "2-1".
// Se viene passato il match, interpreta la stringa come casa-trasferta e restituisce
// i gol dal punto di vista della squadra; in trasferta quindi inverte i valori.
export function parseMatchResult(result, match = null) {
  // The displayed home-away result is canonical; older numeric copies may be stale.
  const score = typeof result === "string" ? result.trim().match(/^(\d+)\s*[-:]\s*(\d+)$/) : null;
  if (score) {
    const homeGoals = Number(score[1]), awayGoals = Number(score[2]);
    return match?.location === "Trasferta"
      ? { goalsFor: awayGoals, goalsAgainst: homeGoals, homeGoals, awayGoals }
      : { goalsFor: homeGoals, goalsAgainst: awayGoals, homeGoals, awayGoals };
  }

  const teamGoals = match?.goalsScored ?? match?.goals_scored;
  const opponentGoals = match?.goalsConceded ?? match?.goals_conceded;
  const hasTeamScore =
    teamGoals != null &&
    opponentGoals != null &&
    String(teamGoals).trim() !== "" &&
    String(opponentGoals).trim() !== "";
  const parsedTeamGoals = Number(teamGoals);
  const parsedOpponentGoals = Number(opponentGoals);
  if (hasTeamScore && Number.isFinite(parsedTeamGoals) && Number.isFinite(parsedOpponentGoals)) {
    const isAway = match?.location === "Trasferta";
    return {
      goalsFor: parsedTeamGoals,
      goalsAgainst: parsedOpponentGoals,
      homeGoals: isAway ? parsedOpponentGoals : parsedTeamGoals,
      awayGoals: isAway ? parsedTeamGoals : parsedOpponentGoals,
    };
  }

  const structuredHomeGoals = match?.goalsFor ?? match?.goals_for;
  const structuredAwayGoals = match?.goalsAgainst ?? match?.goals_against;
  const hasStructuredScore =
    structuredHomeGoals != null &&
    structuredAwayGoals != null &&
    String(structuredHomeGoals).trim() !== "" &&
    String(structuredAwayGoals).trim() !== "";
  const parsedHomeGoals = hasStructuredScore ? Number(structuredHomeGoals) : null;
  const parsedAwayGoals = hasStructuredScore ? Number(structuredAwayGoals) : null;
  let homeGoals = Number.isFinite(parsedHomeGoals) ? parsedHomeGoals : null;
  let awayGoals = Number.isFinite(parsedAwayGoals) ? parsedAwayGoals : null;

  if (homeGoals === null || awayGoals === null) {
    if (!result || typeof result !== "string") return null;
    const m = result.trim().match(/^(\d+)\s*[-:]\s*(\d+)$/);
    if (!m) return null;
    homeGoals = parseInt(m[1], 10);
    awayGoals = parseInt(m[2], 10);
  }

  if (match?.location === "Trasferta") {
    return { goalsFor: awayGoals, goalsAgainst: homeGoals, homeGoals, awayGoals };
  }

  return { goalsFor: homeGoals, goalsAgainst: awayGoals, homeGoals, awayGoals };
}

// Aggrega tutti i risultati della stagione
export function getSeasonRecord(matches = []) {
  let wins = 0, draws = 0, losses = 0, goalsFor = 0, goalsAgainst = 0, cleanSheets = 0, played = 0;
  for (const match of matches) {
    if (isWithdrawnFixture(match)) continue;
    const parsed = parseMatchResult(match.result, match);
    if (!parsed) continue;
    played++;
    goalsFor     += parsed.goalsFor;
    goalsAgainst += parsed.goalsAgainst;
    if (parsed.goalsAgainst === 0) cleanSheets++;
    if (parsed.goalsFor > parsed.goalsAgainst)      wins++;
    else if (parsed.goalsFor === parsed.goalsAgainst) draws++;
    else                                              losses++;
  }
  return { wins, draws, losses, goalsFor, goalsAgainst, cleanSheets, played };
}

// ─── Birthday & Age utilities ─────────────────────────────────────────────────

/** Parse a birthDate string — supports "YYYY-MM-DD" and "DD/MM/YYYY". */
export function parsePlayerBirthDate(birthDate) {
  if (!birthDate) return null;
  const s = String(birthDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(s + "T00:00:00");
    return isNaN(d.getTime()) ? null : d;
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [day, month, year] = s.split("/");
    const d = new Date(`${year}-${month}-${day}T00:00:00`);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** Returns true if today is the player's birthday (day + month match). */
export function isBirthdayToday(birthDate) {
  const d = parsePlayerBirthDate(birthDate);
  if (!d) return false;
  const today = new Date();
  return d.getDate() === today.getDate() && d.getMonth() === today.getMonth();
}

/** Calculates player age from birthDate. Returns null if birthDate is invalid. */
export function calcPlayerAge(birthDate) {
  const d = parsePlayerBirthDate(birthDate);
  if (!d) return null;
  const today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age > 0 && age < 80 ? age : null;
}

/**
 * Returns the average age of players that have a valid birthDate.
 * Returns null if no valid ages are found.
 */
export function getTeamAverageAge(players = []) {
  const ages = players
    .map((p) => calcPlayerAge(p.birthDate))
    .filter((a) => a !== null);
  if (!ages.length) return null;
  return Math.round((ages.reduce((sum, a) => sum + a, 0) / ages.length) * 10) / 10;
}

/**
 * Statistiche rapide per la card/elenco giocatore, calcolate dai blob
 * attendance di sessions/matches già caricati lato client (nessuna query
 * aggiuntiva a Supabase). Usate al posto di "Categoria"/"Piede" nelle viste
 * Players: presenze in partita e % presenza agli allenamenti.
 *   - appearances: numero di partite in cui il giocatore non risulta "Assente"
 *   - trainingPct: % di allenamenti completati in cui il giocatore risulta
 *     presente, sul totale delle sedute completate.
 */
export function getPlayerQuickStats(player, sessions = [], matches = []) {
  const appearances = getPlayerMatchEntries(player, matches).filter(({ data }) => data.minutes > 0).length;
  const training = getTrainingAttendanceSummary(player, getCompletedTrainingEvents([...sessions, ...matches.filter(isFriendlyMatch)]));

  return { appearances, ...training };
}

function normalizeStatsDate(value) {
  if (!value) return "";
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "";
  return localDateString(parsed);
}

function normalizeStatsTime(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "";
  const hours = Math.min(23, Number(match[1]));
  const minutes = Math.min(59, Number(match[2]));
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function getTrainingTime(session) {
  return normalizeStatsTime(session.time || session.startTime || session.start_time) || "20:00";
}

function isCompletedTrainingSession(session, today, nowTime) {
  if (!session.date) return false;
  if (session.date < today) return true;
  if (session.date > today) return false;
  return getTrainingTime(session) <= nowTime;
}

function getTrainingDefaultStatus(player, dateStr) {
  const unavailability = getPlayerUnavailabilityOnDate(player, dateStr);
  if (unavailability?.type === "injury") return "Infortunato";
  if (unavailability?.type === "absence") return "Permesso";
  if ((player?.gruppo || "prima") === "juniores") return "Assente";
  return "Presente";
}

export function isFriendlyMatch(match) {
  if (match?.isFriendly === true || match?.friendly === true) return true;
  const fields = [match?.matchKind, match?.match_kind, match?.competition, match?.category, match?.kind, match?.title, match?.notes];
  return fields.some((value) => /amichevol|\bfriendly\b/.test(normalizeStatsText(value)));
}

export function isTrainingStatsEvent(event) {
  return (event?.type || "Allenamento") === "Allenamento" || (event.type === "Partita" && isFriendlyMatch(event));
}

export function getCompletedTrainingEvents(events, today = localDateString(), nowTime = new Date().toTimeString().slice(0, 5)) {
  return events.filter(isTrainingStatsEvent)
    .map((event) => ({ ...event, date: normalizeStatsDate(event.date) }))
    .filter((event) => isCompletedTrainingSession(event, today, nowTime));
}

export const TRAINING_ATTENDANCE_PENDING = "Da confermare";
const ATTENDANCE_STATUSES = new Set(["Presente", "Parziale", "Recupero", "Assente", "Permesso", "Infortunato", "Squalificato", TRAINING_ATTENDANCE_PENDING]);

export function isTrainingParticipation(status) {
  return status === "Presente" || status === "Parziale" || status === "Recupero";
}

export function getRecordedTrainingMinutes(entry) {
  const value = entry?.status === "Parziale" ? entry.partialMinutes : entry?.minutes;
  return parseRecordedMinutes(value, Infinity);
}

export function getRecordedTrainingStatus(player, event) {
  const entry = event?.attendance?.[player.id];
  const status = typeof entry === "string" ? entry : entry?.status;
  return ATTENDANCE_STATUSES.has(status) ? status : null;
}

export function isPlayerEligibleForTraining(player, date) {
  const entryDate = normalizeStatsDate(player?.rosterEntryDate);
  const sessionDate = normalizeStatsDate(date);
  return (!entryDate || !sessionDate || sessionDate >= entryDate) && !hasPlayerTransferred(player, date);
}

export function getTrainingSessionStatus(player, event) {
  if (!isPlayerEligibleForTraining(player, event.date)) return null;
  return getRecordedTrainingStatus(player, event) ?? getTrainingDefaultStatus(player, normalizeStatsDate(event.date));
}

export function getTrainingConfirmationStatus(player, event) {
  // Completed calendar sessions count as attended unless an individual exception
  // or dated unavailability applies. Do not turn historical defaults into backlog.
  return getTrainingSessionStatus(player, event);
}

export function canConfirmUnrecordedTrainingPresence(player, event) {
  return isPlayerEligibleForTraining(player, event.date) && getRecordedTrainingStatus(player, event) === null &&
    getTrainingDefaultStatus(player,normalizeStatsDate(event.date)) === 'Presente';
}

export function confirmUnrecordedTrainingPresences(event, players) {
  const eligible = players.filter((player) => canConfirmUnrecordedTrainingPresence(player, event));
  if (!eligible.length) return event;

  const attendance = { ...event.attendance };
  for (const { id } of eligible) {
    const entry = attendance[id];
    attendance[id] = { ...(typeof entry === "object" ? entry : {}), status: "Presente" };
  }
  return { ...event, attendance };
}

export function getTrainingAttendanceSummary(player, completedEvents, { requireConfirmedPresence = false } = {}) {
  let trainingPresences = 0, absences = 0, injuries = 0, pendingTrainings = 0, totalTrainings = 0;
  for (const event of completedEvents) {
    if (!isPlayerEligibleForTraining(player, event.date)) continue;
    totalTrainings++;
    const status = requireConfirmedPresence
      ? getTrainingConfirmationStatus(player, event)
      : getTrainingSessionStatus(player, event);
    if (status === TRAINING_ATTENDANCE_PENDING) pendingTrainings++;
    if (isTrainingParticipation(status)) trainingPresences++;
    if (status === "Assente" || status === "Permesso") absences++;
    if (status === "Infortunato") injuries++;
  }
  return { trainingPresences, absences, injuries, totalTrainings, pendingTrainings,
    trainingPct: totalTrainings && !pendingTrainings ? Math.round(trainingPresences / totalTrainings * 100) : null };
}

export function formatTrainingAttendance({ trainingPresences, pendingTrainings }, english = false) {
  const present = english ? "present" : "presenti";
  const pending = english ? "to confirm" : "da confermare";
  return trainingPresences + " " + present + (pendingTrainings ? " · " + pendingTrainings + " " + pending : "");
}

export function getCoachAlerts({ players = [], matches = [], physicalTests = [], sessions = [], playerStatsMap = {}, teamWellnessToday = [], t } = {}){
  // Fallback identity if t is not provided (avoids crashes if called without i18n context)
  const tr = t || ((key, vars = {}) => {
    let s = key.split(".").pop() || key;
    Object.entries(vars).forEach(([k, v]) => { s = s.replace(`{{${k}}}`, v); });
    return s;
  });

  const now = new Date();
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 30);

  const alerts = [];

  // Birthday alerts — pushed first so they appear at the top of the list
  players.forEach((player) => {
    if (isBirthdayToday(player.birthDate)) {
      const age = calcPlayerAge(player.birthDate);
      const ageStr = age ? tr("common.alerts.birthdayAge", { age }) : "";
      alerts.push({
        tone: "green",
        text: tr("common.alerts.birthday", { name: player.name || player.firstName || "", age: ageStr }),
        path: "/players",
      });
    }
  });

  players.forEach((player) => {
    const latestTest = physicalTests
      .filter((test) => String(test.playerId) === String(player.id))
      .sort((a, b) => new Date(b.date) - new Date(a.date))[0];

    if (!latestTest || new Date(latestTest.date) < thirtyDaysAgo) {
      alerts.push({ tone: "orange", text: tr("common.alerts.physicalTestOutdated", { name: player.name }), path: "/physical-tests" });
    }

    if (player.status === "Infortunato" && player.expectedReturn) {
      alerts.push({ tone: "red", text: tr("common.alerts.injuryReturn", { name: player.name, date: player.expectedReturn }), path: "/players" });
    }
  });

  matches
    .filter((match) => new Date(match.date) >= now)
    .forEach((match) => {
      if (!match.lineup?.ready) {
        alerts.push({ tone: "blue", text: tr("common.alerts.lineupNotReady", { title: match.title }), path: `/match-day/${match.id}` });
      }
      if (!match.opponentScouting?.formation && !match.opponentScouting?.lineup?.length) {
        alerts.push({ tone: "purple", text: tr("common.alerts.scoutingMissing", { opponent: match.opponent || "?" }), path: `/match-day/${match.id}` });
      }
    });

  sessions.forEach((session) => {
    if (!session.objective) {
      alerts.push({ tone: "orange", text: tr("common.alerts.sessionNoObjective", { title: session.title }), path: "/trainings" });
    }
  });

  // Alert diffide / squalifiche da yellow cards (soglia: 5 ammonizioni)
  const SUSPENSION_THRESHOLD = 5;
  players.forEach((player) => {
    const stats = playerStatsMap[String(player.id)];
    if (!stats) return;
    const yellows = Number(stats.yellow_cards || 0);
    if (yellows >= SUSPENSION_THRESHOLD) {
      alerts.push({
        tone: "red",
        text: tr("common.alerts.playerSuspended", { name: player.name, yellows }),
        path: "/players",
      });
    } else if (yellows === SUSPENSION_THRESHOLD - 1) {
      alerts.push({
        tone: "orange",
        text: tr("common.alerts.playerCautioned", { name: player.name, yellows, threshold: SUSPENSION_THRESHOLD }),
        path: "/players",
      });
    }
  });

  // Alert wellness critico (oggi)
  if (teamWellnessToday.length > 0) {
    const playerById = {};
    players.forEach((p) => { playerById[String(p.id)] = p; });
    teamWellnessToday.forEach((row) => {
      const minScore = Math.min(
        row.sleep   ?? 5,
        row.fatigue ?? 5,
        row.mood    ?? 5,
      );
      if (minScore <= 2) {
        const player = playerById[String(row.player_id)];
        const name = player?.name || String(row.player_id);
        alerts.push({
          tone: "red",
          text: tr("common.alerts.wellnessCritical", { name }),
          path: "/players",
        });
      } else if (minScore === 3) {
        const player = playerById[String(row.player_id)];
        const name = player?.name || String(row.player_id);
        alerts.push({
          tone: "orange",
          text: tr("common.alerts.wellnessLow", { name }),
          path: "/players",
        });
      }
    });
  }

  return alerts.slice(0, 10);
}

// ─── Training Blocks ──────────────────────────────────────────────────────────
export const TRAINING_BLOCKS = [
  { id: "Riscaldamento",       icon: "🔥", color: "orange" },
  { id: "Possesso Palla",      icon: "⚽", color: "blue"   },
  { id: "Giochi di Posizione", icon: "🎯", color: "blue"   },
  { id: "Small Side Games",    icon: "🏃", color: "green"  },
  { id: "Partita a Tema",      icon: "🎪", color: "default"},
  { id: "Partita Finale",      icon: "🏆", color: "orange" },
];

export const CATEGORY_TO_BLOCK = {
  "Riscaldamento":        "Riscaldamento",
  "Psicocinetica":        "Riscaldamento",
  "Rapidità":             "Riscaldamento",
  "Tecnica individuale":  "Riscaldamento",
  "Possesso":             "Possesso Palla",
  "Passaggio":            "Possesso Palla",
  "Combinazione":         "Possesso Palla",
  "Scaglionamento":       "Giochi di Posizione",
  "Ampiezza":             "Giochi di Posizione",
  "Sovrapposizione":      "Giochi di Posizione",
  "Inserimento":          "Giochi di Posizione",
  "Taglio":               "Giochi di Posizione",
  "Superiorità numerica": "Small Side Games",
  "Duello":               "Small Side Games",
  "Cross":                "Small Side Games",
  "Gioco aereo":          "Small Side Games",
  "Fase offensiva":       "Partita a Tema",
  "Fase difensiva":       "Partita a Tema",
  "Pressing":             "Partita a Tema",
  "Penetrazione":         "Partita a Tema",
  "Finalizzazione":       "Partita a Tema",
  "Palle inattive":       "Partita a Tema",
  "Partita":              "Partita Finale",
  "Resistenza":           "Partita Finale",
};

export const RPE_BY_MATCH_DAY = {
  "MD+1": { min: 2, max: 4, label: "Recupero attivo",     color: "blue",    description: "Sessione leggera post-gara" },
  "MD-4": { min: 6, max: 8, label: "Carico moderato",     color: "orange",  description: "Lavoro tecnico-tattico" },
  "MD-3": { min: 8, max: 9, label: "Picco di carico",     color: "red",     description: "Massima intensità settimanale" },
  "MD-2": { min: 5, max: 7, label: "Carico medio",        color: "default", description: "Lavoro tattico e forma" },
  "MD-1": { min: 2, max: 4, label: "Attivazione leggera", color: "green",   description: "Attivazione pre-gara" },
};

export function getBlockFromCategory(category) {
  return CATEGORY_TO_BLOCK[category] || "Partita a Tema";
}

export function getRpeFromIntensity(intensity) {
  if (intensity === "Alta")  return 8;
  if (intensity === "Bassa") return 4;
  return 6;
}

function normalizeStatsText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function isLeagueStatsMatch(match) {
  if (match?.isFriendly === true || match?.friendly === true) return false;
  const searchable = normalizeStatsText([
    match?.matchKind,
    match?.match_kind,
    match?.competition,
    match?.category,
    match?.kind,
    match?.title,
    match?.notes,
  ].filter(Boolean).join(" "));

  if (/\b(coppa|cup|amichevole|friendly|torneo)\b/.test(searchable)) return false;
  if (!normalizeStatsText(match?.matchKind || match?.type)) return true;

  return /\b(campionato|girone|league|eccellenza|promozione|serie)\b/.test(searchable);
}

export function isGoalkeeper(player) {
  const role = String(player?.role || player?.position || "").trim().toLowerCase();
  return role.includes("portier") || ["por", "gk", "goalkeeper"].includes(role);
}

export function parseRecordedMinutes(value, maximum = 120) {
  if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") return null;
  const minutes = Number(value);
  return Number.isInteger(minutes) && minutes >= 0 && minutes <= maximum ? minutes : null;
}

// The stats editor updates the cloud row independently of the match snapshot.
// A valid cloud value (including zero) wins; use explicit legacy minutes as fallback.
export function resolveMatchMinutes(cloudMinutes, legacyMinutes, minutesCleared = false) {
  if (minutesCleared) return null;
  return parseRecordedMinutes(cloudMinutes) ?? parseRecordedMinutes(legacyMinutes);
}

export function getMatchCompletionPlayerIds(match) {
  const lineup = getLineup(match);
  return uniqueIds([...lineup.starterIds, ...lineup.benchIds, ...lineup.calledUpIds, ...(match.convocazione?.playerIds || [])].filter((id) => id != null).map(String));
}
export function getPlayerMatchEntries(player, matches = [], rows = [], leagueOnly = true) {
  if (!player) return [];
  const byMatch = new Map(rows
    .filter((row) => row.player_id == null || String(row.player_id) === String(player.id))
    .map((row) => [String(row.match_id), row]));
  const today = localDateString();
  return matches.filter((match) => !isWithdrawnFixture(match) && !hasPlayerTransferred(player, match.date) && (!leagueOnly || isLeagueStatsMatch(match)) && normalizeStatsDate(match.date) && normalizeStatsDate(match.date) <= today)
    .flatMap((event) => {
      const local = event.attendance?.[player.id];
      const db = byMatch.get(String(event.id));
      const source = db || local;
      if (!source && !getMatchCompletionPlayerIds(event).includes(String(player.id))) return [];
      const minutes = resolveMatchMinutes(db?.minutes_played, local?.minutes, db?.minutes_cleared);
      const played = minutes > 0;
      return [{ event, data: {
        ...(local || {}),
        status: played ? "Presente" : minutes === 0 ? "Non impiegato" : "Minutaggio da completare",
        minutes,
        goals: Number(source?.goals || 0),
        assists: Number(source?.assists || 0),
        yellowCards: Number(source?.yellow_cards ?? source?.yellowCards ?? 0),
        redCards: Number(source?.red_cards ?? source?.redCards ?? 0),
        goalsConceded: played ? (source?.goals_conceded ?? source?.goalsConceded ?? null) : null,
        rating: source?.rating ?? null,
      } }];
    });
}

export function getGoalkeeperRecord(player, matches = [], players = [], rows = [], leagueOnly = true) {
  const keepers = [...players.filter(isGoalkeeper)];
  if (!keepers.some((keeper) => String(keeper.id) === String(player?.id))) keepers.push(player);
  const byMatch = new Map();
  for (const row of rows) {
    const mid = String(row.match_id);
    if (!byMatch.has(mid)) byMatch.set(mid, new Map());
    byMatch.get(mid).set(String(row.player_id ?? player?.id), row);
  }
  let total = 0, appearances = 0, knownAppearances = 0, cleanSheets = 0;
  let rateGoals = 0, rateMinutes = 0, rateMatches = 0;
  for (const match of matches) {
    if (isWithdrawnFixture(match) || (leagueOnly && !isLeagueStatsMatch(match)) || !normalizeStatsDate(match.date) || normalizeStatsDate(match.date) > localDateString()) continue;
    const dataFor = (keeper) => byMatch.get(String(match.id))?.get(String(keeper.id)) ?? match.attendance?.[keeper.id];
    const minutesFor = (keeper) => {
      const row = byMatch.get(String(match.id))?.get(String(keeper.id));
      return resolveMatchMinutes(row?.minutes_played, match.attendance?.[keeper.id]?.minutes, row?.minutes_cleared);
    };
    const played = keepers.filter((keeper) => !hasPlayerTransferred(keeper, match.date) && minutesFor(keeper) > 0);
    if (!played.some((keeper) => String(keeper.id) === String(player?.id))) continue;
    appearances += 1;
    const data = dataFor(player);
    const minutes = minutesFor(player);
    const duration = Number(match.duration) > 0 ? Number(match.duration) : 90;
    const explicit = data?.goals_conceded ?? data?.goalsConceded;
    let goals = null;
    if (explicit != null && String(explicit).trim() !== "" && Number.isInteger(Number(explicit)) && Number(explicit) >= 0) {
      goals = Number(explicit);
    } else {
      const result = parseMatchResult(match.result, match);
      if (result && (result.goalsAgainst === 0 || (played.length === 1 && minutes >= duration))) goals = result.goalsAgainst;
    }
    if (goals === null) continue;
    knownAppearances += 1;
    total += goals;
    // A clean sheet requires a complete game, not just a goalless partial stint.
    if (goals === 0 && minutes >= duration) cleanSheets += 1;
    if (minutes > 0) { rateGoals += goals; rateMinutes += minutes; rateMatches += 1; }
  }
  return {
    appearances, knownAppearances, missingAppearances: appearances - knownAppearances,
    goalsConceded: appearances === knownAppearances ? total : null,
    knownGoalsConceded: total, cleanSheets, rateMatches, rateMinutes,
    goalsAgainstPer90: rateMinutes > 0 ? Math.round(rateGoals * 90 / rateMinutes * 100) / 100 : null,
    complete: appearances > 0 && knownAppearances === appearances && rateMatches === appearances,
  };
}

export function getGoalkeeperGoalsConceded(player, matches = [], players = [], rows = []) {
  return getGoalkeeperRecord(player, matches, players, rows).goalsConceded;
}

export function getPlayerMatchTotals(player, matches = [], rows = [], players = [], leagueOnly = true) {
  const entries = getPlayerMatchEntries(player, matches, rows, leagueOnly);
  const totals = entries.reduce((acc, { data }) => {
    if (data.status === "Presente") acc.presences += 1;
    if (data.minutes === null) acc.missingMinutes++;
    else acc.minutes += data.minutes;
    acc.goals += data.goals;
    acc.assists += data.assists;
    acc.yellowCards += data.yellowCards;
    acc.redCards += data.redCards;
    if (Number(data.rating) > 0) acc.ratings.push(Number(data.rating));
    return acc;
  }, { presences: 0, minutes: 0, missingMinutes: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0, ratings: [] });
  const { ratings, ...stats } = totals;
  const goalkeeperRecord = isGoalkeeper(player) ? getGoalkeeperRecord(player, matches, players, rows, leagueOnly) : null;
  return { ...stats, isGoalkeeper: isGoalkeeper(player),
    goalkeeperRecord, goalsConceded: goalkeeperRecord?.goalsConceded ?? null,
    avgRating: ratings.length ? (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1) : null,
  };
}

/**
 * Serie storica completa (non troncata) di minuti/carico per evento e
 * test fisici, ordinata per data crescente, per i grafici di andamento.
 */
export function getPlayerSeasonSeries(player, { sessions = [], matches = [], physicalTests = [], playerMatchesDB = [] } = {}){
  if(!player){
    return { events: [], tests: [] };
  }

  const sessionEvents = sessions
    .filter((session) => isPlayerEligibleForTraining(player, session.date))
    .map((session) => {
      const data = session.attendance?.[player.id];
      if(!data) return null;
      const rpe = Number(data.rpe || 0);
      const duration = getRecordedTrainingMinutes(data) ?? (data.status === "Parziale" ? 0 : Number(session.duration || 0));
      return {
        date: session.date,
        title: session.title || "",
        type: "session",
        sessionRpe: rpe || null,
        sessionLoad: rpe && duration ? duration * rpe : null,
      };
    })
    .filter(Boolean);

  const matchEvents = getPlayerMatchEntries(player, matches, playerMatchesDB).map(({ event, data }) => ({
    date: event.date,
    title: event.title || event.opponent || "",
    type: "match",
    matchMinutes: data.minutes,
  }));

  const events = [...sessionEvents, ...matchEvents]
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const tests = physicalTests
    .filter((test) => String(test.playerId) === String(player.id))
    .map((test) => ({
      date: test.date,
      mas: estimateMasFromGacon(test.gaconLevel) || estimateMasFromYoYo(test.yoYo) || Number(test.mas || 0) || null,
    }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  return { events, tests };
}

export function getPlayerSummary(player, { sessions = [], matches = [], physicalTests = [], playerMatchesDB = [], players = [] } = {}){
  if(!player){
    return {
      stats: { presences: 0, minutes: 0, goals: 0, assists: 0, isGoalkeeper: false, goalsConceded: null, avgRating: null, avgRpe: 0, load: 0, trainingPresences: 0, pendingTrainings: 0, totalTrainings: 0, trainingPct: null },
      latestTests: [],
      recentEvents: [],
      alerts: [],
    };
  }

  // Solo sedute/partite già svolte (data <= oggi): il mister spesso pre-compila
  // le presenze per l'intero mese in anticipo, ma le statistiche del giocatore
  // devono riflettere solo ciò che è realmente accaduto finora, non gli
  // allenamenti futuri già marcati di default.
  const todayStr = localDateString();
  const leagueMatches = matches.filter(isLeagueStatsMatch);
  const pastPlayerSessions = sessions.filter((event) =>
    event.type !== "Partita" && event.date && event.date <= todayStr && isPlayerEligibleForTraining(player, event.date)
  );
  const matchEntries = getPlayerMatchEntries(player, leagueMatches, playerMatchesDB)
    .map(({ event, data }) => ({ event, data: {
      ...data,
      goalsConceded: isGoalkeeper(player)
        ? getGoalkeeperGoalsConceded(player, [event], players, playerMatchesDB)
        : null,
    } }));
  const matchTotals = getPlayerMatchTotals(player, leagueMatches, playerMatchesDB, players);
  const playerEvents = [
    ...pastPlayerSessions
      .map((event) => ({ event, data: event.attendance?.[player.id] }))
      .filter(({ data }) => data)
      .map(({ event, data }) => ({ event, data: { ...data,
        status: getTrainingSessionStatus(player, event),
        minutes: getRecordedTrainingMinutes(data),
      } })),
    ...matchEntries,
  ];

  const training = getTrainingAttendanceSummary(player,
    getCompletedTrainingEvents([...sessions, ...matches.filter(isFriendlyMatch)], todayStr));

  const rpeValues = playerEvents
    .map(({ data }) => Number(data.rpe || 0))
    .filter(Boolean);
  const load = playerEvents.reduce((sum, { event, data }) => {
    const duration = data.minutes ?? (data.status === "Parziale" ? 0 : Number(event.duration || 0));
    const rpe = Number(data.rpe || 0);
    return sum + duration * rpe;
  }, 0);
  const latestTests = physicalTests
    .filter((test) => String(test.playerId) === String(player.id))
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 4);

  const alerts = [];
  if(player.status && player.status !== "Disponibile"){
    alerts.push(`${player.status}${player.expectedReturn ? ` · rientro ${player.expectedReturn}` : ""}`);
  }
  if(latestTests.length === 0){
    alerts.push("Nessun test fisico registrato");
  }
  if(load > 900){
    alerts.push("Carico recente alto");
  }

  return {
    stats: {
      ...matchTotals,
      avgRpe: rpeValues.length ? Math.round(rpeValues.reduce((sum, value) => sum + value, 0) / rpeValues.length) : 0,
      load,
      ...training,
    },
    latestTests,
    recentEvents: playerEvents
      .sort((a, b) => new Date(b.event.date) - new Date(a.event.date))
      .slice(0, 6),
    alerts,
  };
}
