// The parts every app gives the gathered pages (src/parts.js): one shape, and the summary umbrella reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { healthPage, healthRead, outboxPage, outboxRead, stepSources, viewersRead } from '../src/parts.js';

const NOW = new Date('2026-12-08T20:00:00Z');

test('Data health: the same three tables and Run the nightly now, extras after', () => {
  const p = healthPage({ key: 'sync', lede: 'x', canEdit: true, actions: [{ key: 'sheet', label: 'Sheet' }], blocks: [{ key: 'audits' }] });
  assert.equal(p.label, 'Data health');
  assert.equal(p.share, 'health');
  assert.deepEqual(p.actions.map((a) => a.key), ['nightly', 'sheet']);
  assert.deepEqual(p.blocks.map((b) => b.key), ['sources', 'notes', 'runs', 'audits']);
});

test('Data health: the nightly’s steps as sources, and where the data stands', () => {
  const run = { id: 'r1', kind: 'nightly', as_of: '2026-12-08', status: 'succeeded', started_at: '2026-12-08T13:00:00Z', finished_at: '2026-12-08T13:05:00Z',
    steps: [{ step: 'copy', status: 'done', detail: '9 tables' }, { step: 'sync', status: 'failed', detail: 'boom' }, { step: 'clocks', status: 'stopped' }] };
  const src = stepSources(run, { copy: { name: 'GOLD' }, sync: { name: 'Leads' }, clocks: { name: 'Clocks' }, sheet: { name: 'Sheet' } });
  assert.deepEqual(src.map((s) => s.status), ['loaded', 'failed', 'skipped', 'skipped']);
  const r = healthRead({ runs: [run], sources: src, notes: [{ key: 'a', severity: 'note', title: 'A', source: 's', affected: 1, detail: '' }, { key: 'b', severity: 'error', title: 'B', source: 's', affected: 2, detail: '' }], now: NOW });
  assert.deepEqual(r.blocks.notes.map((n) => n.key), ['b', 'a'], 'the most serious first');
  assert.equal(r.summary.level, 'failed', 'a failed load fails it');
  assert.equal(r.summary.errors, 1);
  assert.equal(r.blocks.runs[0]._status_tone, 'ok');
  const ok = healthRead({ runs: [run], sources: src.filter((s) => s.status === 'loaded'), now: NOW });
  assert.equal(ok.summary.level, 'current');
  assert.equal(healthRead({ runs: [run], sources: [], now: new Date('2026-12-10T20:00:00Z') }).summary.level, 'late');
  assert.equal(healthRead({}).summary.level, 'never');
});

test('Outbox: the one table, Send me a test first, and seven days counted', () => {
  assert.deepEqual(outboxPage({ lede: 'x', canEdit: true, actions: [{ key: 'weekly', label: 'W' }] }).actions.map((a) => a.key), ['test', 'weekly']);
  assert.deepEqual(outboxPage({ lede: 'x', canEdit: true, test: false }).actions, []);
  const r = outboxRead([
    { id: '1', created_at: '2026-12-08T10:00:00Z', type: 'Weekly', to_email: 'a@m.org', subject: 's', status: 'sent' },
    { id: '2', created_at: '2026-12-07T10:00:00Z', type: 'Weekly', to_email: 'b@m.org', subject: 's', status: 'failed', error: 'nope' },
    { id: '3', created_at: '2026-12-06T10:00:00Z', type: 'Test', to_email: 'c@m.org', subject: 's', status: 'suppressed' },
    { id: '4', created_at: '2026-11-01T10:00:00Z', type: 'Test', to_email: 'd@m.org', subject: 's', status: 'sent' },
  ], { now: NOW });
  assert.deepEqual([r.summary.sent, r.summary.failed, r.summary.held], [1, 1, 1]);
  assert.equal(r.blocks.outbox[2]._status, 'dry run');
  assert.equal(r.blocks.outbox[1].subject_sub, 'nope');
});

test('Viewer stats: rows, and each person by address for who uses which app', () => {
  const r = viewersRead([{ id: 'u1', email: 'A@M.org', name: 'A', role: 'admin', active: true, last_seen: '2026-12-08T10:00:00Z', visits: 3, days: 2, seconds: 600,
    screens: { team: { seconds: 450 }, goals: { seconds: 150 } }, changes: { total: 2 } }], { screen: { team: 'team' }, role: { admin: 'Admin' } });
  assert.equal(r.blocks.people[0]._where, 'team 75% · goals 25%');
  assert.deepEqual(r.summary.people, [{ email: 'a@m.org', name: 'A', last_seen: '2026-12-08T10:00:00.000Z', visits: 3, days: 2, time: '10m', where: 'team 75% · goals 25%', changes: 2 }]);
});

test('Viewer stats: a person opens onto their visits summed, their days, their screens, and what they changed', () => {
  const visits = Array.from({ length: 12 }, (_, i) => ({ at: `2026-12-${String(i + 1).padStart(2, '0')}T20:00:00Z`, seconds: i === 11 ? 600 : 120 }));
  const [row] = viewersRead([{ id: 'u1', email: 'a@m.org', name: 'A', role: 'admin', active: true, last_seen: '2026-12-12T10:00:00Z', visits: 12, days: 12, seconds: 1440,
    screens: { team: { opens: 9, seconds: 1000, last_opened: '2026-12-12T10:00:00Z' }, goals: { opens: 4, seconds: 440, last_opened: '2026-12-02T10:00:00Z' } },
    by_visit: visits, changes: { total: 15, latest: Array.from({ length: 14 }, () => ({ at: '2026-12-11T09:00:00Z', kind: 'goals', what: 'Set a goal' })) } }],
  { screen: { team: 'Team', goals: 'Goals' }, now: new Date('2026-12-12T22:00:00Z') }).blocks.people;
  const [sum, days, screens, ch] = row._detail;
  assert.equal(sum.text, '12 visits on 12 days · 3m a visit on average · longest visit 10m');
  assert.equal(days.days.length, 30);
  assert.deepEqual(days.days[29], { day: '2026-12-12', seconds: 600, visits: 1, first: '2026-12-12T20:00:00.000Z', time: '10m' });
  assert.equal(days.days[0].day, '2026-11-13');
  assert.deepEqual(screens.rows[0], { screen: 'Team', share: 1000 / 1440, share_said: '69%', time: '17m', opens: 9, per: '2m', last: '2026-12-12T10:00:00.000Z' });
  assert.equal(ch.side, true);
  assert.equal(ch.lines.length, 12);
  assert.equal(ch.more, 'and 3 more');
  // an app that keeps no visits (leads): its screens and changes only
  const [lr] = viewersRead([{ id: 'u2', name: 'B', active: true, visits: 1, seconds: 60, screens: {}, changes: { total: 0, latest: [] } }]).blocks.people;
  assert.deepEqual(lr._detail.map((p) => p.title), ['Screens', 'What they changed']);
});
