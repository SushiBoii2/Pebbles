/* Pebbles tests for tapping a word to search. Run with: node test-words.js */
'use strict';

const assert = require('assert');
const L = require('./logic.js');

function run(h) {
  const test = h.test;
  const at = h.at;
  const entry = h.entry;

  test('choosing a word gives that text for the search box', function () {
    assert.strictEqual(L.wordSearch('', 'rain'), 'rain');
    assert.strictEqual(L.wordSearch('   ', 'rain'), 'rain');
    assert.strictEqual(L.wordSearch('coffee', 'rain'), 'rain');
    assert.strictEqual(L.wordSearch(null, 'rain'), 'rain');
    // The chosen word filters the thread exactly like typing it in search.
    const entries = [
      entry('a', 'rain on the roof', at(2026, 12, 19, 9, 0)),
      entry('b', 'warm coffee', at(2026, 12, 19, 10, 0)),
      entry('c', 'more RAIN later', at(2026, 12, 18, 10, 0))
    ];
    assert.deepStrictEqual(L.filterEntries(entries, L.wordSearch('', 'rain')).map(function (e) { return e.id; }), ['a', 'c']);
  });

  test('choosing the same word again clears the search', function () {
    assert.strictEqual(L.wordSearch('rain', 'rain'), '');
    assert.strictEqual(L.wordSearch('  rain  ', 'rain'), '');
    assert.strictEqual(L.wordSearch('Rain', 'rain'), '');
    assert.strictEqual(L.filterEntries([entry('a', 'rain', at(2026, 12, 19, 9, 0))], L.wordSearch('rain', 'rain')).length, 1);
  });

  test('choosing a different word replaces the search', function () {
    assert.strictEqual(L.wordSearch('rain', 'coffee'), 'coffee');
    assert.strictEqual(L.wordSearch('rainy', 'rain'), 'rain');
    assert.strictEqual(L.wordSearch('rain', 'coffee'), 'coffee');
  });

  test('typing something else drops the active word', function () {
    assert.strictEqual(L.isActiveWord('rain', 'rain'), true);
    assert.strictEqual(L.isActiveWord('  Rain  ', 'rain'), true);
    // Anything other than exactly that word is not active.
    assert.strictEqual(L.isActiveWord('rainy', 'rain'), false);
    assert.strictEqual(L.isActiveWord('rai', 'rain'), false);
    assert.strictEqual(L.isActiveWord('rain rain', 'rain'), false);
    assert.strictEqual(L.isActiveWord('coffee', 'rain'), false);
    assert.strictEqual(L.isActiveWord('', 'rain'), false);
    assert.strictEqual(L.isActiveWord('rain', ''), false);
    // A word kept when the box is cleared by the Clear button is no longer active.
    assert.strictEqual(L.isActiveWord('', 'rain'), false);
    // A chosen word is active, then a typed change drops it.
    const chosen = L.wordSearch('', 'rain');
    assert.strictEqual(L.isActiveWord(chosen, 'rain'), true);
    assert.strictEqual(L.isActiveWord(chosen + 's', 'rain'), false);
  });
}

module.exports = run;

// Run on its own with: node test-words.js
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
