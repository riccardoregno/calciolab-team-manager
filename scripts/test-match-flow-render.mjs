import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';
import { withRosterContext } from '../src/utils/rosterNavigation.js';
const server = await createServer({cacheDir:'node_modules/.vite-render-tests',server:{middlewareMode:true,hmr:false},appType:'custom'});
try {
  const { I18nProvider } = await server.ssrLoadModule('/src/i18n/I18nProvider.jsx');
  const { PermissionContext } = await server.ssrLoadModule('/src/components/auth/permissionContext.js');
  const { default: MatchLive } = await server.ssrLoadModule('/src/pages/MatchLive.jsx');
  const { default: MatchMinutesProposal } = await server.ssrLoadModule('/src/components/match/MatchMinutesProposal.jsx');
  const { default: PostMatch } = await server.ssrLoadModule('/src/pages/PostMatch.jsx');
  const { default: CoachAnalysisDashboard } = await server.ssrLoadModule('/src/components/dashboard/CoachAnalysisDashboard.jsx');
  const { default: MatchCompletion } = await server.ssrLoadModule('/src/pages/MatchCompletion.jsx');
  const { default: SessionAttendance } = await server.ssrLoadModule('/src/pages/SessionAttendance.jsx');
  const { default: WeeklyRoster } = await server.ssrLoadModule('/src/components/statistics/WeeklyRoster.jsx');
  const { default: NextTrainingCard } = await server.ssrLoadModule('/src/components/dashboard/NextTrainingCard.jsx');
  const { default: Trainings } = await server.ssrLoadModule('/src/pages/Trainings.jsx');
  const { PlayerProfileTab } = await server.ssrLoadModule('/src/components/players/PlayerDetailSections.jsx');
  const { default: Calendar } = await server.ssrLoadModule('/src/pages/Calendar.jsx');
  const { default: AttendanceSyncConflicts } = await server.ssrLoadModule('/src/components/ui/AttendanceSyncConflicts.jsx');
  const { default: SaveStatus } = await server.ssrLoadModule('/src/components/ui/SaveStatus.jsx');
  const { default: Dashboard } = await server.ssrLoadModule('/src/pages/Dashboard.jsx');
  const { default: SeasonWorkspaceBar } = await server.ssrLoadModule('/src/components/layout/SeasonWorkspaceBar.jsx');
  const { auditSeasonData, getSeasonSessionReviewPath } = await server.ssrLoadModule('/src/utils/seasons.js');
  const { CoachTab } = await server.ssrLoadModule('/src/components/settings/CoachTab.jsx');
  const { getAgendaDateKey } = await server.ssrLoadModule('/src/utils/coachAgenda.js');
  const h = React.createElement;
  const profilePlayer = { id: 'profile', name: 'Giocatore QA', role: 'Mediano' };
  const tacticalRoles = ['holdingMidfielder', 'deepPlaymaker'];
  const renderProfile = ({ player = profilePlayer, form = player, editing = false } = {}) =>
    renderToStaticMarkup(h(I18nProvider, null, h(PlayerProfileTab, { player, form, editing, onFieldChange() {} })));
  assert.match(renderProfile(), /Nessun compito tattico assegnato/);
  const tacticalEditor = renderProfile({ editing: true, form: { ...profilePlayer, tacticalRoles } });
  assert.match(tacticalEditor, /<optgroup label="Difensori"><option value="Difensore">Difensore<\/option>/,
    'A player with a different role can select the generic defender role from the profile');
  assert.match(tacticalEditor, /<input type="checkbox" checked=""\/>Mediano di schermo/);
  assert.match(tacticalEditor, /<input type="checkbox" checked=""\/>Regista basso/);
  assert.match(tacticalEditor, /<input type="checkbox"\/>Falso nove/);
  assert.match(tacticalEditor, /<optgroup label="Attaccanti"><option value="Attaccante">Attaccante<\/option>/);
  const tacticalProfile = renderProfile({ player: { ...profilePlayer, tacticalRoles } });
  assert.match(tacticalProfile, /<li>Mediano di schermo<\/li><li>Regista basso<\/li>/);
  assert.doesNotMatch(tacticalProfile, /type="checkbox"/);
  const conflictBase={id:'conflict',title:'Seduta fittizia',attendance:{one:{status:'Presente'}}};
  const conflictLocal={...conflictBase,attendance:{one:{status:'Assente'}}};
  const conflictOnline={...conflictBase,attendance:{one:{status:'Parziale',partialMinutes:20,rpe:5}},_updatedAt:'online-version'};
  const conflictPanel=renderToStaticMarkup(h(I18nProvider,null,h(AttendanceSyncConflicts,{
    conflicts:[{id:'conflict',baseline:conflictBase,local:conflictLocal,online:conflictOnline}],sessions:[conflictLocal],players:[{id:'one',name:'Giocatore QA'}],onResolve(){},
  })));
  assert.match(conflictPanel,/Presenze da confrontare/);
  assert.match(conflictPanel,/Giocatore QA/);
  assert.match(conflictPanel,/Sul mio dispositivo/);
  assert.match(conflictPanel,/Ultima versione online verificata/);
  assert.match(conflictPanel,/Parziale · 20 min · RPE 5/);
  assert.match(conflictPanel,/<button[^>]*disabled[^>]*>Salva le scelte<\/button>/,'A conflicting state requires an explicit choice before saving');
  const conflictStatus=renderToStaticMarkup(h(I18nProvider,null,h(SaveStatus,{source:'partial',error:'conflict',hasAttendanceConflict:true,onReviewConflicts(){},onRetry(){}})));
  assert.match(conflictStatus,/Presenze da confrontare/);
  assert.match(conflictStatus,/Confronta presenze/);
  assert.doesNotMatch(conflictStatus,/Sincronizza ora/,'Conflicts need a choice, not an indistinguishable network retry');
  const players = Array.from({length:14},(_,i)=>({id:String(i+1),name:'Fittizio '+(i+1)}));
  const match = {id:'fixture',date:'2026-11-14',opponent:'QA',lineup:{starterIds:players.slice(0,11).map(p=>p.id),calledUpIds:players.map(p=>p.id)}};
  const render = canManage => renderToStaticMarkup(h(I18nProvider,null,h(PermissionContext.Provider,{value:{canManage}},
    h(MemoryRouter,{initialEntries:['/match-live/fixture']},h(Routes,null,h(Route,{path:'/match-live/:id',element:h(MatchLive,{matches:[match],players,setMatches(){}})}))))));
  const manager=render(true), reader=render(false);
  assert.match(manager,/\+ Sostituzione/);
  assert.match(manager,/match-completion\/fixture/);
  assert.match(manager,/aria-current="page"[^>]*>[\s\S]*?Cambi/);
  assert.doesNotMatch(reader,/\+ Sostituzione|>\+ Evento<|Elimina evento/);
  const proposal = valid => renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,null,h(MatchMinutesProposal,{
    matchId:'fixture',analysis:{valid,issues:valid?[]:[{code:'invalidStarters'}]},duration:'90',
    hasTargets:false,canManage:true,onDuration(){},onApply(){},
  }))));
  assert.doesNotMatch(proposal(false),/Tutti i minuti sono già registrati/, 'A match without starters is not complete');
  assert.match(proposal(false),/Servono 11 titolari/);
  assert.match(proposal(true),/Tutti i minuti sono già registrati/);
  const report=renderToStaticMarkup(h(I18nProvider,null,h(PermissionContext.Provider,{value:{canManage:false}},
    h(MemoryRouter,{initialEntries:['/post-match/fixture']},h(Routes,null,h(Route,{path:'/post-match/:id',element:h(PostMatch,{matches:[match],players,setMatches(){},setStaffTasks(){}})}))))));
  assert.match(report,/<fieldset[^>]*disabled/,'Post-match editors honor read-only access');
  assert.doesNotMatch(report,/Modifiche salvate automaticamente/,'No timer-based saved claim');
  assert.doesNotMatch(report,/>Crea attivit|>Crea seduta/,'Read-only users cannot create training or staff tasks');
  assert.match(report,/Riepilogo del tabellino/);
  const missingScore={...match,result:'',location:'Casa',lineup:{formationPlans:{firstHalf:{slots:{0:'1'}}}},attendance:{'1':{minutes:0}}};
  const overview=props=>renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,null,h(CoachAnalysisDashboard,{
    matches:[missingScore],players,rows:[],now:new Date(2026,10,16,12),...props,
  }))));
  const resultTask=overview({});
  assert.match(resultTask,/Completa tabellino/,'Home exposes missing result even with no missing minutes');
  assert.match(resultTask,/Risultato da inserire/);
  assert.doesNotMatch(resultTask,/Formazione da registrare/,'Saved field is not advertised as missing formation');
  assert.match(overview({statsError:true}),/Risultato da inserire/,'A failed minute read does not hide the actionable result');
  assert.doesNotMatch(overview({canManage:false}),/Completa tabellino/,'Read-only users do not receive an editing task');
  const pendingSessions=Array.from({length:4},(_,index)=>({id:'pending-'+index,title:'Seduta arretrata '+index,date:'2026-11-'+(15-index),type:'Allenamento',completed:true,attendance:{'1':{status:'Da confermare'}}}));
  const pendingOverview=overview({sessions:pendingSessions});
  assert.match(pendingOverview,/4 sedute da completare/,'Home counts every pending session, not just the first');
  assert.match(pendingOverview,/4 stati individuali da confermare/,'Status total counts the pending records across sessions');
  assert.match(pendingOverview,/1 gara da completare/);
  const multipleMissing=overview({matches:[{...missingScore,lineup:{calledUpIds:['1','2']},attendance:{}}]});
  assert.match(multipleMissing,/1 gara da completare/,'A match with missing result, formation and minutes counts once');
  assert.match(multipleMissing,/Formazione da registrare/);
  assert.match(multipleMissing,/2 minutaggi da completare/);
  assert.match(pendingOverview,/Mostra altre 2 attività/,'The preview discloses the remaining tasks');
  assert.match(pendingOverview,/href="\/attendance-register"/,'Register remains available while specific tasks are pending');
  assert.match(overview({matches:[],statsLoading:true}),/Verifica delle gare in corso/);
  assert.doesNotMatch(overview({matches:[],statsLoading:true}),/Nessun arretrato rilevato/,'Pending minutes are not presented as all complete');
  assert.match(overview({matches:[],statsError:true}),/Gare da verificare/);
  assert.doesNotMatch(overview({matches:[],statsError:true}),/Nessun arretrato rilevato/,'A failed read is not a confirmed zero');
  assert.match(overview({matches:[],sessions:[]}),/Nessun arretrato rilevato in questo periodo/);
  assert.doesNotMatch(overview({loading:true}),/0 sedute da completare/,'Loading data is not a confirmed zero');
  const completion=renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,{initialEntries:['/match-completion/fixture']},h(Routes,null,h(Route,{path:'/match-completion/:id',element:h(MatchCompletion,{matches:[missingScore],players,setMatches(){}})})))));
  assert.match(completion,/1\/11/,'Formation tab counts the saved first-half field');
  assert.match(completion,/value="quadro"/,'Save and open overview submits the same validated form');
  assert.match(completion,/Salva e apri il Quadro/);
  assert.match(completion,/rosterWeek=2026-11-09/,'Sunday match links to its actual week');
  const calendarRegister=renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,{initialEntries:['/session-attendance/past']},h(Routes,null,h(Route,{path:'/session-attendance/:id',element:h(SessionAttendance,{sessions:[{id:'past',date:'2020-01-01',completed:true}],players,setSessions(){}})})))));
  assert.match(calendarRegister,/Registra solo le eccezioni/);
  assert.doesNotMatch(calendarRegister,/Conferma presenze mancanti/,'Past calendar sessions must not ask for redundant confirmation');
  const focusedRegister = (playerId, canManage = true, status = null) => renderToStaticMarkup(h(I18nProvider,null,h(PermissionContext.Provider,{value:{canManage}},h(MemoryRouter,{initialEntries:[{pathname:'/session-attendance/past',search:'?player='+playerId,state:{rosterReturn:'/statistics?roster=1&rosterView=4'}}]},h(Routes,null,h(Route,{path:'/session-attendance/:id',element:h(SessionAttendance,{sessions:[{id:'past',date:'2020-01-01',completed:true,attendance:status?{'12':{status}}:{}}],players,setSessions(){}})}))))));
  const focused = focusedRegister('12');
  assert.equal((focused.match(/class="attendance-player-card"/g)||[]).length, 1, 'Quadro opens one player rather than requiring another search');
  assert.match(focused,/Presenze di Fittizio 12/);
  assert.match(focused,/Mostra tutti/);
  assert.match(focused,/Torna al Quadro/);
  assert.match(focused,/Prima squadra · 14/, 'Filtering must not change the whole-session roster count');
  assert.match(focused,/class="attendance-status-controls no-mobile-override"/,'Keep quick attendance actions in two columns under the shared mobile grid override');
  assert.match(focusedRegister('unknown'),/Il giocatore non fa parte della rosa/);
  assert.doesNotMatch(focusedRegister('12',false),/<button[^>]*aria-pressed="true"(?![^>]*disabled)/, 'Player focus cannot grant editing rights');
  const otherStates = ['Parziale','Infortunato','Recupero','Permesso','Squalificato','Da confermare'];
  for (const status of otherStates) {
    const html = focusedRegister('12',true,status);
    assert.match(html,/<select[^>]*aria-label="Altri stati per Fittizio 12"/);
    assert.ok(html.includes(`<option value="${status}" selected="">`), `Saved ${status} remains selected in the compact control`);
    for (const available of otherStates) assert.ok(html.includes(`<option value="${available}"`), `The control must keep ${available} available`);
  }
  assert.match(focusedRegister('12',false,'Da confermare'),/<select(?=[^>]*aria-label="Altri stati per Fittizio 12")(?=[^>]*disabled)[^>]*>/,'Read-only staff cannot change status through the selector');
  assert.match(focusedRegister('12',true,'Assente'),/<button(?=[^>]*aria-pressed="true")[^>]*>Assente<\/button>/);
  assert.match(focusedRegister('12',true,'Presente'),/<button(?=[^>]*aria-pressed="true")[^>]*>Presente<\/button>/);
  const rosterLink = renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,{initialEntries:['/statistics?roster=1&rosterView=4&rosterWeek=2020-01-06&rosterSort=minutes']},h(WeeklyRoster,{
    events:[{id:'session / qa',type:'Allenamento',date:'2020-01-07',completed:true}],players:[{id:'player / qa',name:'Omonimo QA'}],rows:[],standalone:true,
  }))));
  const correctionLink=rosterLink.match(/href="(\/session-attendance\/[^"]+)"/)[1].replaceAll('&amp;','&');
  const correctionParams=new URLSearchParams(correctionLink.slice(correctionLink.indexOf('?')));
  assert.match(correctionLink,/^\/session-attendance\/session%20%2F%20qa\?/);
  assert.equal(correctionParams.get('player'),'player / qa','Event links carry the exact player identity with encoded IDs');
  assert.equal(correctionParams.get('rosterReturn'),'/statistics?roster=1&rosterView=4&rosterWeek=2020-01-06&rosterSort=minutes','Copied links carry period and sorting without history state');
  const queryContext='/statistics?roster=1&rosterView=4&rosterWeek=2020-01-06&rosterPending=1&rosterSort=minutes';
  const copiedAttendance=withRosterContext('/session-attendance/past',{playerId:'12',rosterReturn:queryContext});
  const copiedRegister=renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,{initialEntries:[copiedAttendance]},h(Routes,null,h(Route,{path:'/session-attendance/:id',element:h(SessionAttendance,{sessions:[{id:'past',date:'2020-01-07',completed:true}],players,setSessions(){}})})))));
  assert.match(copiedRegister,/Torna al Quadro/,'Directly opening the URL keeps the correct return action');
  assert.match(copiedRegister,/Presenze di Fittizio 12/);
  assert.doesNotMatch(copiedRegister,/Quadro di questa settimana/,'The original four-week context replaces the generic current-week shortcut');
  const copiedMatch=renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,{initialEntries:[withRosterContext('/match-completion/fixture',{playerId:'12',rosterReturn:queryContext})]},h(Routes,null,h(Route,{path:'/match-completion/:id',element:h(MatchCompletion,{matches:[missingScore],players,setMatches(){}})})))));
  assert.ok(copiedMatch.includes('href="'+queryContext.replaceAll('&','&amp;')+'"'),'A match correction also returns to the copied four-week context');
  assert.match(copiedMatch,/Torna al Quadro della rosa/);
  assert.match(copiedMatch,/aria-label="Minuti di Fittizio 12"[^>]*autofocus/,'The selected player is focused from the copied match URL');
  const weeklySort = renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,{initialEntries:['/statistics?roster=1&rosterWeek=2020-01-06&rosterSort=minutes']},h(WeeklyRoster,{events:[],players,rows:[],standalone:true}))));
  assert.doesNotMatch(weeklySort,/Minuti di gara crescenti/, 'Weekly view cannot advertise a four-week-only sorting rule as active');
  assert.match(resultTask,/href="\/statistics\?roster=1&amp;rosterView=4&amp;rosterSort=continuity"/, 'Home links directly to the four-week attendance/minute comparison');
  const comparisonPlayers = [{id:'few',name:'Poche presenze'},{id:'many',name:'Molte presenze'},{id:'unknown',name:'Minutaggio incompleto'}];
  const comparisonEvents = [1,2,3,4].map(day => ({id:'s'+day,type:'Allenamento',date:'2020-01-'+String(day+6).padStart(2,'0'),completed:true,attendance:{few:{status:day===1?'Presente':'Assente'}}}));
  comparisonEvents.push({id:'game',type:'Partita',date:'2020-01-11',result:'1-0',convocazione:{published:true,playerIds:['few','many','unknown']},attendance:{few:{minutes:5},many:{minutes:5}}});
  const continuityView = props => renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,{initialEntries:['/statistics?roster=1&rosterView=4&rosterWeek=2020-01-06&rosterSort=continuity']},h(WeeklyRoster,{events:comparisonEvents,players:comparisonPlayers,rows:[],standalone:true,...props}))));
  const compared = continuityView({});
  assert.ok(compared.indexOf('<h3 style="margin:0 0 8px;overflow-wrap:anywhere">Molte presenze') < compared.indexOf('<h3 style="margin:0 0 8px;overflow-wrap:anywhere">Poche presenze'), 'More consistent attendance comes first at the same playing time');
  assert.match(compared,/Presenze e minutaggi completi/);
  assert.match(compared,/Dati da completare o verificare/);
  assert.match(compared,/Minutaggio sconosciuto/);
  assert.match(compared,/4\/4 presenze/);
  assert.match(compared,/1\/4 presenze/);
  assert.match(compared, /<button(?![^>]* disabled)[^>]*>Esporta CSV<\/button>/);
  assert.match(continuityView({ loading: true }), /<button(?=[^>]* disabled)[^>]*>Esporta CSV<\/button>/);
  assert.match(continuityView({ players: [] }), /<button(?=[^>]* disabled)[^>]*>Esporta CSV<\/button>/);
  assert.match(continuityView({ statsError: new Error('offline') }), /<button(?![^>]* disabled)[^>]*>Esporta CSV<\/button>/);
  assert.doesNotMatch(continuityView({events:comparisonEvents.filter(e=>e.type!=='Partita')}),/>Presenze e minutaggi completi</, 'A period without games must not be presented as a usable minute comparison');
  const nextSession = props => renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,null,h(NextTrainingCard,props))));
  const futureSession = {id:'qa / next',date:'2026-11-18T00:00:00',title:'Seduta QA con cognome lungo',start_time:'19:30:00',sessionBlocks:[{duration:15},{duration:20}]};
  const nextManager = nextSession({session:futureSession,canManage:true});
  assert.match(nextManager,/Seduta QA con cognome lungo/);
  assert.match(nextManager,/datetime="2026-11-18T19:30"/i);
  assert.match(nextManager,/35 min previsti/);
  assert.match(nextManager,/Apri piano della seduta/);
  assert.match(nextManager,/href="\/session-attendance\/qa%20%2F%20next"/);
  assert.doesNotMatch(nextManager,/da confermare|presenti/, 'A future session must not advertise confirmed attendance or a backlog');
  const nextReader = nextSession({session:futureSession,canManage:false});
  assert.doesNotMatch(nextReader,/Apri piano della seduta/);
  assert.match(nextReader,/Apri presenze della seduta/);
  assert.match(nextSession({canManage:true}),/Crea seduta/);
  assert.doesNotMatch(nextSession({canManage:false}),/Crea seduta/);
  assert.match(nextSession({session:{...futureSession,start_time:'',sessionBlocks:[]}}),/Orario da definire/);
  assert.match(nextSession({session:{...futureSession,start_time:'',sessionBlocks:[]}}),/Durata da definire/);
  assert.doesNotMatch(nextSession({loading:true,canManage:true}),/Nessuna seduta in programma|Crea seduta/,'Loading does not suggest that the calendar is empty');
  const timeDraft = {id:'time-qa',title:'Orario QA',date:'2099-01-01',start_time:'9:05:00',plannedDuration:75};
  const renderTrainingTime = canManage => renderToStaticMarkup(h(I18nProvider,null,h(PermissionContext.Provider,{value:{canManage}},h(MemoryRouter,{initialEntries:[{pathname:'/trainings',state:{draftTraining:timeDraft}}]},h(Trainings,{players:[],sessions:[timeDraft],exercises:[],setSessions(){},setExercises(){}})))));
  assert.match(renderTrainingTime(true),/<input(?=[^>]*type="time")(?=[^>]*value="09:05")[^>]*>/,'The editor preloads a legacy time in its native optional time input');
  assert.match(renderTrainingTime(true),/Facoltativo: lascia vuoto/);
  const compactEditor = renderTrainingTime(true);
  assert.match(compactEditor,/class="print-area screen-hidden-print-area"/,'The printable sheet stays available to print CSS without occupying the screen');
  assert.match(compactEditor,/<button(?=[^>]*aria-expanded="false")(?=[^>]*aria-controls="training-editor-summary")[^>]*>/);
  assert.match(compactEditor,/<div id="training-editor-summary" hidden="">/);
  assert.match(compactEditor,/>Scarica PDF</);
  const timeReader = renderTrainingTime(false);
  assert.doesNotMatch(timeReader,/<input[^>]*type="time"/,'Read-only users do not get the time editor');
  assert.match(timeReader,/09:05/,'The read-only archive displays legacy times with the same normalization');
  const timeAttendance=renderToStaticMarkup(h(I18nProvider,null,h(MemoryRouter,{initialEntries:['/session-attendance/time-qa']},h(Routes,null,h(Route,{path:'/session-attendance/:id',element:h(SessionAttendance,{sessions:[timeDraft],players:[],setSessions(){}})})))));
  assert.match(timeAttendance,/09:05/);
  assert.match(timeAttendance,/75 min/,'Attendance displays the same planned duration as Home and the archive');
  const trainingSides = (moved) => {
    const draftTraining = {
      ...timeDraft, teamSize: 4, numTeams: 2,
      teamAssignments: { goalkeeper: 0, defender: moved ? 1 : 0, forward: 1 },
      teamFormations: { 0: { formation: "2-1", slots: {0: "goalkeeper",1: "defender"} } },
    };
    const demoPlayers = [
      { id:"goalkeeper", name:"Luca Fittizio", role:"Portiere" },
      { id:"defender", name:"Marco Difensore", role:"Difensore Centrale" },
      { id:"forward", name:"André Attaccante", role:"Centravanti" },
    ];
    return renderToStaticMarkup(h(I18nProvider, null, h(PermissionContext.Provider, {value:{canManage:true}},
      h(MemoryRouter, {initialEntries:[{pathname:"/trainings",state:{draftTraining}}]},
        h(Trainings,{players:demoPlayers,sessions:[],exercises:[],setSessions(){},setExercises(){}}))
    )));
  };
  assert.match(trainingSides(false), /aria-label="Sposta Marco Difensore in un’altra squadra"/);
  assert.match(trainingSides(false), /<title>Difensore · Difensore Centrale<\/title>/);
  assert.doesNotMatch(trainingSides(true), /<title>Difensore · Difensore Centrale<\/title>/);
  const calendarDate = getAgendaDateKey(new Date());
  const calendarEvents = [
    { id: "seduta / oggi", type: "Allenamento", title: "Seduta demo", date: calendarDate },
    { id: "gara-futura", type: "Partita", opponent: "Ospite demo", date: calendarDate },
    { id: "gara-finita", type: "Partita", opponent: "Ospite giocata", result: "2-1", date: calendarDate },
    { id: "altro", type: "Altro", title: "Riunione", date: calendarDate },
  ];
  const calendarMarkup = (view, canOpenDetails = true) => renderToStaticMarkup(h(I18nProvider, null,
    h(MemoryRouter, {initialEntries: ["/calendar?view=" + view]}, h(Calendar, {
      events: calendarEvents, players: [], canOpenDetails,
    }))
  ));
  for (const view of ["week", "month"]) {
    const calendar = calendarMarkup(view);
    assert.match(calendar,/href="\/session-attendance\/seduta%20%2F%20oggi"/);
    assert.match(calendar,/href="\/match-day\/gara-futura"/);
    assert.match(calendar,/href="\/post-match\/gara-finita"/);
    assert.doesNotMatch(calendar,/href="[^"]*\/altro"/);
    assert.doesNotMatch(calendarMarkup(view, false),/href="\/(session-attendance|match-day|post-match)\//);
  }

  const recentTraining = {
    id: 'dashboard-rpe',
    date: getAgendaDateKey(new Date()),
    title: 'Seduta con RPE',
    type: 'Allenamento',
    time: '18:30',
    attendance: { '12': { status: 'Presente', rpe: 6 } },
  };
  const renderDashboard = (dashboardWidgets, userRole = 'headCoach', sessions = [recentTraining]) => renderToStaticMarkup(h(I18nProvider, null, h(MemoryRouter, null,
    h(Dashboard, { players, sessions, appSettings: { experienceMode: 'advanced', workspaceProfile: { userRole }, dashboardWidgets } }),
  )));
  const dashboardWithLoad = renderDashboard({ rosterStatus: false });
  assert.match(dashboardWithLoad, /RPE medio della squadra per seduta/);
  assert.match(dashboardWithLoad, /role="img" aria-label="Seduta con RPE, .*18:30\. RPE medio 6\. Rilevazioni \(1\)\."/);
  assert.doesNotMatch(renderDashboard({ weeklyLoad: false }), /RPE medio della squadra per seduta/);
  assert.doesNotMatch(renderDashboard({}, 'director'), /RPE medio della squadra per seduta/);
  assert.doesNotMatch(renderDashboard({}, 'headCoach', []), /RPE medio della squadra per seduta/);
  const renderCoachSettings = dashboardWidgets => renderToStaticMarkup(h(I18nProvider, null, h(CoachTab, {
    appSettings: { dashboardWidgets }, setAppSettings() {}, setConfirmState() {}, showToast() {},
  })));
  assert.match(renderCoachSettings({ rosterStatus: false }), /Carico settimanale<\/span><input[^>]*checked/);
  assert.doesNotMatch(renderCoachSettings({ weeklyLoad: false }), /Carico settimanale<\/span><input[^>]*checked/);

  const auditSeason = { id: 'qa-season', name: '2020/21', start_date: '2020-07-01', end_date: '2021-06-30' };
  const flaggedSession = {
    id: 'seduta / 7', title: 'Seduta con ex giocatore', date: '2020-08-10', completed: true,
    attendance: { '12': { status: 'Assente' }, 'vecchio-id': { status: 'Presente' } },
    convocazione: { playerIds: ['vecchio-id'] },
  };
  const badDate = { ...flaggedSession, id: 'data / invalida', title: 'Seduta con data errata', date: '2020-02-30' };
  const auditSessions = [flaggedSession, badDate];
  const seasonAudit = auditSeasonData({ sessions: auditSessions, seasons: [auditSeason] });
  const auditList = (audit) => renderToStaticMarkup(h(I18nProvider, null, h(MemoryRouter, null, h(SeasonWorkspaceBar, {
    model: { enabled: true, teamId: 'qa-team', seasons: [auditSeason], season: auditSeason, audit },
    role: 'owner',
  }))));
  assert.match(auditList(seasonAudit), /href="\/session-attendance\/data%20%2F%20invalida\?review=season"[^>]*>Seduta con data errata<\/a>/);
  assert.doesNotMatch(auditList(seasonAudit), /Seduta con ex giocatore/);
  assert.doesNotMatch(auditList(auditSeasonData({ sessions: [flaggedSession], seasons: [auditSeason] })), /class="season-audit"/);
  const auditedAttendance = (path, props) => renderToStaticMarkup(h(I18nProvider, null,
    h(MemoryRouter, { initialEntries: [path] }, h(Routes, null,
      h(Route, { path: '/session-attendance/:id', element: h(SessionAttendance, {
        players, sessions: [flaggedSession], seasonAudit, auditSessions, setSessions() {}, ...props,
      }) }),
    )),
  ));
  const flaggedPath = getSeasonSessionReviewPath(flaggedSession.id);
  const inSeason = auditedAttendance(flaggedPath);
  assert.match(inSeason, /Presenze — Seduta con ex giocatore/);
  assert.doesNotMatch(inSeason, /id="session-review-title"|vecchio-id/);
  assert.match(inSeason, /Fittizio 12/, 'Current-season sessions retain the regular attendance view');
  assert.doesNotMatch(auditedAttendance(flaggedPath.split('?')[0]), /id="session-review-title"/);
  const unassigned = auditedAttendance(getSeasonSessionReviewPath(badDate.id));
  assert.match(unassigned, /Presenze — Seduta con data errata/);
  assert.match(unassigned, /id="session-review-title"[^>]*>Dati da verificare/);
  assert.match(unassigned, /Data mancante o non standard/);
  assert.match(unassigned, /<dt>Data registrata<\/dt><dd>2020-02-30/);
  assert.match(unassigned, /Dettaglio consultabile in sola lettura/);
  assert.doesNotMatch(unassigned, /vecchio-id/);
  assert.doesNotMatch(unassigned, /Fittizio 12/, 'Unassigned source data do not project the current roster');
  assert.match(auditedAttendance(flaggedPath, { sessions: [], seasonAudit: [], auditSessions: [], auditLoading: true }), /role="status"/);

  console.log('Match flow rendering: linked stages, active substitutions and read-only controls passed');
} finally { await server.close(); }
