// Tests for bagging-moves.js: the "moved" notes and the run-dates line on the
// bagging list (docs/plans/import-automation.md, sections A and B).
//
// Run:  node --test test/bagging-moves.test.mjs   (from the repo root)

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { movedOutNote, movedInNote, runDatesLine, cardDatesLine, noteParts, mondayOf } = require('../bagging-moves.js');

// Weeks (Mon to Sun): A = Jan 4-10 2027, B = Jan 11-17, C = Jan 18-24.
const A = { weekStart: '2027-01-04', weekEnd: '2027-01-10' };
const B = { weekStart: '2027-01-11', weekEnd: '2027-01-17' };
const C = { weekStart: '2027-01-18', weekEnd: '2027-01-24' };
const at = (m, d, y = 2027, h = 12) => new Date(y, m - 1, d, h).toISOString();
const mv = (old_date, new_date, moved_at) => ({ old_date, new_date, moved_at });

const once = [mv('2027-01-06', '2027-01-20', at(1, 2))];

test('one move: the old week says where it went, the new week where it came from', () => {
  assert.equal(movedOutNote({ currentDate: '2027-01-20', moves: once, ...A }), 'now Wed Jan 20 (found Sat Jan 2)');
  assert.equal(movedInNote({ currentDate: '2027-01-20', moves: once, ...C }), 'Moved from week of Jan 4 (found Sat Jan 2)');
  assert.equal(movedOutNote({ currentDate: '2027-01-20', moves: once, ...C }), null);
  assert.equal(movedInNote({ currentDate: '2027-01-20', moves: once, ...A }), null);
  assert.equal(movedOutNote({ currentDate: '2027-01-20', moves: once, ...B }), null, 'a week it skipped says nothing');
});

test('no moves, no date: no note', () => {
  for (const moves of [[], undefined]) {
    assert.equal(movedOutNote({ currentDate: '2027-01-20', moves, ...A }), null);
    assert.equal(movedInNote({ currentDate: '2027-01-20', moves, ...C }), null);
  }
  assert.equal(movedOutNote({ currentDate: null, moves: once, ...A }), null);
  assert.equal(movedInNote({ currentDate: null, moves: once, ...C }), null);
});

test('moved twice: both earlier weeks show the date it has NOW, in any row order', () => {
  const twice = [mv('2027-01-06', '2027-01-13', at(1, 2)), mv('2027-01-13', '2027-01-20', at(1, 9))];
  for (const moves of [twice, [...twice].reverse()]) {
    assert.equal(movedOutNote({ currentDate: '2027-01-20', moves, ...A }), 'now Wed Jan 20 (found Sat Jan 9)');
    assert.equal(movedOutNote({ currentDate: '2027-01-20', moves, ...B }), 'now Wed Jan 20 (found Sat Jan 9)');
    assert.equal(movedInNote({ currentDate: '2027-01-20', moves, ...C }), 'Moved from week of Jan 11 (found Sat Jan 9)');
  }
});

test('moved away and back: no note in its own week, a note in the week it passed through', () => {
  const back = [mv('2027-01-06', '2027-01-20', at(1, 2)), mv('2027-01-20', '2027-01-06', at(1, 3))];
  assert.equal(movedOutNote({ currentDate: '2027-01-06', moves: back, ...A }), null);
  assert.equal(movedInNote({ currentDate: '2027-01-06', moves: back, ...A }), null);
  assert.equal(movedOutNote({ currentDate: '2027-01-06', moves: back, ...C }), 'now Wed Jan 6 (found Sun Jan 3)');
});

test('a change of day inside one week is not a move, and does not hide the real one', () => {
  const inside = [mv('2027-01-06', '2027-01-05', at(1, 2))];
  assert.equal(movedInNote({ currentDate: '2027-01-05', moves: inside, ...A }), null);
  assert.equal(movedOutNote({ currentDate: '2027-01-05', moves: inside, ...A }), null);
  const then = [mv('2027-01-06', '2027-01-20', at(1, 2)), mv('2027-01-20', '2027-01-19', at(1, 9))];
  assert.equal(movedInNote({ currentDate: '2027-01-19', moves: then, ...C }), 'Moved from week of Jan 4 (found Sat Jan 2)');
});

