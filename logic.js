/* Pebbles pure logic. No DOM, no storage, no network. Works in the browser and in Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PebblesLogic = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DAY_MS = 24 * 60 * 60 * 1000;
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  // Common words that are skipped in the word list.
  const STOP_WORDS = new Set([
    'the', 'and', 'was', 'that', 'this', 'with', 'for', 'you', 'have', 'just', 'from',
    'but', 'not', 'are', 'were', 'had', 'has', 'her', 'his', 'him', 'she', 'they',
    'them', 'then', 'than', 'been', 'being', 'will', 'would', 'could', 'should', 'can',
    'did', 'does', 'done', 'all', 'any', 'some', 'into', 'onto', 'out', 'off', 'over',
    'under', 'about', 'there', 'here', 'when', 'what', 'which', 'who', 'how', 'why',
    'its', 'your', 'our', 'their', 'my', 'me', 'we', 'us', 'he', 'am', 'is', 'be',
    'at', 'on', 'in', 'to', 'of', 'as', 'by', 'or', 'if', 'so', 'no', 'up', 'do',
    'too', 'very', 'also', 'more', 'most', 'much', 'many', 'only', 'other', 'another',
    'after', 'before', 'because', 'while', 'where', 'both', 'each', 'few', 'own',
    'same', 'such', 'nor', 'don', 'doesn', 'didn', 'isn', 'wasn', 'aren', 'weren',
    'couldn', 'wouldn', 'shouldn', 'haven', 'hasn', 'hadn', 'won'
  ]);

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toMs(value) {
    if (value instanceof Date) return value.getTime();
    return Date.parse(value);
  }

  function makeId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'e-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function byTime(a, b) {
    const diff = toMs(a.time) - toMs(b.time);
    if (diff !== 0) return diff;
    return String(a.id).localeCompare(String(b.id));
  }

  // Make a new entry. Text is trimmed at the ends. Inner newlines stay.
  function createEntry(text, now, id) {
    const when = now === undefined ? new Date() : now;
    const clean = String(text).replace(/\r\n?/g, '\n').trim();
    return {
      id: id || makeId(),
      text: clean,
      time: new Date(toMs(when)).toISOString(),
      pinnedAt: null
    };
  }

  // Local day key, like "2026-12-20".
  function dayKey(value) {
    const d = value instanceof Date ? value : new Date(toMs(value));
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  // Day heading, like "Sat 20 Dec".
  function formatDayHeading(value) {
    const d = value instanceof Date ? value : new Date(toMs(value));
    return WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
  }

  // Local time, like "09:05".
  function formatTime(value) {
    const d = value instanceof Date ? value : new Date(toMs(value));
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  // Local stamp for export, like "2026-12-20T09:05".
  function formatStamp(value) {
    const d = value instanceof Date ? value : new Date(toMs(value));
    return dayKey(d) + 'T' + formatTime(d);
  }

  // Local month key, like "2026-12".
  function monthKey(value) {
    const d = value instanceof Date ? value : new Date(toMs(value));
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }

  // Readable month label for a month key, like "December 2026".
  function monthLabel(key) {
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(key));
    if (!m) return '';
    return MONTHS_FULL[Number(m[2]) - 1] + ' ' + m[1];
  }

  // Months that have at least one entry, newest first, each with a readable label.
  function monthsWithEntries(entries) {
    const seen = new Set();
    const keys = [];
    for (let i = 0; i < entries.length; i++) {
      const t = toMs(entries[i].time);
      if (isNaN(t)) continue;
      const key = monthKey(new Date(t));
      if (seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
    keys.sort(function (a, b) { return a < b ? 1 : a > b ? -1 : 0; });
    return keys.map(function (key) { return { key: key, label: monthLabel(key) }; });
  }

  // One month's entries in date order, oldest first. Pins stay on the entries.
  function entriesForMonth(entries, key) {
    return entries.filter(function (entry) {
      const t = toMs(entry.time);
      return !isNaN(t) && monthKey(new Date(t)) === key;
    }).sort(byTime);
  }

  // Export entries as plain text, oldest first: "YYYY-MM-DDTHH:MM | text".
  // Pinned entries get a leading "* " before the date.
  // Newlines inside the text are written as "\n".
  function formatExport(entries) {
    const lines = entries.slice().sort(byTime).map(function (entry) {
      const text = String(entry.text)
        .replace(/\r\n?/g, '\n')
        .replace(/\n/g, '\\n');
      const mark = isPinned(entry) ? '* ' : '';
      return mark + formatStamp(entry.time) + ' | ' + text;
    });
    return lines.length ? lines.join('\n') + '\n' : '';
  }

  // Read an exported file back into entries. Bad lines are skipped.
  // A leading "* " marks a pinned entry. Older files without it import as unpinned.
  function parseExport(content) {
    const out = [];
    const lines = String(content == null ? '' : content).replace(/^\uFEFF/, '').split(/\r?\n/);
    let pinSeq = 0;
    for (let i = 0; i < lines.length; i++) {
      const m = /^(\* )?(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}) \| (.*)$/.exec(lines[i]);
      if (!m) continue;
      const pinned = m[1] === '* ';
      const year = Number(m[2]);
      const month = Number(m[3]);
      const day = Number(m[4]);
      const hour = Number(m[5]);
      const minute = Number(m[6]);
      const date = new Date(year, month - 1, day, hour, minute, 0, 0);
      if (
        date.getFullYear() !== year || date.getMonth() !== month - 1 ||
        date.getDate() !== day || date.getHours() !== hour || date.getMinutes() !== minute
      ) {
        continue;
      }
      const text = m[7].replace(/\\n/g, '\n');
      if (!text.trim()) continue;
      out.push({
        id: makeId(),
        text: text,
        time: date.toISOString(),
        pinnedAt: pinned ? new Date(++pinSeq).toISOString() : null
      });
    }
    return out;
  }

  // ---- Pins ----

  // An entry is pinned when it has a valid pinnedAt time.
  function isPinned(entry) {
    return !!(entry && typeof entry.pinnedAt === 'string' && !isNaN(Date.parse(entry.pinnedAt)));
  }

  // Pinned entries, oldest pin first.
  function pinnedEntries(entries) {
    return entries.filter(isPinned).sort(function (a, b) {
      const diff = Date.parse(a.pinnedAt) - Date.parse(b.pinnedAt);
      if (diff !== 0) return diff;
      return byTime(a, b);
    });
  }

  // Pin one entry. An entry that is already pinned keeps its first pin time.
  function pinEntry(entries, id, now) {
    const when = now === undefined ? new Date() : now;
    const pinnedAt = new Date(toMs(when)).toISOString();
    return entries.map(function (entry) {
      if (entry.id !== id || isPinned(entry)) return entry;
      return { id: entry.id, text: entry.text, time: entry.time, pinnedAt: pinnedAt };
    });
  }

  // Unpin one entry. The entry stays in the list.
  function unpinEntry(entries, id) {
    return entries.map(function (entry) {
      if (entry.id !== id) return entry;
      return { id: entry.id, text: entry.text, time: entry.time, pinnedAt: null };
    });
  }

  // Two entries count as the same when the minute and the text are equal.
  // Export keeps minutes only, so this also catches an export re-imported into the same list.
  function entryKey(entry) {
    return Math.floor(toMs(entry.time) / 60000) + '\u0000' + entry.text;
  }

  // Add only entries that are not already there. Same id, or same time and text, means a duplicate.
  // Pins are kept. New pins join after pins that are already in the list, in file order.
  function mergeImport(existing, incoming) {
    const ids = new Set();
    const keys = new Set();
    const merged = [];
    let maxPin = 0;
    for (let i = 0; i < existing.length; i++) {
      merged.push(existing[i]);
      ids.add(existing[i].id);
      keys.add(entryKey(existing[i]));
      if (isPinned(existing[i])) maxPin = Math.max(maxPin, Date.parse(existing[i].pinnedAt));
    }
    let added = 0;
    let skipped = 0;
    let pinSeq = 0;
    for (let i = 0; i < incoming.length; i++) {
      const item = incoming[i];
      if (!item || typeof item.text !== 'string' || !item.text.trim() || isNaN(toMs(item.time))) {
        skipped++;
        continue;
      }
      const entry = {
        id: item.id || makeId(),
        text: item.text,
        time: new Date(toMs(item.time)).toISOString(),
        pinnedAt: null
      };
      const key = entryKey(entry);
      if (ids.has(entry.id) || keys.has(key)) {
        skipped++;
        continue;
      }
      if (isPinned(item)) entry.pinnedAt = new Date(maxPin + (++pinSeq)).toISOString();
      ids.add(entry.id);
      keys.add(key);
      merged.push(entry);
      added++;
    }
    merged.sort(byTime);
    return { entries: merged, added: added, skipped: skipped };
  }

  // Count words of 3 or more letters across the last 30 days.
  // Skips common words. Returns the top `limit` as [{ word, count }].
  function topWords(entries, now, limit) {
    const nowMs = toMs(now === undefined ? new Date() : now);
    const fromMs = nowMs - 30 * DAY_MS;
    const max = limit === undefined ? 12 : limit;
    const counts = new Map();
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const t = toMs(entry.time);
      if (!(t >= fromMs && t <= nowMs)) continue;
      const text = String(entry.text).normalize('NFC').toLowerCase();
      const words = text.match(/\p{L}+/gu) || [];
      for (let j = 0; j < words.length; j++) {
        const word = words[j];
        if (word.length < 3 || STOP_WORDS.has(word)) continue;
        counts.set(word, (counts.get(word) || 0) + 1);
      }
    }
    const list = [];
    counts.forEach(function (count, word) {
      list.push({ word: word, count: count });
    });
    list.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
    });
    return list.slice(0, max);
  }

  // Case-insensitive text search. Empty query returns all entries.
  function filterEntries(entries, query) {
    const q = String(query == null ? '' : query).trim().toLowerCase();
    if (!q) return entries.slice();
    return entries.filter(function (entry) {
      return String(entry.text).toLowerCase().includes(q);
    });
  }

  // Search text after choosing a word from the word list.
  // The same word again clears the search; a different word replaces it.
  function wordSearch(query, word) {
    const w = String(word == null ? '' : word).trim();
    if (!w) return String(query == null ? '' : query);
    return isActiveWord(query, w) ? '' : w;
  }

  // True when the search box holds exactly this word (ignoring case and outer spaces).
  function isActiveWord(query, word) {
    const w = String(word == null ? '' : word).trim().toLowerCase();
    if (!w) return false;
    return String(query == null ? '' : query).trim().toLowerCase() === w;
  }

  // Group entries under day headings, oldest first.
  function groupByDay(entries) {
    const sorted = entries.slice().sort(byTime);
    const groups = [];
    let current = null;
    for (let i = 0; i < sorted.length; i++) {
      const entry = sorted[i];
      const date = new Date(toMs(entry.time));
      const key = dayKey(date);
      if (!current || current.key !== key) {
        current = { key: key, heading: formatDayHeading(date), date: date.toISOString(), entries: [] };
        groups.push(current);
      }
      current.entries.push(entry);
    }
    return groups;
  }

  // Entries from the same date in earlier years, oldest first.
  function onThisDay(entries, now) {
    const n = now instanceof Date ? now : new Date(toMs(now));
    const month = n.getMonth();
    const date = n.getDate();
    const year = n.getFullYear();
    return entries.filter(function (entry) {
      const d = new Date(toMs(entry.time));
      return d.getMonth() === month && d.getDate() === date && d.getFullYear() < year;
    }).sort(byTime);
  }

  function isFromToday(entry, now) {
    return dayKey(entry.time) === dayKey(now instanceof Date ? now : new Date(toMs(now)));
  }

  // Pick one entry that is not from today. Older entries get more weight.
  // `excludeId` avoids showing the same entry twice. Returns null when there is none.
  function pickFromBefore(entries, now, rng, excludeId) {
    const random = rng || Math.random;
    const n = now instanceof Date ? now : new Date(toMs(now));
    const todayStart = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    let pool = entries.filter(function (entry) {
      return !isFromToday(entry, n);
    });
    if (excludeId) {
      const others = pool.filter(function (entry) { return entry.id !== excludeId; });
      if (others.length) pool = others;
    }
    if (!pool.length) return null;
    let total = 0;
    const weights = pool.map(function (entry) {
      const d = new Date(toMs(entry.time));
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const ageDays = Math.max(0, Math.round((todayStart - dayStart) / DAY_MS));
      const weight = 1 + ageDays;
      total += weight;
      return weight;
    });
    let roll = random() * total;
    for (let i = 0; i < pool.length; i++) {
      roll -= weights[i];
      if (roll < 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  // ---- Backups: dated file name, last backup line, gentle nudge ----

  const NUDGE_AFTER_DAYS = 30;
  const BACKUP_NUDGE = 'It is a good day to save a copy.';

  // Export file name with the local date, like "pebbles-2026-12-20.txt".
  function exportFileName(value) {
    const d = value === undefined ? new Date() : (value instanceof Date ? value : new Date(toMs(value)));
    return 'pebbles-' + dayKey(d) + '.txt';
  }

  // Whole local calendar days from one time to another. 0 means the same day.
  function daysBetween(from, to) {
    const a = new Date(toMs(from));
    const b = new Date(toMs(to));
    const startA = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
    const startB = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
    return Math.max(0, Math.round((startB - startA) / DAY_MS));
  }

  // A usable last export record is { at: time, count: number }. Anything else means no backup.
  function cleanBackup(value) {
    if (!value || typeof value !== 'object') return null;
    const t = toMs(value.at);
    if (isNaN(t)) return null;
    const count = Number(value.count);
    return { at: new Date(t).toISOString(), count: isFinite(count) && count >= 0 ? Math.floor(count) : 0 };
  }

  // Lines for the "Your data" card.
  // Returns { line, nudge }. `line` is "Last backup: ..." or "No backup yet".
  // `nudge` is "" unless there are entries and either there is no backup or the last one is 30+ days old.
  function backupLines(lastExport, entryCount, now) {
    const n = now === undefined ? new Date() : (now instanceof Date ? now : new Date(toMs(now)));
    const record = cleanBackup(lastExport);
    const count = Math.max(0, Math.floor(Number(entryCount) || 0));
    if (!record) {
      return { line: 'No backup yet', nudge: count > 0 ? BACKUP_NUDGE : '' };
    }
    const days = daysBetween(record.at, n);
    let line = 'Last backup: ' + days + ' days ago';
    if (days === 0) line = 'Last backup: today';
    else if (days === 1) line = 'Last backup: yesterday';
    const nudge = count > 0 && days >= NUDGE_AFTER_DAYS ? BACKUP_NUDGE : '';
    return { line: line, nudge: nudge };
  }

  // Read saved browser data. Accepts the old shape (a plain list of entries)
  // and the new shape ({ entries, lastExport }). A missing or bad backup record means no backup yet.
  function parseStored(raw) {
    if (raw == null || raw === '') return { entries: [], lastExport: null, blocked: false };
    let data;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      return { entries: [], lastExport: null, blocked: true };
    }
    let list;
    let lastExport = null;
    if (Array.isArray(data)) {
      list = data;
    } else if (data && typeof data === 'object' && Array.isArray(data.entries)) {
      list = data.entries;
      lastExport = cleanBackup(data.lastExport);
    } else {
      return { entries: [], lastExport: null, blocked: false };
    }
    const entries = list.filter(function (e) {
      return e && typeof e.id === 'string' && typeof e.text === 'string' &&
        typeof e.time === 'string' && !isNaN(Date.parse(e.time));
    }).sort(function (a, b) { return Date.parse(a.time) - Date.parse(b.time); });
    return { entries: entries, lastExport: lastExport, blocked: false };
  }

  // Shape saved back to browser storage.
  function formatStored(entries, lastExport) {
    return JSON.stringify({ entries: entries, lastExport: cleanBackup(lastExport) });
  }

  // Change one entry's text by id. Trims the text the same way a new entry is trimmed.
  // Empty text (or only spaces) and an unknown id leave the list as it was.
  // Returns { entries, changed }. Date, time, pin and list order stay the same.
  function editEntry(entries, id, text) {
    const clean = String(text == null ? '' : text).replace(/\r\n?/g, '\n').trim();
    if (!clean) return { entries: entries, changed: false };
    let index = -1;
    for (let i = 0; i < entries.length; i++) {
      if (entries[i] && entries[i].id === id) { index = i; break; }
    }
    if (index === -1) return { entries: entries, changed: false };
    if (entries[index].text === clean) return { entries: entries, changed: false };
    const next = entries.slice();
    next[index] = Object.assign({}, entries[index], { text: clean });
    return { entries: next, changed: true };
  }

  // ---- Year at a glance: day counts, years, month grids ----

  // Number of entries per local day key, like { '2026-12-19': 3 }.
  function dayCounts(entries) {
    const counts = {};
    for (let i = 0; i < entries.length; i++) {
      const t = toMs(entries[i].time);
      if (isNaN(t)) continue;
      const key = dayKey(new Date(t));
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }

  // Years that have at least one entry, oldest first.
  function yearsWithEntries(entries) {
    const seen = new Set();
    for (let i = 0; i < entries.length; i++) {
      const t = toMs(entries[i].time);
      if (isNaN(t)) continue;
      seen.add(new Date(t).getFullYear());
    }
    const list = [];
    seen.forEach(function (y) { list.push(y); });
    list.sort(function (a, b) { return a - b; });
    return list;
  }

  // Read a local day key like "2026-12-19" back into a Date. Bad keys give null.
  function parseDayKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key));
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return d;
  }

  // One month as whole week rows of 7 slots. Blank slots are null.
  // Each day slot is { day, key, isToday, isFuture }. month is 1 to 12.
  function monthGrid(year, month, now) {
    const y = Math.floor(Number(year));
    const mo = Math.floor(Number(month));
    const n = now === undefined ? new Date() : (now instanceof Date ? now : new Date(toMs(now)));
    const todayKey = dayKey(n);
    const first = new Date(y, mo - 1, 1);
    const firstWeekday = first.getDay();
    const daysInMonth = new Date(y, mo, 0).getDate();
    const prefix = String(y) + '-' + pad2(mo) + '-';
    const slots = [];
    for (let i = 0; i < firstWeekday; i++) slots.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const key = prefix + pad2(d);
      slots.push({ day: d, key: key, isToday: key === todayKey, isFuture: key > todayKey });
    }
    while (slots.length % 7 !== 0) slots.push(null);
    const weeks = [];
    for (let i = 0; i < slots.length; i += 7) weeks.push(slots.slice(i, i + 7));
    return {
      year: y,
      month: mo,
      firstWeekday: firstWeekday,
      daysInMonth: daysInMonth,
      rows: weeks.length,
      weeks: weeks
    };
  }

  // Full day label, like "Sat 19 Dec 2026". Accepts a day key, a Date or a time value.
  function formatDayLong(value) {
    let d = null;
    if (typeof value === 'string') d = parseDayKey(value);
    if (!d) d = value instanceof Date ? value : new Date(toMs(value));
    return WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  // Plain word for a count: "1 pebble", "3 pebbles", "0 pebbles".
  function pebbleCount(count) {
    const c = Math.max(0, Math.floor(Number(count) || 0));
    return c === 1 ? '1 pebble' : c + ' pebbles';
  }

  // Line for a day, like "Sat 19 Dec 2026, 3 pebbles".
  function daySummary(key, count) {
    const d = parseDayKey(key);
    if (!d) return '';
    return formatDayLong(d) + ', ' + pebbleCount(count);
  }

  // ---- A year ago today ----

  // Entries written on the same day and month in an earlier year.
  // Picks the newest earlier year that has such an entry. Returns { year, entries },
  // with entries oldest first. Today's entries and the current year never count.
  // 29 Feb only matches years that really have a 29 Feb, because the date has to exist.
  function yearAgoEntries(entries, now) {
    const n = now === undefined ? new Date() : (now instanceof Date ? now : new Date(toMs(now)));
    const month = n.getMonth();
    const day = n.getDate();
    const year = n.getFullYear();
    let bestYear = null;
    for (let i = 0; i < entries.length; i++) {
      const t = toMs(entries[i].time);
      if (isNaN(t)) continue;
      const d = new Date(t);
      if (d.getMonth() !== month || d.getDate() !== day) continue;
      const y = d.getFullYear();
      if (y >= year) continue;
      if (bestYear === null || y > bestYear) bestYear = y;
    }
    if (bestYear === null) return { year: null, entries: [] };
    const list = entries.filter(function (entry) {
      const t = toMs(entry.time);
      if (isNaN(t)) return false;
      const d = new Date(t);
      return d.getFullYear() === bestYear && d.getMonth() === month && d.getDate() === day;
    }).sort(byTime);
    return { year: bestYear, entries: list };
  }

  // Next position in a list, wrapping back to the first after the last. 0 when the list is empty.
  function nextEntryIndex(index, length) {
    const n = Math.max(0, Math.floor(Number(length) || 0));
    if (n === 0) return 0;
    const i = Math.floor(Number(index) || 0);
    return (((i % n) + n) + 1) % n;
  }

  // Filter line for a day, like "showing Sat 19 Dec". Adds the year when it is not this year.
  function dayFilterLabel(key, now) {
    const d = parseDayKey(key);
    if (!d) return '';
    const n = now === undefined ? new Date() : (now instanceof Date ? now : new Date(toMs(now)));
    let text = 'showing ' + WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    if (d.getFullYear() !== n.getFullYear()) text += ' ' + d.getFullYear();
    return text;
  }

  return {
    DAY_MS: DAY_MS,
    STOP_WORDS: STOP_WORDS,
    NUDGE_AFTER_DAYS: NUDGE_AFTER_DAYS,
    BACKUP_NUDGE: BACKUP_NUDGE,
    exportFileName: exportFileName,
    backupLines: backupLines,
    parseStored: parseStored,
    formatStored: formatStored,
    makeId: makeId,
    createEntry: createEntry,
    dayKey: dayKey,
    formatDayHeading: formatDayHeading,
    formatTime: formatTime,
    formatStamp: formatStamp,
    monthKey: monthKey,
    monthLabel: monthLabel,
    monthsWithEntries: monthsWithEntries,
    entriesForMonth: entriesForMonth,
    formatExport: formatExport,
    parseExport: parseExport,
    entryKey: entryKey,
    isPinned: isPinned,
    pinnedEntries: pinnedEntries,
    pinEntry: pinEntry,
    unpinEntry: unpinEntry,
    mergeImport: mergeImport,
    topWords: topWords,
    filterEntries: filterEntries,
    wordSearch: wordSearch,
    isActiveWord: isActiveWord,
    groupByDay: groupByDay,
    onThisDay: onThisDay,
    isFromToday: isFromToday,
    pickFromBefore: pickFromBefore,
    editEntry: editEntry,
    dayCounts: dayCounts,
    yearsWithEntries: yearsWithEntries,
    monthGrid: monthGrid,
    formatDayLong: formatDayLong,
    pebbleCount: pebbleCount,
    daySummary: daySummary,
    dayFilterLabel: dayFilterLabel,
    yearAgoEntries: yearAgoEntries,
    nextEntryIndex: nextEntryIndex
  };
});
