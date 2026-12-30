// Bagging list: titles whose in-store date moved, and when the dates were last
// checked — pure helpers. Plan: docs/plans/import-automation.md, sections A and B.
//
// Dual-mode, like shelf-order.js: a classic <script> on admin.html (assigns
// window.BaggingMoves) and require()d by the Node tests. No DOM, no Supabase:
// every input is data the caller already fetched. All dates are 'YYYY-MM-DD'
// strings except moved_at and the run stamps, which are timestamps.

(function (global) {
  'use strict';

  const DATE_CHECK_STALE_DAYS = 7;

  // Local date parts, never toISOString() (F28).
  function parts(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function fmt(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function mondayOf(dateStr) {
    const d = parts(dateStr);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return fmt(d);
  }
  // 'Wed Jan 20'; the year is added when it is not the year being looked at.
  function dayLabel(d, refYear) {
    const s = `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    return d.getFullYear() === refYear ? s : `${s}, ${d.getFullYear()}`;
  }

  const inWeek = (date, start, end) => !!date && date >= start && date <= end;
  const newestFirst = moves => [...(moves || [])].sort((a, b) => new Date(b.moved_at) - new Date(a.moved_at));

  /**
   * The "Moved from this week" line for one reservation, or null when there is none.
   * currentDate is the title's date now; moves are ALL of its recorded moves.
   * Null when the title is (still, or again) in this week, has no date, never left
   * this week, or was reserved only after it had left.
   */
  function movedOutNote({ currentDate, moves, reservedAt, weekStart, weekEnd }) {
    if (!currentDate || inWeek(currentDate, weekStart, weekEnd)) return null;
    const sorted = newestFirst(moves);
    const exit = sorted.find(m => inWeek(m.old_date, weekStart, weekEnd) && !inWeek(m.new_date, weekStart, weekEnd));
    if (!exit) return null;
    if (reservedAt && new Date(reservedAt) > new Date(exit.moved_at)) return null;
    const y = parts(weekStart).getFullYear();
    // "found" is the run that found the date shown, so the newest move, not the exit.
    return `now ${dayLabel(parts(currentDate), y)} (found ${dayLabel(new Date(sorted[0].moved_at), y)})`;
  }

  /**
   * The "Moved from week of …" note for a title that is in this week, or null.
   * Uses the latest move INTO the week, so a later change of day inside the week
   * does not hide it. A title that left this week and came back gets no note.
   */
  function movedInNote({ currentDate, moves, weekStart, weekEnd }) {
    if (!inWeek(currentDate, weekStart, weekEnd)) return null;
    const sorted = newestFirst(moves);
    const i = sorted.findIndex(m => inWeek(m.new_date, weekStart, weekEnd) && !inWeek(m.old_date, weekStart, weekEnd));
    if (i < 0) return null;
    if (sorted.slice(i + 1).some(m => inWeek(m.old_date, weekStart, weekEnd))) return null;
    const y = parts(weekStart).getFullYear();
    const from = parts(mondayOf(sorted[i].old_date));
    const fromLabel = from.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + (from.getFullYear() === y ? '' : `, ${from.getFullYear()}`);
    return `Moved from week of ${fromLabel} (found ${dayLabel(new Date(sorted[i].moved_at), y)})`;
  }

  /**
   * "Dates checked Fri Jan 2 · Import Fri Jan 2", or null before the first recorded run.
   * stale: more than DATE_CHECK_STALE_DAYS calendar days since the last date check.
   */
  function runDatesLine({ dateCheck, catalogImport, now }) {
    const read = v => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
    const checked = read(dateCheck), imported = read(catalogImport);
    if (!checked && !imported) return null;
    const y = now.getFullYear();
    const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    // Rounded: a daylight-saving change makes one day 23 or 25 hours long.
    const stale = !!checked && Math.round((midnight(now) - midnight(checked)) / 86400000) > DATE_CHECK_STALE_DAYS;
    const bits = [];
    if (checked) bits.push(`Dates checked ${dayLabel(checked, y)}${stale ? ' (over 7 days ago)' : ''}`);
    if (imported) bits.push(`Import ${dayLabel(imported, y)}`);
    return { text: bits.join(' · '), stale };
  }

  /**
   * The printed card's line, for the customer: "In-store dates as of Dec 30", the day the
   * dates were last checked. Null when no check is recorded. No import date and no
   * "over 7 days" warning: those are for staff, on the page (runDatesLine).
   */
  function cardDatesLine(dateCheck) {
    const d = dateCheck ? new Date(dateCheck) : null;
    if (!d || Number.isNaN(d.getTime())) return null;
    return `In-store dates as of ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }

  /**
   * A moved-title note in two parts: what the customer's card prints, and the
   * " (found …)" ending, which is for staff on the page only.
   */
  function noteParts(note) {
    const i = note.lastIndexOf(' (found ');
    return i < 0 ? { text: note, found: '' } : { text: note.slice(0, i), found: note.slice(i) };
  }

  const BaggingMoves = { movedOutNote, movedInNote, noteParts, runDatesLine, cardDatesLine, mondayOf, DATE_CHECK_STALE_DAYS };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BaggingMoves;
  } else {
    global.BaggingMoves = BaggingMoves;
  }
})(typeof window !== 'undefined' ? window : globalThis);