test('the week is Monday to Sunday, both ends included', () => {
  assert.equal(mondayOf('2027-01-10'), '2027-01-04');
  assert.equal(mondayOf('2027-01-11'), '2027-01-11');
  assert.notEqual(movedOutNote({ currentDate: '2027-01-11', moves: [mv('2027-01-10', '2027-01-11', at(1, 2))], ...A }), null);
  assert.equal(movedOutNote({ currentDate: '2027-01-10', moves: [mv('2027-01-04', '2027-01-10', at(1, 2))], ...A }), null);
});

test('a reservation made after the title left the week was never on that list', () => {
  const base = { currentDate: '2027-01-20', moves: once, ...A };
  assert.equal(movedOutNote({ ...base, reservedAt: at(1, 5) }), null);
  assert.notEqual(movedOutNote({ ...base, reservedAt: at(1, 1) }), null);
});

test('another year is spelled out', () => {
  const far = [mv('2027-01-06', '2028-07-12', at(12, 26, 2026))];
  assert.equal(movedOutNote({ currentDate: '2028-07-12', moves: far, ...A }), 'now Wed Jul 12, 2028 (found Sat Dec 26, 2026)');
  const near = [mv('2026-12-23', '2027-01-20', at(1, 2))];
  assert.equal(movedInNote({ currentDate: '2027-01-20', moves: near, ...C }), 'Moved from week of Dec 21, 2026 (found Sat Jan 2)');
});

test('run dates: both, one, none', () => {
  const now = new Date(2027, 0, 5, 9);
  assert.deepEqual(runDatesLine({ dateCheck: at(1, 2), catalogImport: at(1, 2), now }), { text: 'Dates checked Sat Jan 2 · Import Sat Jan 2', stale: false });
  assert.deepEqual(runDatesLine({ dateCheck: at(1, 2), catalogImport: null, now }), { text: 'Dates checked Sat Jan 2', stale: false });
  assert.deepEqual(runDatesLine({ dateCheck: null, catalogImport: at(1, 2), now }), { text: 'Import Sat Jan 2', stale: false });
  for (const bad of [null, undefined, '', 'garbage']) assert.equal(runDatesLine({ dateCheck: bad, catalogImport: bad, now }), null);
});

test('run dates: day 7 is fine, day 8 is stale, whatever the hour', () => {
  const dateCheck = at(1, 1, 2027, 23);
  assert.equal(runDatesLine({ dateCheck, now: new Date(2027, 0, 8, 23, 59) }).stale, false);
  const late = runDatesLine({ dateCheck, now: new Date(2027, 0, 9, 0, 1) });
  assert.equal(late.stale, true);
  assert.equal(late.text, 'Dates checked Fri Jan 1 (over 7 days ago)');
  // across the March clock change, 7 days is still 7 days
  assert.equal(runDatesLine({ dateCheck: at(3, 10, 2027, 1), now: new Date(2027, 2, 17, 0, 30) }).stale, false);
});

test('printed card: customer wording, the check date only', () => {
  assert.equal(cardDatesLine(new Date(2026, 11, 30, 13).toISOString()), 'In-store dates as of Dec 30');
  // late in the evening is still that day here (F28), though it is the next day in UTC
  assert.equal(cardDatesLine(new Date(2026, 11, 30, 23, 30).toISOString()), 'In-store dates as of Dec 30');
  // months old: same line, no staff warning
  assert.equal(cardDatesLine(at(1, 2, 2020)), 'In-store dates as of Jan 2');
});

test('printed card: no recorded check prints nothing', () => {
  for (const bad of [null, undefined, '', 'garbage']) assert.equal(cardDatesLine(bad), null);
});

test('moved notes split into the card part and the staff part, losing nothing', () => {
  assert.deepEqual(noteParts('now Wed Jul 12, 2028 (found Sat Dec 26, 2026)'), { text: 'now Wed Jul 12, 2028', found: ' (found Sat Dec 26, 2026)' });
  assert.deepEqual(noteParts('Moved from week of Jan 4 (found Sat Jan 2)'), { text: 'Moved from week of Jan 4', found: ' (found Sat Jan 2)' });
  assert.deepEqual(noteParts('now Wed Jan 20'), { text: 'now Wed Jan 20', found: '' });
});
