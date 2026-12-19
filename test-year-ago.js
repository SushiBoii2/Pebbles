/* Pebbles tests for "A year ago today". Run with: node test-year-ago.js */
'use strict';

const assert = require('assert');
const L = require('./logic.js');

function run(h) {
  const test = h.test;
  const at = h.at;
  const entry = h.entry;
  const texts = function (list) { return list.map(function (e) { return e.text; }); };
  const ids = function (list) { return list.map(function (e) { return e.id; }); };

  test('a year ago matches an entry on the same day and month one year back', function () {
    const now = at(2026, 12, 20, 12, 0);
    const entries = [
      entry('today', 'today entry', at(2026, 12, 20, 9, 0)),
      entry('y', 'last year', at(2025, 12, 20, 8, 0)),
      entry('other', 'day before', at(2025, 12, 19, 8, 0)),
      entry('othery', 'two days later', at(2024, 12, 21, 8, 0))
    ];
    const result = L.yearAgoEntries(entries, now);
    assert.strictEqual(result.year, 2025);
    assert.deepStrictEqual(texts(result.entries), ['last year']);
  });

  test('the newest earlier year wins when two earlier years match', function () {
    const now = at(2026, 12, 20, 12, 0);
    const entries = [
      entry('a', 'from 2024', at(2024, 12, 20, 8, 0)),
      entry('b', '2025 late', at(2025, 12, 20, 22, 0)),
      entry('c', '2025 early', at(2025, 12, 20, 7, 0)),
      entry('d', '2025 other day', at(2025, 12, 19, 8, 0)),
      entry('e', 'today', at(2026, 12, 20, 9, 0))
    ];
    const result = L.yearAgoEntries(entries, now);
    assert.strictEqual(result.year, 2025);
    assert.deepStrictEqual(texts(result.entries), ['2025 early', '2025 late']);
  });

  test('no match gives nothing', function () {
    const now = at(2026, 12, 20, 12, 0);
    assert.deepStrictEqual(L.yearAgoEntries([], now), { year: null, entries: [] });
    const otherDays = [
      entry('a', 'yesterday last year', at(2025, 12, 19, 8, 0)),
      entry('b', 'next day last year', at(2025, 12, 21, 8, 0)),
      entry('c', 'same month other day', at(2024, 12, 1, 8, 0)),
      { id: 'bad', text: 'bad time', time: 'not a date' }
    ];
    assert.deepStrictEqual(L.yearAgoEntries(otherDays, now), { year: null, entries: [] });
  });

  test('entries from today and the current year are ignored', function () {
    const now = at(2026, 12, 20, 12, 0);
    const currentOnly = [
      entry('a', 'earlier today', at(2026, 12, 20, 8, 0)),
      entry('b', 'later today', at(2026, 12, 20, 13, 0)),
      entry('c', 'same day last month', at(2026, 11, 20, 8, 0))
    ];
    assert.deepStrictEqual(L.yearAgoEntries(currentOnly, now), { year: null, entries: [] });
    // A current-year entry does not hide an older match, and never joins it.
    const mixed = currentOnly.concat([entry('old', 'from 2023', at(2023, 12, 20, 8, 0))]);
    const result = L.yearAgoEntries(mixed, now);
    assert.strictEqual(result.year, 2023);
    assert.deepStrictEqual(ids(result.entries), ['old']);
  });

  test('more than one entry on that day cycles and wraps with another', function () {
    const now = at(2026, 12, 20, 12, 0);
    const entries = [
      entry('c', 'third', at(2025, 12, 20, 21, 0)),
      entry('a', 'first', at(2025, 12, 20, 8, 0)),
      entry('b', 'second', at(2025, 12, 20, 12, 0))
    ];
    const result = L.yearAgoEntries(entries, now);
    assert.strictEqual(result.year, 2025);
    assert.deepStrictEqual(texts(result.entries), ['first', 'second', 'third']);
    const seen = [];
    let i = 0;
    for (let k = 0; k < 5; k++) {
      seen.push(result.entries[i].text);
      i = L.nextEntryIndex(i, result.entries.length);
    }
    assert.deepStrictEqual(seen, ['first', 'second', 'third', 'first', 'second']);
    assert.strictEqual(i, 2);
    // One entry wraps to itself, an empty list stays at 0.
    assert.strictEqual(L.nextEntryIndex(0, 1), 0);
    assert.strictEqual(L.nextEntryIndex(0, 0), 0);
  });

  test('29 Feb only matches years that have a 29 Feb', function () {
    const entries = [
      entry('l24', 'leap 2024', at(2024, 2, 29, 8, 0)),
      entry('l28', 'leap 2028', at(2028, 2, 29, 8, 0)),
      entry('f28', '28 Feb 2024', at(2024, 2, 28, 8, 0)),
      entry('m01', '1 Mar 2024', at(2024, 3, 1, 8, 0))
    ];
    const onLeap = L.yearAgoEntries(entries, at(2032, 2, 29, 12, 0));
    assert.strictEqual(onLeap.year, 2028);
    assert.deepStrictEqual(texts(onLeap.entries), ['leap 2028']);
    assert.strictEqual(L.yearAgoEntries(entries, at(2028, 2, 29, 12, 0)).year, 2024);
    assert.deepStrictEqual(ids(L.yearAgoEntries(entries, at(2032, 2, 28, 12, 0)).entries), ['f28']);
    assert.deepStrictEqual(ids(L.yearAgoEntries(entries, at(2032, 3, 1, 12, 0)).entries), ['m01']);
    // A leap day with no earlier leap-year entry gives nothing.
    const noLeap = [entry('x', 'feb 28', at(2024, 2, 28, 8, 0))];
    assert.deepStrictEqual(L.yearAgoEntries(noLeap, at(2028, 2, 29, 12, 0)), { year: null, entries: [] });
  });
}

module.exports = run;

// Run on its own with: node test-year-ago.js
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
