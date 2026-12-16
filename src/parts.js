// The parts every app gives the pages umbrella gathers (Dec 8): Data health, Outbox and Viewer stats. One shape for
// every app, so each app's section reads the same, in the same words, and umbrella can sum them up across apps at the
// top of each page (the kit's <mammoth-shared-page>, which reads the summary each part answers with).
//
//   Data health   Sources (each load: its status, what it found, when), What the loads found (the most serious
//                 first), Nightly runs; the button Run the nightly now; anything only one app has, after those.
//                 Read answers { blocks: { sources, notes, runs, ... }, summary: { level, headline, refreshed, line,
//                 sources, loaded, errors, warnings } }.
//   Outbox        The outbox (When, What, To, Subject, How it went, Opened); Send me a test first among its buttons.
//                 Read answers { blocks: { outbox, ... }, summary: { sent, failed, held, last } } over seven days.
//   Viewer stats  Who uses the app over thirty days. Read answers { blocks: { people }, summary: { people: [{ email,
//                 name, last_seen }] } }, so umbrella can show who uses which app.
//
// The words are Mammoth build's (its Data health came first): a source is loaded, warnings, failed, skipped or never;
// a note is an error, a warning or a note; the data is current, late, failed or never.

export const LATE_HOURS = 30;          // a nightly older than this is late: each runs once a day at least
export const MAIL_DAYS = 7;             // what the outbox summary counts

export const SOURCE_TONE = { loaded: 'ok', warnings: 'late', failed: 'bad', skipped: '', never: 'late' };
export const NOTE_TONE = { error: 'bad', warning: 'late', note: '' };
export const LEVEL_TONE = { current: 'ok', late: 'late', failed: 'bad', never: 'late' };
export const LEVEL_SAID = { current: 'Current', late: 'Late', failed: 'A load failed', never: 'Never loaded' };
const RUN_TONE = { succeeded: 'ok', done: 'ok', failed: 'bad', stopped: 'bad', running: 'late', partial: 'late', skipped: '' };
const MAIL_TONE = { sent: 'ok', failed: 'bad', held: 'late', queued: 'late', pending: 'late', 'dry run': '' };
const NOTE_RANK = { error: 0, warning: 1, note: 2 };

const str = (v) => (v === null || v === undefined ? '' : String(v));
const iso = (v) => (v === null || v === undefined || v === '' ? null : new Date(v).toISOString());

/* ---------- Data health ---------- */

export const HEALTH_BLOCKS = Object.freeze([
  { key: 'sources', title: 'Sources', emptyText: 'Nothing loaded yet.',
    columns: [{ key: 'name', label: 'Source', width: '1.3fr', format: 'strong' }, { key: '_status', label: 'Status', width: '0.6fr', format: 'tag' },
      { key: 'said', label: 'What it found', width: '2fr', format: 'wrap', fit: 'wide' }, { key: 'at', label: 'Last loaded', width: '0.8fr', format: 'when', fit: 'mid' }] },
  { key: 'notes', title: 'What the loads found', emptyText: 'Nothing to look at.',
    columns: [{ key: '_severity', label: 'How serious', width: '0.6fr', format: 'tag' }, { key: 'title', label: 'What', width: '1.6fr', format: 'strong' }, { key: 'source', label: 'Source', width: '0.8fr', fit: 'wide' },
      { key: 'affected', label: 'Affected', width: '0.5fr', format: 'num', fit: 'mid' }, { key: 'detail', label: 'Detail', width: '2fr', format: 'wrap', fit: 'wide' }] },
  { key: 'runs', title: 'Nightly runs', emptyText: 'No nightly has run yet.',
    columns: [{ key: 'started_at', label: 'Started', width: '0.9fr', format: 'when' }, { key: '_run', label: 'Run', width: '0.7fr', fit: 'wide' }, { key: '_status', label: 'Status', width: '0.6fr', format: 'tag' },
      { key: '_steps', label: 'Steps', width: '3fr', format: 'wrap', fit: 'mid' }] },
]);

