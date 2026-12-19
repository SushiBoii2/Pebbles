/* Pebbles logic tests. Run with: node test.js */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const L = require('./logic.js');

const ROOT = __dirname;
function readAppFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

let passed = 0;
let failed = 0;

function test(name, fn) {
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

function at(year, month, day, hour, minute) {
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function entry(id, text, date) {
  return { id: id, text: text, time: date.toISOString() };
}

// ---- Export and import ----

test('export writes one line per entry with newlines as \\n', function () {
  const entries = [
    entry('a', 'coffee on the balcony', at(2026, 12, 19, 9, 5)),
    entry('b', 'line one\nline two', at(2026, 12, 20, 18, 30))
  ];
  const text = L.formatExport(entries);
  assert.strictEqual(
    text,
    '2026-12-19T09:05 | coffee on the balcony\n2026-12-20T18:30 | line one\\nline two\n'
  );
});

test('export then import round-trip adds everything with no duplicates', function () {
  const now = new Date();
  const entries = [
    L.createEntry('first small thing', new Date(now.getTime() - 3 * L.DAY_MS)),
    L.createEntry('second thing\nwith two lines', new Date(now.getTime() - 2 * L.DAY_MS)),
    L.createEntry('pipe | inside | text', new Date(now.getTime() - 1 * L.DAY_MS)),
    L.createEntry('a thing from today', now)
  ];
  const file = L.formatExport(entries);
  const parsed = L.parseExport(file);
  assert.strictEqual(parsed.length, 4);

  const result = L.mergeImport([], parsed);
  assert.strictEqual(result.added, 4);
  assert.strictEqual(result.skipped, 0);
  assert.strictEqual(result.entries.length, 4);
  assert.deepStrictEqual(result.entries.map(function (e) { return e.text; }), entries.map(function (e) { return e.text; }));
  // Export keeps minutes only, so the time survives to the minute.
  assert.deepStrictEqual(result.entries.map(function (e) { return L.formatStamp(e.time); }), entries.map(function (e) { return L.formatStamp(e.time); }));

  // All ids are fresh and unique.
  const ids = new Set(result.entries.map(function (e) { return e.id; }));
  assert.strictEqual(ids.size, 4);
});

test('importing the same file twice adds nothing the second time', function () {
  const entries = [
    entry('a', 'one', at(2026, 12, 18, 8, 0)),
    entry('b', 'two\nlines', at(2026, 12, 19, 21, 15))
  ];
  const parsed = L.parseExport(L.formatExport(entries));

  const first = L.mergeImport([], parsed);
  assert.strictEqual(first.added, 2);
  assert.strictEqual(first.skipped, 0);

  const second = L.mergeImport(first.entries, parsed);
  assert.strictEqual(second.added, 0);
  assert.strictEqual(second.skipped, 2);
  assert.strictEqual(second.entries.length, 2);
  assert.deepStrictEqual(second.entries.map(function (e) { return e.text; }), ['one', 'two\nlines']);
});

test('import skips entries with the same id or the same time and text', function () {
  const existing = [entry('same-id', 'hello', at(2026, 12, 19, 10, 0))];
  const incoming = [
    { id: 'same-id', text: 'different text', time: at(2026, 12, 19, 11, 0).toISOString() },
    { id: 'other-id', text: 'hello', time: at(2026, 12, 19, 10, 0).toISOString() },
    { id: 'new-id', text: 'brand new', time: at(2026, 12, 19, 12, 0).toISOString() }
  ];
  const result = L.mergeImport(existing, incoming);
  assert.strictEqual(result.added, 1);
  assert.strictEqual(result.skipped, 2);
  assert.strictEqual(result.entries.length, 2);
  assert.strictEqual(result.entries[1].text, 'brand new');
});

test('re-importing an export into the same list adds nothing', function () {
  const entries = [
    L.createEntry('saved with seconds', at(2026, 12, 19, 10, 0)),
    L.createEntry('saved later', at(2026, 12, 19, 10, 0))
  ];
  const parsed = L.parseExport(L.formatExport(entries));
  const result = L.mergeImport(entries, parsed);
  assert.strictEqual(result.added, 0);
  assert.strictEqual(result.entries.length, 2);
});

test('import merges new entries in time order and keeps existing ones', function () {
  const existing = [entry('old', 'yesterday', at(2026, 12, 18, 9, 0))];
  const parsed = L.parseExport('2026-12-18T08:00 | earlier\n2026-12-20T08:00 | later\n');
  const result = L.mergeImport(existing, parsed);
  assert.strictEqual(result.added, 2);
  assert.deepStrictEqual(result.entries.map(function (e) { return e.text; }), ['earlier', 'yesterday', 'later']);
});

test('parseExport skips bad lines and bad dates', function () {
  const parsed = L.parseExport([
    'garbage line',
    '2026-13-40T10:00 | bad date',
    '* 2026-12-19T10:00 |   ',
    '2026-12-19T10:00 | good',
    ''
  ].join('\n'));
  assert.strictEqual(parsed.length, 1);
  assert.strictEqual(parsed[0].text, 'good');
});

// ---- Word count ----

test('word count skips short words and common words', function () {
  const now = at(2026, 12, 19, 12, 0);
  const entries = [
    entry('a', 'The cat and the dog was in a boat with the cat', now),
    entry('b', 'That cat is just a cat from here. This cat!', now),
    entry('c', 'ok go be at it', now)
  ];
  const words = L.topWords(entries, now, 12);
  assert.deepStrictEqual(words, [
    { word: 'cat', count: 5 },
    { word: 'boat', count: 1 },
    { word: 'dog', count: 1 }
  ]);
  const listed = words.map(function (w) { return w.word; });
  ['the', 'and', 'was', 'that', 'this', 'with', 'for', 'you', 'have', 'just', 'from', 'here', 'ok', 'go', 'be', 'at', 'it'].forEach(function (w) {
    assert.ok(!listed.includes(w), 'should skip "' + w + '"');
  });
});

test('word count uses only the last 30 days and returns at most 12 words', function () {
  const now = at(2026, 12, 19, 12, 0);
  const entries = [
    entry('old', 'dinosaur dinosaur dinosaur', new Date(now.getTime() - 31 * L.DAY_MS)),
    entry('edge', 'amber', new Date(now.getTime() - 30 * L.DAY_MS)),
    entry('future', 'unicorn', new Date(now.getTime() + 60 * 60 * 1000)),
    entry('new', 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau', now)
  ];
  const words = L.topWords(entries, now, 12);
  assert.strictEqual(words.length, 12);
  const listed = words.map(function (w) { return w.word; });
  assert.ok(listed.includes('amber'), '30 days ago is inside the window');
  assert.ok(!listed.includes('dinosaur'), '31 days ago is outside the window');
  assert.ok(!listed.includes('unicorn'), 'future entries are outside the window');
  // "mu", "nu" and "pi" are too short. "amber" is inside the 30-day window.
  assert.deepStrictEqual(listed, ['alpha', 'amber', 'beta', 'delta', 'epsilon', 'eta', 'gamma', 'iota', 'kappa', 'lambda', 'omicron', 'rho']);
});

// ---- Search ----

test('search is case-insensitive and matches part of a word', function () {
  const entries = [
    entry('a', 'Warm Coffee on the balcony', at(2026, 12, 19, 9, 0)),
    entry('b', 'the rain stopped', at(2026, 12, 19, 10, 0)),
    entry('c', 'COFFEE again', at(2026, 12, 19, 11, 0))
  ];
  assert.deepStrictEqual(L.filterEntries(entries, 'coffee').map(function (e) { return e.id; }), ['a', 'c']);
  assert.deepStrictEqual(L.filterEntries(entries, 'COFFEE').map(function (e) { return e.id; }), ['a', 'c']);
  assert.deepStrictEqual(L.filterEntries(entries, 'RaIn').map(function (e) { return e.id; }), ['b']);
  assert.deepStrictEqual(L.filterEntries(entries, 'ff').map(function (e) { return e.id; }), ['a', 'c']);
  assert.deepStrictEqual(L.filterEntries(entries, 'nothing').map(function (e) { return e.id; }), []);
  assert.strictEqual(L.filterEntries(entries, '   ').length, 3);
  assert.strictEqual(L.filterEntries(entries, '').length, 3);
});

// ---- Day grouping ----

test('day grouping puts entries under the right heading, oldest first', function () {
  const entries = [
    entry('c', 'sunday evening', at(2026, 12, 20, 21, 0)),
    entry('a', 'saturday morning', at(2026, 12, 19, 8, 30)),
    entry('d', 'monday morning', at(2026, 12, 21, 7, 0)),
    entry('b', 'saturday night', at(2026, 12, 19, 23, 10))
  ];
  const groups = L.groupByDay(entries);
  assert.strictEqual(groups.length, 3);
  assert.deepStrictEqual(groups.map(function (g) { return g.heading; }), ['Sat 19 Dec', 'Sun 20 Dec', 'Mon 21 Dec']);
  assert.deepStrictEqual(groups[0].entries.map(function (e) { return e.id; }), ['a', 'b']);
  assert.deepStrictEqual(groups[1].entries.map(function (e) { return e.id; }), ['c']);
  assert.deepStrictEqual(groups[2].entries.map(function (e) { return e.id; }), ['d']);
  assert.strictEqual(groups[0].key, '2026-12-19');
  assert.deepStrictEqual(L.groupByDay([]), []);
});

// ---- On this day, from before, entry creation ----

test('on this day shows entries from the same date in earlier years only', function () {
  const now = at(2026, 12, 19, 12, 0);
  const entries = [
    entry('a', 'last year', at(2025, 12, 19, 9, 0)),
    entry('b', 'two years ago', at(2024, 12, 19, 9, 0)),
    entry('c', 'today', at(2026, 12, 19, 9, 0)),
    entry('d', 'other day last year', at(2025, 12, 18, 9, 0)),
    entry('e', 'same day next year', at(2027, 12, 19, 9, 0))
  ];
  const list = L.onThisDay(entries, now);
  assert.deepStrictEqual(list.map(function (e) { return e.id; }), ['b', 'a']);
  assert.deepStrictEqual(L.onThisDay([entry('c', 'today', now)], now), []);
});

test('from before skips today and hides when there is no old entry', function () {
  const now = at(2026, 12, 19, 12, 0);
  const todayOnly = [entry('t', 'today', at(2026, 12, 19, 9, 0))];
  assert.strictEqual(L.pickFromBefore(todayOnly, now, function () { return 0.5; }, null), null);

  const old = [
    entry('recent', 'yesterday', at(2026, 12, 18, 9, 0)),
    entry('older', 'last year', at(2025, 12, 19, 9, 0)),
    entry('today', 'today', at(2026, 12, 19, 9, 0))
  ];
  for (let i = 0; i < 20; i++) {
    const pick = L.pickFromBefore(old, now, function () { return i / 20; }, null);
    assert.ok(pick && pick.id !== 'today');
  }
  // The bigger the random roll, the older the hit: the oldest entry owns the top of the range.
  const weights = L.pickFromBefore(old, now, function () { return 0.99; }, null);
  assert.strictEqual(weights.id, 'older');
  const excluded = L.pickFromBefore(old, now, function () { return 0; }, 'recent');
  assert.strictEqual(excluded.id, 'older');
});

test('createEntry trims the text and keeps inner newlines', function () {
  const now = at(2026, 12, 19, 12, 34);
  const e = L.createEntry('  hi\r\nthere  ', now, 'fixed');
  assert.deepStrictEqual(e, { id: 'fixed', text: 'hi\nthere', time: now.toISOString(), pinnedAt: null });
});

// ---- Pins ----

test('pin then unpin changes an entry and keeps it in the list', function () {
  const now = at(2026, 12, 19, 12, 0);
  let entries = [
    entry('a', 'first', at(2026, 12, 19, 9, 0)),
    entry('b', 'second', at(2026, 12, 19, 10, 0))
  ];
  entries = L.pinEntry(entries, 'a', now);
  assert.strictEqual(L.isPinned(entries[0]), true);
  assert.strictEqual(entries[0].pinnedAt, now.toISOString());
  assert.strictEqual(L.isPinned(entries[1]), false);
  assert.deepStrictEqual(L.pinnedEntries(entries).map(function (e) { return e.id; }), ['a']);
  assert.strictEqual(entries.length, 2);

  // Pinning an already pinned entry keeps its first pin time.
  entries = L.pinEntry(entries, 'a', at(2026, 12, 19, 13, 0));
  assert.strictEqual(entries[0].pinnedAt, now.toISOString());

  entries = L.unpinEntry(entries, 'a');
  assert.strictEqual(L.isPinned(entries[0]), false);
  assert.strictEqual(entries[0].pinnedAt, null);
  assert.strictEqual(entries[0].text, 'first');
  assert.deepStrictEqual(L.pinnedEntries(entries), []);
  assert.strictEqual(entries.length, 2);
});

test('pinned entries keep the order they were pinned in, oldest pin first', function () {
  let entries = [
    entry('a', 'alpha', at(2026, 12, 10, 9, 0)),
    entry('b', 'beta', at(2026, 12, 18, 9, 0)),
    entry('c', 'gamma', at(2026, 12, 12, 9, 0))
  ];
  entries = L.pinEntry(entries, 'c', at(2026, 12, 19, 9, 0));
  entries = L.pinEntry(entries, 'a', at(2026, 12, 19, 9, 1));
  entries = L.pinEntry(entries, 'b', at(2026, 12, 19, 9, 2));
  assert.deepStrictEqual(L.pinnedEntries(entries).map(function (e) { return e.id; }), ['c', 'a', 'b']);
  // The list itself still keeps time order for the day groups.
  assert.deepStrictEqual(entries.map(function (e) { return e.id; }), ['a', 'b', 'c']);

  entries = L.unpinEntry(entries, 'a');
  assert.deepStrictEqual(L.pinnedEntries(entries).map(function (e) { return e.id; }), ['c', 'b']);
});

test('export marks pinned lines with * and import restores pins', function () {
  let entries = [
    entry('a', 'first line', at(2026, 12, 18, 8, 0)),
    entry('b', 'second line\nwith two lines', at(2026, 12, 19, 10, 15)),
    entry('c', 'third line', at(2026, 12, 20, 7, 45))
  ];
  entries = L.pinEntry(entries, 'c', at(2026, 12, 19, 9, 30));
  entries = L.pinEntry(entries, 'a', at(2026, 12, 19, 9, 31));
  const file = L.formatExport(entries);
  assert.strictEqual(file, [
    '* 2026-12-18T08:00 | first line',
    '2026-12-19T10:15 | second line\\nwith two lines',
    '* 2026-12-20T07:45 | third line',
    ''
  ].join('\n'));

  const parsed = L.parseExport(file);
  assert.strictEqual(parsed.length, 3);
  assert.deepStrictEqual(L.pinnedEntries(parsed).map(function (e) { return e.text; }), ['first line', 'third line']);

  const result = L.mergeImport([], parsed);
  assert.strictEqual(result.added, 3);
  assert.strictEqual(result.skipped, 0);
  assert.deepStrictEqual(result.entries.map(function (e) { return e.text; }), ['first line', 'second line\nwith two lines', 'third line']);
  assert.deepStrictEqual(result.entries.map(function (e) { return L.isPinned(e); }), [true, false, true]);
  assert.deepStrictEqual(L.pinnedEntries(result.entries).map(function (e) { return e.text; }), ['first line', 'third line']);
});

test('old export files without the pin marker import as unpinned', function () {
  const oldFile = '2026-12-18T08:00 | plain old entry\n2026-12-19T10:15 | another old entry\n';
  const parsed = L.parseExport(oldFile);
  assert.strictEqual(parsed.length, 2);
  assert.strictEqual(L.isPinned(parsed[0]), false);
  assert.strictEqual(parsed[0].pinnedAt, null);

  const result = L.mergeImport([], parsed);
  assert.strictEqual(result.added, 2);
  assert.strictEqual(result.skipped, 0);
  assert.strictEqual(L.pinnedEntries(result.entries).length, 0);
  // Exporting plain entries writes no marker.
  assert.ok(L.formatExport(result.entries).indexOf('* ') === -1);
});

test('importing the same pinned file twice adds nothing the second time', function () {
  let entries = [
    entry('a', 'pinned one', at(2026, 12, 18, 8, 0)),
    entry('b', 'plain one', at(2026, 12, 19, 10, 0))
  ];
  entries = L.pinEntry(entries, 'a', at(2026, 12, 19, 9, 0));
  const parsed = L.parseExport(L.formatExport(entries));

  const first = L.mergeImport([], parsed);
  assert.strictEqual(first.added, 2);
  assert.strictEqual(first.skipped, 0);
  assert.strictEqual(L.pinnedEntries(first.entries).length, 1);

  const second = L.mergeImport(first.entries, parsed);
  assert.strictEqual(second.added, 0);
  assert.strictEqual(second.skipped, 2);
  assert.strictEqual(second.entries.length, 2);
  assert.strictEqual(L.pinnedEntries(second.entries).length, 1);
});

test('imported pins join after pins that are already in the list', function () {
  const existing = L.pinEntry([entry('x', 'old pin', at(2026, 12, 1, 9, 0))], 'x', at(2026, 12, 19, 9, 0));
  const parsed = L.parseExport('* 2026-12-05T09:00 | early entry\n* 2026-12-06T09:00 | later entry\n');
  const result = L.mergeImport(existing, parsed);
  assert.strictEqual(result.added, 2);
  assert.deepStrictEqual(L.pinnedEntries(result.entries).map(function (e) { return e.text; }), ['old pin', 'early entry', 'later entry']);
});

// ---- Months and print sheet data ----

test('month keys work across a year boundary', function () {
  assert.strictEqual(L.monthKey(at(2026, 12, 31, 23, 59)), '2026-12');
  assert.strictEqual(L.monthKey(at(2027, 1, 1, 0, 0)), '2027-01');
  assert.strictEqual(L.monthKey(at(2026, 1, 1, 0, 0).toISOString()), '2026-01');
  assert.strictEqual(L.monthKey(at(2026, 3, 15, 12, 0)), '2026-03');
  assert.strictEqual(L.monthKey(at(2025, 12, 31, 23, 59).toISOString()), '2025-12');
  assert.strictEqual(L.monthKey(at(2026, 1, 1, 0, 0).toISOString()), '2026-01');
});

test('month list has only months with entries, newest first, with readable labels', function () {
  const entries = [
    entry('a', 'january old', at(2025, 1, 10, 9, 0)),
    entry('b', 'december', at(2026, 12, 19, 9, 0)),
    entry('c', 'march', at(2026, 3, 2, 9, 0)),
    entry('d', 'december again', at(2026, 12, 1, 9, 0))
  ];
  assert.deepStrictEqual(L.monthsWithEntries(entries), [
    { key: '2026-12', label: 'December 2026' },
    { key: '2026-03', label: 'March 2026' },
    { key: '2025-01', label: 'January 2025' }
  ]);
  assert.deepStrictEqual(L.monthsWithEntries([]), []);
  assert.strictEqual(L.monthLabel('2026-12'), 'December 2026');
  assert.strictEqual(L.monthLabel('2027-01'), 'January 2027');
  assert.strictEqual(L.monthLabel('2025-12'), 'December 2025');
  assert.strictEqual(L.monthLabel('bad'), '');
});

test('entries for a month come back in date order and only from that month', function () {
  const entries = [
    entry('c', 'december evening', at(2026, 12, 31, 22, 0)),
    entry('a', 'november last day', at(2026, 11, 30, 23, 59)),
    entry('d', 'january next year', at(2027, 1, 1, 0, 1)),
    entry('b', 'december first', at(2026, 12, 1, 6, 30)),
    entry('e', 'december noon', at(2026, 12, 15, 12, 0))
  ];
  assert.deepStrictEqual(L.entriesForMonth(entries, '2026-12').map(function (e) { return e.id; }), ['b', 'e', 'c']);
  assert.deepStrictEqual(L.entriesForMonth(entries, '2026-11').map(function (e) { return e.id; }), ['a']);
  assert.deepStrictEqual(L.entriesForMonth(entries, '2027-01').map(function (e) { return e.id; }), ['d']);
  assert.deepStrictEqual(L.entriesForMonth(entries, '2026-02'), []);
});

test('pinned entries keep their mark in the print data for a month', function () {
  let entries = [
    entry('a', 'plain december entry', at(2026, 12, 1, 9, 0)),
    entry('b', 'pinned december entry', at(2026, 12, 2, 9, 0)),
    entry('c', 'pinned november entry', at(2026, 11, 2, 9, 0))
  ];
  entries = L.pinEntry(entries, 'b', at(2026, 12, 19, 9, 0));
  entries = L.pinEntry(entries, 'c', at(2026, 12, 19, 9, 1));
  const sheet = L.entriesForMonth(entries, '2026-12');
  assert.deepStrictEqual(sheet.map(function (e) { return e.text; }), ['plain december entry', 'pinned december entry']);
  assert.deepStrictEqual(sheet.map(function (e) { return L.isPinned(e); }), [false, true]);
  // Day grouping for the print sheet still works on the month's entries.
  const days = L.groupByDay(sheet);
  assert.deepStrictEqual(days.map(function (g) { return g.heading; }), ['Tue 1 Dec', 'Wed 2 Dec']);
  assert.strictEqual(L.isPinned(days[1].entries[0]), true);
  assert.strictEqual(days[1].entries[0].text, 'pinned december entry');
});

// ---- App shell, manifest and offline files (no browser needed) ----

test('manifest has the right fields and valid icon files', function () {
  const manifest = JSON.parse(readAppFile('manifest.webmanifest'));
  assert.strictEqual(manifest.name, 'Pebbles');
  assert.strictEqual(manifest.short_name, 'Pebbles');
  assert.strictEqual(manifest.description, 'A quiet notebook for small everyday things.');
  assert.strictEqual(manifest.start_url, './');
  assert.strictEqual(manifest.scope, './');
  assert.strictEqual(manifest.display, 'standalone');
  assert.strictEqual(manifest.background_color, '#F7F2E8');
  assert.strictEqual(manifest.theme_color, '#F7F2E8');
  assert.strictEqual(manifest.orientation, 'any');
  assert.ok(Array.isArray(manifest.icons));

  const marks = manifest.icons.map(function (i) { return i.sizes + '|' + (i.purpose || 'any'); });
  assert.ok(marks.indexOf('192x192|any') !== -1, '192 icon');
  assert.ok(marks.indexOf('512x512|any') !== -1, '512 icon');
  assert.ok(marks.indexOf('512x512|maskable') !== -1, 'maskable 512 icon');

  manifest.icons.forEach(function (icon) {
    assert.strictEqual(icon.type, 'image/png');
    const file = path.join(ROOT, icon.src);
    assert.ok(fs.existsSync(file), 'missing icon ' + icon.src);
    const png = fs.readFileSync(file);
    assert.deepStrictEqual(Array.from(png.subarray(0, 8)), [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    assert.strictEqual(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes, 'size of ' + icon.src);
  });
});

test('app shell files exist and the service worker lists them', function () {
  const files = [
    'index.html', 'pebbles.css', 'pebbles.js', 'logic.js', 'sw.js',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
    'icons/icon-maskable-512.png', 'tools/make-icons.js'
  ];
  files.forEach(function (rel) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), 'missing ' + rel);
  });

  const sw = readAppFile('sw.js');
  assert.ok(/const CACHE_VERSION = 'pebbles-[a-z0-9-]+';/.test(sw), 'cache version constant');
  assert.ok(sw.indexOf("'./'") !== -1, 'sw.js should cache ./');
  [
    'index.html', 'pebbles.css', 'pebbles.js', 'logic.js', 'manifest.webmanifest',
    'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
  ].forEach(function (rel) {
    assert.ok(sw.indexOf("'./" + rel + "'") !== -1, 'sw.js should cache ' + rel);
  });
  assert.ok(sw.indexOf('skipWaiting') !== -1, 'uses skipWaiting');
  assert.ok(sw.indexOf('clients.claim') !== -1, 'uses clients.claim');
});

test('index.html links the manifest, theme colour and icons', function () {
  const html = readAppFile('index.html');
  assert.ok(html.indexOf('<meta name="theme-color" content="#F7F2E8">') !== -1, 'theme-color meta');
  assert.ok(html.indexOf('<link rel="manifest" href="manifest.webmanifest">') !== -1, 'manifest link');
  assert.ok(html.indexOf('<link rel="apple-touch-icon" href="icons/icon-192.png">') !== -1, 'apple touch icon');
  assert.ok(html.indexOf('sizes="192x192" href="icons/icon-192.png"') !== -1, '192 icon link');
  assert.ok(html.indexOf('sizes="512x512" href="icons/icon-512.png"') !== -1, '512 icon link');
});

test('app files have no external URLs', function () {
  ['index.html', 'pebbles.css', 'pebbles.js', 'logic.js', 'sw.js', 'manifest.webmanifest'].forEach(function (rel) {
    const text = readAppFile(rel);
    assert.ok(!/https?:\/\//i.test(text), rel + ' should not mention an external URL');
  });
});

// ---- Backups: dated file name, last backup line, gentle nudge ----

test('export file name uses the local date', function () {
  assert.strictEqual(L.exportFileName(at(2026, 12, 20, 23, 59)), 'pebbles-2026-12-20.txt');
  assert.strictEqual(L.exportFileName(at(2027, 1, 5, 0, 0)), 'pebbles-2027-01-05.txt');
  assert.strictEqual(L.exportFileName(at(2026, 3, 9, 12, 0)), 'pebbles-2026-03-09.txt');
  assert.strictEqual(L.exportFileName(at(2026, 12, 20, 8, 0).toISOString()), 'pebbles-2026-12-20.txt');
});

test('last backup line says today, yesterday and days ago', function () {
  const now = at(2026, 12, 20, 12, 0);
  assert.deepStrictEqual(L.backupLines({ at: at(2026, 12, 20, 8, 0).toISOString(), count: 3 }, 3, now), { line: 'Last backup: today', nudge: '' });
  assert.deepStrictEqual(L.backupLines({ at: at(2026, 12, 19, 23, 0).toISOString(), count: 3 }, 3, now), { line: 'Last backup: yesterday', nudge: '' });
  assert.deepStrictEqual(L.backupLines({ at: at(2026, 12, 17, 9, 0).toISOString(), count: 3 }, 3, now), { line: 'Last backup: 3 days ago', nudge: '' });
});

test('no backup record shows no backup yet', function () {
  const now = at(2026, 12, 20, 12, 0);
  assert.deepStrictEqual(L.backupLines(null, 0, now), { line: 'No backup yet', nudge: '' });
  assert.deepStrictEqual(L.backupLines(null, 2, now), { line: 'No backup yet', nudge: 'It is a good day to save a copy.' });
  assert.deepStrictEqual(L.backupLines({}, 2, now), { line: 'No backup yet', nudge: 'It is a good day to save a copy.' });
  assert.deepStrictEqual(L.backupLines({ at: 'not a date', count: 1 }, 2, now), { line: 'No backup yet', nudge: 'It is a good day to save a copy.' });
  // No entries means no nudge, even with an old backup.
  assert.deepStrictEqual(L.backupLines({ at: at(2026, 11, 1, 9, 0).toISOString(), count: 0 }, 0, now), { line: 'Last backup: 49 days ago', nudge: '' });
});

test('nudge starts at exactly 30 days, not at 29', function () {
  const now = at(2026, 12, 20, 12, 0);
  const day29 = L.backupLines({ at: at(2026, 11, 21, 12, 0).toISOString(), count: 1 }, 1, now);
  assert.deepStrictEqual(day29, { line: 'Last backup: 29 days ago', nudge: '' });
  const day30 = L.backupLines({ at: at(2026, 11, 20, 12, 0).toISOString(), count: 1 }, 1, now);
  assert.deepStrictEqual(day30, { line: 'Last backup: 30 days ago', nudge: 'It is a good day to save a copy.' });
  // Same calendar day counts as today, even across midnight hours.
  const sameDay = L.backupLines({ at: at(2026, 12, 20, 0, 5).toISOString(), count: 1 }, 1, at(2026, 12, 20, 23, 55));
  assert.deepStrictEqual(sameDay, { line: 'Last backup: today', nudge: '' });
});

test('nudge is gone right after an export', function () {
  const now = at(2026, 12, 20, 12, 0);
  const old = { at: at(2026, 10, 1, 9, 0).toISOString(), count: 2 };
  const before = L.backupLines(old, 2, now);
  assert.strictEqual(before.line, 'Last backup: 80 days ago');
  assert.strictEqual(before.nudge, 'It is a good day to save a copy.');
  const after = L.backupLines({ at: now.toISOString(), count: 2 }, 2, now);
  assert.deepStrictEqual(after, { line: 'Last backup: today', nudge: '' });
});

test('old saved data without a backup record still loads', function () {
  const oldRaw = JSON.stringify([
    entry('b', 'second old entry', at(2026, 12, 19, 10, 0)),
    entry('a', 'first old entry', at(2026, 12, 18, 9, 0))
  ]);
  const oldData = L.parseStored(oldRaw);
  assert.strictEqual(oldData.blocked, false);
  assert.deepStrictEqual(oldData.entries.map(function (e) { return e.text; }), ['first old entry', 'second old entry']);
  assert.strictEqual(oldData.lastExport, null);
  assert.strictEqual(L.backupLines(oldData.lastExport, oldData.entries.length, at(2026, 12, 20, 12, 0)).line, 'No backup yet');

  // New shape with no lastExport value.
  const noRecord = L.parseStored(JSON.stringify({ entries: [entry('x', 'kept', at(2026, 12, 19, 9, 0))] }));
  assert.strictEqual(noRecord.entries.length, 1);
  assert.strictEqual(noRecord.lastExport, null);

  // Round trip keeps entries and the backup record.
  const savedAt = at(2026, 12, 20, 11, 0);
  const again = L.parseStored(L.formatStored(oldData.entries, { at: savedAt, count: 2 }));
  assert.strictEqual(again.entries.length, 2);
  assert.deepStrictEqual(again.lastExport, { at: savedAt.toISOString(), count: 2 });

  assert.strictEqual(L.parseStored('{oops').blocked, true);
  assert.strictEqual(L.parseStored(null).blocked, false);
});

// ---- Year at a glance: day counts, year list, month grids ----

test('day counts group entries by local day key', function () {
  const entries = [
    entry('a', 'one', at(2026, 12, 18, 9, 0)),
    entry('b', 'two', at(2026, 12, 19, 8, 0)),
    entry('c', 'three', at(2026, 12, 19, 12, 0)),
    entry('d', 'four', at(2026, 12, 19, 23, 59)),
    entry('e', 'five', at(2026, 12, 20, 0, 0)),
    { id: 'bad', text: 'bad time', time: 'not a date' }
  ];
  assert.deepStrictEqual(L.dayCounts(entries), {
    '2026-12-18': 1,
    '2026-12-19': 3,
    '2026-12-20': 1
  });
  assert.deepStrictEqual(L.dayCounts([]), {});
});

test('year list is oldest first and splits at the year edge', function () {
  const entries = [
    entry('a', 'new year late', at(2026, 1, 1, 0, 0)),
    entry('b', 'old year last minute', at(2025, 12, 31, 23, 59)),
    entry('c', 'middle', at(2024, 6, 15, 12, 0)),
    entry('d', 'later again', at(2026, 12, 19, 9, 0)),
    entry('e', 'earliest', at(2024, 1, 1, 0, 0)),
    { id: 'bad', text: 'bad time', time: '' }
  ];
  assert.deepStrictEqual(L.yearsWithEntries(entries), [2024, 2025, 2026]);
  assert.deepStrictEqual(L.yearsWithEntries([]), []);
});

test('February in a leap year has 29 days and starts on the right weekday', function () {
  const grid = L.monthGrid(2028, 2, at(2028, 2, 10, 12, 0));
  assert.strictEqual(grid.year, 2028);
  assert.strictEqual(grid.month, 2);
  assert.strictEqual(grid.firstWeekday, 2); // 1 Feb 2028 is a Tuesday
  assert.strictEqual(grid.daysInMonth, 29);
  assert.strictEqual(grid.rows, 5);
  assert.strictEqual(grid.weeks[0][0], null);
  assert.strictEqual(grid.weeks[0][1], null);
  assert.strictEqual(grid.weeks[0][2].day, 1);
  const days = grid.weeks.flat().filter(Boolean);
  assert.strictEqual(days.length, 29);
  assert.strictEqual(days[28].day, 29);
  assert.strictEqual(days[28].key, '2028-02-29');
  assert.strictEqual(grid.weeks.every(function (w) { return w.length === 7; }), true);
});

test('a month starting on Sunday has no leading blank, one starting on Monday has one', function () {
  const feb = L.monthGrid(2026, 2, at(2026, 2, 10, 12, 0));
  assert.strictEqual(feb.firstWeekday, 0); // 1 Feb 2026 is a Sunday
  assert.strictEqual(feb.weeks[0][0].day, 1);
  assert.strictEqual(feb.weeks[0][6].day, 7);

  const jun = L.monthGrid(2026, 6, at(2026, 6, 10, 12, 0));
  assert.strictEqual(jun.firstWeekday, 1); // 1 Jun 2026 is a Monday
  assert.strictEqual(jun.weeks[0][0], null);
  assert.strictEqual(jun.weeks[0][1].day, 1);
  assert.strictEqual(jun.weeks[0][6].day, 6);
});

test('month grids use whole week rows, from 4 up to 6', function () {
  // Feb 2026: starts Sunday, 28 days, exactly 4 rows.
  const feb = L.monthGrid(2026, 2, at(2026, 12, 19, 12, 0));
  assert.strictEqual(feb.rows, 4);
  assert.strictEqual(feb.weeks.length, 4);
  // Aug 2026: starts Saturday, 31 days, needs 6 rows.
  const aug = L.monthGrid(2026, 8, at(2026, 12, 19, 12, 0));
  assert.strictEqual(aug.firstWeekday, 6);
  assert.strictEqual(aug.rows, 6);
  assert.strictEqual(aug.weeks[4][6].day, 29);
  assert.strictEqual(aug.weeks[5][0].day, 30);
  assert.strictEqual(aug.weeks[5][1].day, 31);
  assert.strictEqual(aug.weeks[5][2], null);
  // Every month of the year has whole rows of 7 slots and the right day count.
  for (let m = 1; m <= 12; m++) {
    const g = L.monthGrid(2026, m, at(2026, 12, 19, 12, 0));
    assert.strictEqual(g.weeks.every(function (w) { return w.length === 7; }), true);
    assert.strictEqual(g.weeks.flat().filter(Boolean).length, g.daysInMonth);
    assert.strictEqual(g.weeks[0].slice(0, g.firstWeekday).every(function (c) { return c === null; }), true);
  }
});

test('today is marked in its month grid and later days are future', function () {
  const now = at(2026, 12, 19, 12, 0);
  const grid = L.monthGrid(2026, 12, now);
  const cells = grid.weeks.flat().filter(Boolean);
  const todays = cells.filter(function (c) { return c.isToday; });
  assert.strictEqual(todays.length, 1);
  assert.strictEqual(todays[0].day, 19);
  assert.strictEqual(todays[0].key, '2026-12-19');
  assert.strictEqual(todays[0].isFuture, false);
  cells.forEach(function (c) {
    assert.strictEqual(c.isFuture, c.day > 19, 'future flag for day ' + c.day);
  });
  // Today is not marked in another month, and days before the year are not future.
  const other = L.monthGrid(2026, 11, now).weeks.flat().filter(Boolean);
  assert.strictEqual(other.some(function (c) { return c.isToday; }), false);
  assert.strictEqual(other.every(function (c) { return c.isFuture === false; }), true);
  // If today is in another year, the whole month is future and nothing is today.
  const later = L.monthGrid(2026, 12, at(2025, 12, 19, 12, 0)).weeks.flat().filter(Boolean);
  assert.strictEqual(later.some(function (c) { return c.isToday; }), false);
  assert.strictEqual(later.every(function (c) { return c.isFuture; }), true);
});

test('day summary and filter line use plain English', function () {
  assert.strictEqual(L.daySummary('2026-12-19', 3), 'Sat 19 Dec 2026, 3 pebbles');
  assert.strictEqual(L.daySummary('2026-12-19', 1), 'Sat 19 Dec 2026, 1 pebble');
  assert.strictEqual(L.daySummary('2026-12-19', 0), 'Sat 19 Dec 2026, 0 pebbles');
  assert.strictEqual(L.daySummary('bad', 3), '');
  const now = at(2026, 12, 19, 12, 0);
  assert.strictEqual(L.dayFilterLabel('2026-12-19', now), 'showing Sat 19 Dec');
  assert.strictEqual(L.dayFilterLabel('2024-12-19', now), 'showing Thu 19 Dec 2024');
});

// ---- Edit an entry ----

test('editEntry changes only the text and keeps date, pin and place', function () {
  const entries = [
    entry('a', 'first', at(2026, 12, 18, 8, 0)),
    L.pinEntry([entry('b', 'second', at(2026, 12, 19, 10, 12))], 'b', at(2026, 12, 19, 9, 0))[0],
    entry('c', 'third', at(2026, 12, 20, 7, 45))
  ];
  const result = L.editEntry(entries, 'b', 'second, fixed');
  assert.strictEqual(result.changed, true);
  assert.deepStrictEqual(result.entries.map(function (e) { return e.id; }), ['a', 'b', 'c']);
  assert.deepStrictEqual(result.entries.map(function (e) { return e.text; }), ['first', 'second, fixed', 'third']);
  // Same date and time.
  assert.strictEqual(result.entries[1].time, entries[1].time);
  // Same pin.
  assert.strictEqual(result.entries[1].pinnedAt, entries[1].pinnedAt);
  assert.strictEqual(L.isPinned(result.entries[1]), true);
  assert.deepStrictEqual(result.entries.map(function (e) { return e.time; }), entries.map(function (e) { return e.time; }));
  // The original list is not touched.
  assert.strictEqual(entries[1].text, 'second');
});

test('editEntry trims text like a new entry and rejects empty text', function () {
  const entries = [
    entry('a', 'one', at(2026, 12, 18, 8, 0)),
    entry('b', 'two', at(2026, 12, 19, 10, 0))
  ];
  const lined = L.editEntry(entries, 'a', '  hi\r\nthere  ');
  assert.strictEqual(lined.changed, true);
  assert.strictEqual(lined.entries[0].text, 'hi\nthere');

  ['', '   ', '\n\t  '].forEach(function (blank) {
    const r = L.editEntry(entries, 'a', blank);
    assert.strictEqual(r.changed, false, 'empty text must not save: ' + JSON.stringify(blank));
    assert.deepStrictEqual(r.entries, entries);
  });

  // Same words: nothing changed.
  const same = L.editEntry(entries, 'a', '  one  ');
  assert.strictEqual(same.changed, false);
  assert.deepStrictEqual(same.entries, entries);
});

test('editEntry with an unknown id leaves the list unchanged', function () {
  const entries = [
    entry('a', 'one', at(2026, 12, 18, 8, 0)),
    entry('b', 'two', at(2026, 12, 19, 10, 0))
  ];
  const result = L.editEntry(entries, 'missing', 'new words');
  assert.strictEqual(result.changed, false);
  assert.deepStrictEqual(result.entries, entries);
  assert.strictEqual(result.entries[0].text, 'one');
  assert.strictEqual(result.entries[1].text, 'two');
});

test('export after an edit shows the new words', function () {
  const entries = [
    entry('a', 'before words', at(2026, 12, 18, 8, 0)),
    entry('b', 'other words', at(2026, 12, 19, 10, 15))
  ];
  const edited = L.editEntry(entries, 'a', '  after\nwords  ');
  const text = L.formatExport(edited.entries);
  assert.strictEqual(text, '2026-12-18T08:00 | after\\nwords\n2026-12-19T10:15 | other words\n');
  assert.ok(text.indexOf('before words') === -1);
  // A pinned entry stays pinned in the export after an edit.
  let pinned = L.pinEntry(entries, 'b', at(2026, 12, 19, 9, 0));
  pinned = L.editEntry(pinned, 'b', 'new pinned words').entries;
  assert.ok(L.formatExport(pinned).indexOf('* 2026-12-19T10:15 | new pinned words') !== -1);
});

// ---- Summary ----

console.log('');
console.log(passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
