/* Pebbles tests for the On this day card and the From before exclusion. Run with: node test-on-this-day.js */
'use strict';

const assert = require('assert');
const L = require('./logic.js');

function run(h) {
  const test = h.test;
  const at = h.at;
  const entry = h.entry;
  const ids = function (list) { return list.map(function (e) { return e.id; }); };
  const texts = function (list) { return list.map(function (e) { return e.text; }); };

  test('on this day lists earlier years newest year first', function () {
    const now = at(2026, 12, 19, 12, 0);
    const entries = [
      entry('old', 'two years ago', at(2024, 12, 19, 9, 0)),
      entry('late', 'last year late', at(2025, 12, 19, 17, 30)),
      entry('early', 'last year early', at(2025, 12, 19, 8, 0)),
      entry('other', 'other day last year', at(2025, 12, 18, 9, 0)),
      entry('today', 'today', at(2026, 12, 19, 9, 0))
    ];
    const result = L.onThisDay(entries, now);
    assert.deepStrictEqual(ids(result.entries), ['late', 'early', 'old']);
    assert.strictEqual(result.total, 3);
  });

  test('on this day shows up to 5 entries and reports the full total', function () {
    const now = at(2026, 12, 19, 12, 0);
    const entries = [
      entry('y2021', 'from 2021', at(2021, 12, 19, 9, 0)),
      entry('y2022', 'from 2022', at(2022, 12, 19, 9, 0)),
      entry('y2023', 'from 2023', at(2023, 12, 19, 9, 0)),
      entry('y2024', 'from 2024', at(2024, 12, 19, 9, 0)),
      entry('y2025a', 'from 2025 early', at(2025, 12, 19, 9, 0)),
      entry('y2025b', 'from 2025 late', at(2025, 12, 19, 17, 30))
    ];
    const result = L.onThisDay(entries, now);
    assert.deepStrictEqual(ids(result.entries), ['y2025b', 'y2025a', 'y2024', 'y2023', 'y2022']);
    assert.strictEqual(result.total, 6);
    assert.strictEqual(result.total - result.entries.length, 1);
    // A custom limit works too, and 0 shows nothing but keeps the total.
    assert.deepStrictEqual(ids(L.onThisDay(entries, now, 2).entries), ['y2025b', 'y2025a']);
    assert.deepStrictEqual(L.onThisDay(entries, now, 0), { entries: [], total: 6 });
  });

  test('on this day gives nothing when no earlier year matches', function () {
    const now = at(2026, 12, 19, 12, 0);
    assert.deepStrictEqual(L.onThisDay([], now), { entries: [], total: 0 });
    const otherDays = [
      entry('a', 'yesterday last year', at(2025, 12, 18, 8, 0)),
      entry('b', 'next day last year', at(2025, 12, 20, 8, 0)),
      entry('c', 'same month other day', at(2024, 12, 1, 8, 0)),
      { id: 'bad', text: 'bad time', time: 'not a date' }
    ];
    assert.deepStrictEqual(L.onThisDay(otherDays, now), { entries: [], total: 0 });
  });

  test('on this day ignores the current year and future dates', function () {
    const now = at(2026, 12, 19, 12, 0);
    const entries = [
      entry('early', 'earlier today', at(2026, 12, 19, 8, 0)),
      entry('late', 'later today', at(2026, 12, 19, 13, 0)),
      entry('month', 'same day last month', at(2026, 11, 19, 8, 0)),
      entry('future', 'same day next year', at(2027, 12, 19, 9, 0)),
      entry('old', 'from 2023', at(2023, 12, 19, 8, 0))
    ];
    const result = L.onThisDay(entries, now);
    assert.strictEqual(result.total, 1);
    assert.deepStrictEqual(ids(result.entries), ['old']);
    const currentOnly = entries.filter(function (e) { return e.id !== 'old'; });
    assert.deepStrictEqual(L.onThisDay(currentOnly, now), { entries: [], total: 0 });
  });

  test('on this day on 29 Feb only matches years that have a 29 Feb', function () {
    const entries = [
      entry('l24', 'leap 2024', at(2024, 2, 29, 8, 0)),
      entry('l28', 'leap 2028', at(2028, 2, 29, 8, 0)),
      entry('f28', '28 Feb 2024', at(2024, 2, 28, 8, 0)),
      entry('m01', '1 Mar 2024', at(2024, 3, 1, 8, 0))
    ];
    const onLeap = L.onThisDay(entries, at(2032, 2, 29, 12, 0));
    assert.deepStrictEqual(texts(onLeap.entries), ['leap 2028', 'leap 2024']);
    assert.strictEqual(L.onThisDay(entries, at(2028, 2, 29, 12, 0)).entries[0].id, 'l24');
    assert.deepStrictEqual(ids(L.onThisDay(entries, at(2032, 2, 28, 12, 0)).entries), ['f28']);
    assert.deepStrictEqual(ids(L.onThisDay(entries, at(2032, 3, 1, 12, 0)).entries), ['m01']);
    // A leap day with no earlier leap-year entry gives nothing.
    const noLeap = [entry('x', 'feb 28', at(2024, 2, 28, 8, 0))];
    assert.deepStrictEqual(L.onThisDay(noLeap, at(2028, 2, 29, 12, 0)), { entries: [], total: 0 });
  });

  test('from before never picks an entry shown in on this day', function () {
    const now = at(2026, 12, 19, 12, 0);
    const entries = [
      entry('today', 'today', at(2026, 12, 19, 9, 0)),
      entry('show1', 'shown last year', at(2025, 12, 19, 8, 0)),
      entry('show2', 'shown two years ago', at(2024, 12, 19, 8, 0)),
      entry('free1', 'free entry one', at(2026, 12, 18, 9, 0)),
      entry('free2', 'free entry two', at(2025, 12, 17, 9, 0))
    ];
    const shown = L.onThisDay(entries, now).entries;
    assert.deepStrictEqual(ids(shown), ['show1', 'show2']);
    const shownIds = new Set(ids(shown));
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      const pick = L.pickFromBefore(entries, now, function () { return i / 40; }, null, shownIds);
      assert.ok(pick, 'a pick is available');
      assert.ok(!shownIds.has(pick.id), 'must not pick shown entry ' + pick.id);
      assert.notStrictEqual(pick.id, 'today');
      seen.add(pick.id);
    }
    assert.deepStrictEqual(Array.from(seen).sort(), ['free1', 'free2']);
  });

  test('from before hides when only entries shown in on this day and today remain', function () {
    const now = at(2026, 12, 19, 12, 0);
    const entries = [
      entry('today', 'today', at(2026, 12, 19, 9, 0)),
      entry('show1', 'shown last year', at(2025, 12, 19, 8, 0)),
      entry('show2', 'shown two years ago', at(2024, 12, 19, 8, 0))
    ];
    const shownIds = new Set(ids(L.onThisDay(entries, now).entries));
    assert.strictEqual(shownIds.size, 2);
    assert.strictEqual(L.pickFromBefore(entries, now, function () { return 0.5; }, null, shownIds), null);
    // An array of ids works the same as a Set.
    assert.strictEqual(L.pickFromBefore(entries, now, function () { return 0.5; }, null, ['show1', 'show2']), null);
  });

  test('shuffle changes the pick when more than one allowed entry is left', function () {
    const now = at(2026, 12, 19, 12, 0);
    const entries = [
      entry('show', 'shown last year', at(2025, 12, 19, 8, 0)),
      entry('a', 'allowed one', at(2026, 12, 18, 9, 0)),
      entry('b', 'allowed two', at(2026, 12, 1, 9, 0))
    ];
    const shownIds = new Set(ids(L.onThisDay(entries, now).entries));
    assert.deepStrictEqual(Array.from(shownIds), ['show']);
    [0, 0.25, 0.5, 0.75, 0.99].forEach(function (roll) {
      const pick = L.pickFromBefore(entries, now, function () { return roll; }, 'a', shownIds);
      assert.strictEqual(pick.id, 'b');
      const back = L.pickFromBefore(entries, now, function () { return roll; }, 'b', shownIds);
      assert.strictEqual(back.id, 'a');
    });
    // With only one allowed entry, shuffle keeps it instead of showing nothing.
    assert.strictEqual(L.pickFromBefore(entries, now, function () { return 0.5; }, 'b', new Set(['show', 'a'])).id, 'b');
  });
}

module.exports = run;

// Run on its own with: node test-on-this-day.js
if (require.main === module) {
  let passed = 0;
  let failed = 0;
  run({
    at: function (year, month, day, hour, minute) { return new Date(year, month - 1, day, hour, minute, 0, 0); },
    entry: function (id, text, date) { return { id: id, text: text, time: date.toISOString() }; },
    test: function (name, fn) {
      try {
        fn();
        passed++;
        console.log('ok   ' + name);
      } catch (err) {
        failed++;
        console.log('FAIL ' + name);
        console.log('     ' + (err && err.message ? err.message : err));
      }
    }
  });
  console.log('');
  console.log(passed + ' passed, ' + failed + ' failed');
  if (failed > 0) process.exit(1);
}