/**
 * An app's Data health part, described: the three tables, Run the nightly now, then its own extras.
 * @param {{ key?: string, lede: string, canEdit: boolean, nightly?: boolean, actions?: any[], blocks?: any[] }} o
 */
export function healthPage({ key = 'health', lede, canEdit, nightly = true, actions = [], blocks = [] }) {
  return {
    key, label: 'Data health', kind: 'board', canEdit, share: 'health', lede,
    actions: [...(nightly ? [{ key: 'nightly', label: 'Run the nightly now', enabled: canEdit, confirm: 'The nightly starts now, as it does each night.' }] : []), ...actions],
    blocks: [...HEALTH_BLOCKS, ...blocks],
  };
}

/** A load: { key, name, holds?, status, said?, at? } (status: loaded, warnings, failed, skipped, never). */
export const sourceRow = (s) => ({ ...s, id: s.key, name_sub: s.holds || '', _status: s.status, _status_tone: SOURCE_TONE[s.status] ?? '', at: iso(s.at), _warn: s.status === 'failed' });

/** Something the loads found: { key, severity, title, source, affected, detail, samples? }. */
export const noteRow = (n) => ({ ...n, id: n.key, _severity: n.severity, _severity_tone: NOTE_TONE[n.severity] ?? '', detail_sub: (n.samples || []).slice(0, 3).join(', '), _warn: n.severity === 'error' });

const stepsOf = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v.trim().startsWith('[')) { try { return JSON.parse(v); } catch { return []; } }
  return [];
};

/** A nightly run: { id, kind, as_of?, status, steps, started_at, finished_at? } as the apps' job_runs keep them. */
export const runRow = (r) => ({
  id: r.id, started_at: iso(r.started_at), finished_at: iso(r.finished_at), _run: r.as_of ? `for ${str(r.as_of).slice(0, 10)}` : str(r.kind), _run_sub: r.as_of ? str(r.kind) : '',
  _status: str(r.status), _status_tone: RUN_TONE[str(r.status)] ?? '', _warn: r.status === 'failed',
  _steps: stepsOf(r.steps).map((s) => `${s.step}: ${s.status}${s.detail ? `, ${s.detail}` : ''}`).join('\n'),
});

/**
 * The loads of an app whose nightly is its loads (core, leads): each step of the latest finished run a source, named
 * as the app names it. A step the app doesn't name is left out.
 * @param {any} run the latest finished run, or null
 * @param {Record<string, { name: string, holds?: string }>} named step -> what to call it
 */
export function stepSources(run, named) {
  const steps = stepsOf(run?.steps);
  return Object.entries(named).map(([step, n]) => {
    const s = steps.find((x) => x.step === step);
    if (!run || !s) return { key: step, name: n.name, holds: n.holds, status: run ? 'skipped' : 'never', said: run ? 'Not in the last nightly.' : 'No nightly has run yet.', at: null };
    const st = String(s.status);
    const status = st === 'failed' ? 'failed' : st === 'skipped' || st === 'stopped' ? 'skipped' : /warn/.test(st) ? 'warnings' : 'loaded';
    return { key: step, name: n.name, holds: n.holds, status, said: str(s.detail), at: run.finished_at || run.started_at };
  });
}

/** Where an app's data stands, from its runs (newest first), sources and notes. */
export function healthSummary({ runs = [], sources = [], notes = [], now = new Date(), lateHours = LATE_HOURS }) {
  const done = runs.find((r) => r.status !== 'running');
  const lastGood = runs.find((r) => r.status === 'succeeded' || r.status === 'done');
  const refreshed = lastGood ? iso(lastGood.finished_at || lastGood.started_at) : null;
  const failedSource = sources.some((s) => s.status === 'failed');
  let level;
  if (!done && !sources.some((s) => s.at)) level = 'never';
  else if ((done && done.status === 'failed') || failedSource) level = 'failed';
  else if (!refreshed || now.getTime() - Date.parse(refreshed) > lateHours * 3600_000) level = 'late';
  else level = 'current';
  const errors = notes.filter((n) => n.severity === 'error').length, warnings = notes.filter((n) => n.severity === 'warning').length;
  const loaded = sources.filter((s) => s.status === 'loaded' || s.status === 'warnings').length;
  const headline = { current: 'Data is current', late: 'Data is late', failed: 'A load failed', never: 'Nothing loaded yet' }[level];
  const parts = [`${loaded} of ${sources.length} source${sources.length === 1 ? '' : 's'} loaded`];
  if (errors || warnings) parts.push([errors ? `${errors} error${errors === 1 ? '' : 's'}` : '', warnings ? `${warnings} warning${warnings === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ') + ' to look at');
  return { level, headline, refreshed, last: done ? iso(done.finished_at || done.started_at) : null, lastStatus: done ? String(done.status) : null,
    line: `${parts.join('; ')}.`, sources: sources.length, loaded, errors, warnings };
}

/** A Data health read, in the one shape: the three tables and the summary; extra tables after. */
export function healthRead({ sources = [], notes = [], runs = [], now = new Date(), lateHours = LATE_HOURS, extra = {} }) {
  const sorted = notes.slice().sort((a, b) => (NOTE_RANK[a.severity] ?? 3) - (NOTE_RANK[b.severity] ?? 3) || (Number(b.affected) || 0) - (Number(a.affected) || 0));
  return {
    blocks: { sources: sources.map(sourceRow), notes: sorted.map(noteRow), runs: runs.map(runRow), ...extra },
    summary: healthSummary({ runs, sources, notes, now, lateHours }),
  };
}

/* ---------- Outbox ---------- */

export const OUTBOX_BLOCK = Object.freeze({
  key: 'outbox', title: 'The outbox', emptyText: 'Nothing sent yet.',
  columns: [{ key: 'created_at', label: 'When', width: '0.8fr', format: 'when' }, { key: '_type', label: 'What', width: '0.8fr', fit: 'wide' }, { key: '_to', label: 'To', width: '1.3fr', fit: 'mid' },
    { key: 'subject', label: 'Subject', width: '2fr', format: 'wrap', fit: 'wide' }, { key: '_status', label: 'How it went', width: '0.6fr', format: 'tag' }, { key: 'opened_at', label: 'Opened', width: '0.7fr', format: 'when', fit: 'wide' }],
});
export const TEST_ACTION = Object.freeze({ key: 'test', label: 'Send me a test' });

/**
 * An app's Outbox part, described: the outbox, Send me a test first, then its own buttons and tables.
 * @param {{ key?: string, lede: string, canEdit: boolean, test?: boolean, actions?: any[], blocks?: any[] }} o
 */
export function outboxPage({ key = 'outbox', lede, canEdit, test = true, actions = [], blocks = [] }) {
  return { key, label: 'Outbox', kind: 'board', canEdit, share: 'outbox', lede,
    actions: [...(test ? [{ ...TEST_ACTION, enabled: canEdit }] : []), ...actions], blocks: [{ ...OUTBOX_BLOCK }, ...blocks] };
}

/**
 * A message: { id, created_at, type (what it is, in words), to_email, to_name?, about? (what it was about, e.g. a
 * store), subject, status (sent, failed, held, queued, dry run), error?, opened_at? }.
 */
export const outboxRow = (m) => {
  const status = m.status === 'suppressed' ? 'dry run' : str(m.status);
  return { ...m, created_at: iso(m.created_at), opened_at: iso(m.opened_at), _type: str(m.type), _type_sub: str(m.about),
    _to: str(m.to_name || m.to_email), _to_sub: m.to_name ? str(m.to_email) : '', _status: status, _status_tone: MAIL_TONE[status] ?? '',
    subject_sub: m.error && status !== 'dry run' ? str(m.error) : '', _warn: status === 'failed' };
};

/** The last seven days of an outbox (the rows from outboxRow's input), counted. */
export function outboxSummary(rows, now = new Date()) {
  const since = now.getTime() - MAIL_DAYS * 86_400_000;
  const week = rows.filter((m) => m.created_at && Date.parse(m.created_at) >= since);
  const st = (m) => (m.status === 'suppressed' ? 'dry run' : str(m.status));
  const sent = rows.find((m) => st(m) === 'sent');
  return { days: MAIL_DAYS, sent: week.filter((m) => st(m) === 'sent').length, failed: week.filter((m) => st(m) === 'failed').length,
    held: week.filter((m) => ['held', 'queued', 'pending', 'dry run'].includes(st(m))).length, last: sent ? iso(sent.sent_at || sent.created_at) : null };
}

/** An Outbox read, in the one shape. */
export function outboxRead(rows, { now = new Date(), extra = {} } = {}) {
  return { blocks: { outbox: rows.map(outboxRow), ...extra }, summary: outboxSummary(rows, now) };
}

/* ---------- Viewer stats ---------- */

export const VIEWERS_BLOCK = Object.freeze({
  key: 'people', emptyText: 'No one yet.',
  columns: [{ key: 'name', label: 'Person', width: '1.1fr', format: 'person' }, { key: 'last_seen', label: 'Last seen', width: '0.9fr', format: 'when' }, { key: 'visits', label: 'Visits', width: '0.4fr', format: 'num', fit: 'mid' },
    { key: 'days', label: 'Days', width: '0.4fr', format: 'num', fit: 'wide' }, { key: '_time', label: 'Time', width: '0.5fr', fit: 'wide' }, { key: '_where', label: 'Where the time went', width: '1.6fr', fit: 'wide' },
    { key: '_changes', label: 'Changes', width: '0.35fr', format: 'num', fit: 'wide' }],
});

export function viewersPage({ key = 'viewers', app, canEdit }) {
  return { key, label: 'Viewer stats', kind: 'board', canEdit, share: 'viewers',
    lede: `Who uses ${app}, and how, over the last thirty days: when each person was last in, their visits and days, their time on each screen, and what they changed. Owners are left out.`,
    blocks: [{ ...VIEWERS_BLOCK }] };
}

export const timeSaid = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m` : `${Math.max(1, Math.round(s / 60))}m`);

const CHANGES_SHOWN = 12, DAY_MS = 86_400_000, TZ = 'America/Los_Angeles';
const ymdPT = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
// a person's last thirty days on the Pacific clock, oldest first: each day's time, visits and when the first began
export function viewerDays(byVisit, now = new Date()) {
  const days = [], at = new Map();
  for (let i = 29; i >= 0; i--) {
    const k = ymdPT(now.getTime() - i * DAY_MS);
    if (!at.has(k)) { at.set(k, days.length); days.push({ day: k, seconds: 0, visits: 0, first: null }); }
  }
  for (const v of byVisit || []) {
    const t = Date.parse(v.at), j = Number.isNaN(t) ? undefined : at.get(ymdPT(t));
    if (j === undefined) continue;
    const d = days[j];
    d.seconds += v.seconds || 0; d.visits += 1;
    if (!d.first || t < Date.parse(d.first)) d.first = iso(v.at);
  }
  return days.map((d) => ({ ...d, time: d.seconds ? timeSaid(d.seconds) : '' }));
}
const shareSaid = (x) => (x <= 0 ? '' : x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// what opens under a person (Dec 9, as build had it): what their visits come to; their days, a column a day; each
// screen, its share of their time, its time, opens, the time an open and when they last opened it; and, beside
// them, what they changed. The parts: { kind: 'sum' | 'days' | 'list' | (a table), side? } (app-settings.js, detailHtml).
function viewerDetail(p, sc, screen, now) {
  const parts = [];
  const vs = Array.isArray(p.by_visit) ? p.by_visit : null;
  if (vs && vs.length) {
    const long = Math.max(...vs.map((v) => v.seconds || 0)), all = vs.reduce((t, v) => t + (v.seconds || 0), 0);
    const inDays = new Set(vs.map((v) => ymdPT(Date.parse(v.at)))).size;
    parts.push({ kind: 'sum', text: [`${plural(vs.length, 'visit')} on ${plural(inDays, 'day')}`, all ? `${timeSaid(all / vs.length)} a visit on average` : '', long ? `longest visit ${timeSaid(long)}` : ''].filter(Boolean).join(' · ') });
  }
  if (vs) parts.push({ kind: 'days', title: 'Day by day', days: viewerDays(vs, now), empty: 'Not in on any of the last 30 days.' });
  const all = sc.reduce((t, [, v]) => t + v.seconds, 0);
  parts.push({ title: 'Screens', empty: 'No screen opened in the last 30 days.',
    columns: [{ key: 'screen', label: 'Screen' }, { key: 'share', label: 'Share of their time', format: 'share' }, { key: 'time', label: 'Time', format: 'num' },
      { key: 'opens', label: 'Opens', format: 'num' }, { key: 'per', label: 'Per open', format: 'num' }, { key: 'last', label: 'Last opened', format: 'moment' }],
    rows: sc.map(([k, v]) => ({ screen: screen[k] ?? k, share: all ? v.seconds / all : 0, share_said: shareSaid(all ? v.seconds / all : 0), time: timeSaid(v.seconds),
      opens: v.opens ?? '', per: v.opens ? timeSaid(v.seconds / v.opens) : '', last: iso(v.last_opened) })) });
  const ch = (p.changes?.latest || []).slice(0, CHANGES_SHOWN), total = p.changes?.total ?? 0;
  parts.push({ kind: 'list', side: true, title: 'What they changed', empty: 'Nothing in the last 30 days.',
    lines: ch.map((c) => ({ at: iso(c.at), what: c.what ?? c.kind ?? '' })),
    more: total > ch.length ? `and ${total - ch.length} more` : '' });
  return parts;
}

/**
 * A Viewer stats read, from the viewer stats every app keeps: people [{ id, email, name, role, active, last_seen,
 * visits, days, seconds, screens: { key: { opens, seconds, last_opened } }, by_visit?: [{ at, seconds }],
 * changes: { total, latest: [{ at, what }] } }], newest first. Each row's _detail is what opens under it.
 * @param {any[]} people
 * @param {{ screen?: Record<string, string>, role?: Record<string, string>, now?: Date }} said screens' and roles' names (now: for the days)
 */
export function viewersRead(people, { screen = {}, role = {}, now = new Date() } = {}) {
  const ps = people.filter((p) => p.active || p.visits).sort((a, b) => str(b.last_seen).localeCompare(str(a.last_seen)) || str(a.name).localeCompare(str(b.name)));
  const rows = ps.map((p) => {
    const sc = Object.entries(p.screens || {}).filter(([, v]) => v && v.seconds > 0).sort((a, b) => b[1].seconds - a[1].seconds);
    return { id: p.id, email: p.email || null, name: p.name, last_seen: iso(p.last_seen), visits: p.visits, days: p.days,
      name_sub: `${role[p.role] ?? p.role ?? ''}${p.active === false ? ', switched off' : ''}`, _time: p.seconds ? timeSaid(p.seconds) : '',
      _changes: p.changes?.total ?? 0, _where: sc.slice(0, 3).map(([k, v]) => `${screen[k] ?? k} ${Math.round((v.seconds / p.seconds) * 100)}%`).join(' · '),
      _detail: viewerDetail(p, sc, screen, now) };
  });
  // the summary carries each person's numbers too: umbrella's table opens a person onto every app's
  return { blocks: { people: rows }, summary: { people: rows.filter((r) => r.email).map((r) => ({ email: String(r.email).toLowerCase(), name: r.name, last_seen: r.last_seen,
    visits: r.visits, days: r.days, time: r._time, where: r._where, changes: r._changes })) } };
}
