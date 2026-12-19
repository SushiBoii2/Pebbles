/* Pebbles UI. Uses localStorage only. No network calls. */
(function () {
  'use strict';

  const L = window.PebblesLogic;
  const STORAGE_KEY = 'pebbles.v1.entries';

  const $ = function (id) { return document.getElementById(id); };

  const textInput = $('entry-text');
  const sendBtn = $('send');
  const notice = $('notice');
  const beforeSection = $('before-section');
  const beforeText = $('before-text');
  const beforeMeta = $('before-meta');
  const shuffleBtn = $('shuffle');
  const daySection = $('day-section');
  const dayList = $('day-list');
  const dayMore = $('day-more');
  const searchInput = $('search');
  const clearSearchBtn = $('clear-search');
  const searchCount = $('search-count');
  const emptyEl = $('empty');
  const noResultsEl = $('no-results');
  const threadEl = $('thread');
  const wordsEl = $('words');
  const wordsEmpty = $('words-empty');
  const exportBtn = $('export');
  const importBtn = $('import-btn');
  const importInput = $('import');
  const importNote = $('import-note');
  const backupLine = $('backup-line');
  const backupNudge = $('backup-nudge');
  const printMonth = $('print-month');
  const printBtn = $('print-btn');
  const printSheet = $('print-sheet');
  const installBtn = $('install-btn');
  const yearNumber = $('year-number');
  const yearLine = $('year-line');
  const yearGrid = $('year-grid');
  const prevYearBtn = $('prev-year');
  const nextYearBtn = $('next-year');
  const dayFilterEl = $('day-filter');
  const dayFilterText = $('day-filter-text');
  const clearDayBtn = $('clear-day');

  let entries = [];
  let lastExport = null;
  let confirmId = null;
  let editId = null;
  let beforeEntry = null;
  let onThisDayIds = new Set();
  let focusAfterRender = null;
  let installPrompt = null;
  let viewYear = new Date().getFullYear();
  let activeDayKey = L.dayKey(new Date());
  let filterDay = null;
  let countsByDay = {};
  const rovingDay = new Map();

  // ---- Storage ----

  // Entries and the last backup record share one key. Old saved data (a plain list) still loads.
  function loadState() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      return { entries: [], lastExport: null, blocked: true };
    }
    return L.parseStored(raw);
  }

  function saveState(nextEntries, nextLastExport) {
    try {
      localStorage.setItem(STORAGE_KEY, L.formatStored(nextEntries, nextLastExport));
      return true;
    } catch (err) {
      return false;
    }
  }

  // ---- Notices ----

  function setNotice(el, text, isError) {
    el.textContent = text;
    el.classList.toggle('is-error', !!isError);
    clearTimeout(el._pebblesTimer);
    if (text && !isError) {
      el._pebblesTimer = setTimeout(function () {
        if (el.textContent === text) el.textContent = '';
      }, 3200);
    }
  }

  // ---- Helpers ----

  function makeButton(label, className, action, focusName) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = label;
    b.dataset.action = action;
    if (focusName) b.dataset.focus = focusName;
    return b;
  }

  function formatWhen(entry) {
    const d = new Date(entry.time);
    const year = d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear();
    return L.formatDayHeading(d) + year + ' at ' + L.formatTime(d);
  }

  function makePinDot() {
    const dot = document.createElement('span');
    dot.className = 'pin-dot';
    dot.setAttribute('aria-hidden', 'true');
    return dot;
  }

  function makePinMark() {
    const mark = document.createElement('span');
    mark.className = 'pin-mark';
    mark.appendChild(makePinDot());
    const label = document.createElement('span');
    label.className = 'sr-only';
    label.textContent = 'Pinned';
    mark.appendChild(label);
    return mark;
  }

  function entryNode(entry, showDate) {
    const wrap = document.createElement('article');
    wrap.className = 'entry';
    wrap.dataset.id = entry.id;
    const pinned = L.isPinned(entry);
    if (pinned) wrap.classList.add('is-pinned');

    // Edit mode: the same entry becomes a plain text box with Save and Cancel.
    if (editId === entry.id) {
      wrap.classList.add('is-editing');
      const box = document.createElement('textarea');
      box.className = 'entry-edit';
      box.rows = 3;
      box.value = entry.text;
      box.dataset.editId = entry.id;
      box.dataset.focus = 'edit-box';
      box.spellcheck = true;
      box.setAttribute('aria-label', 'Edit entry');
      wrap.appendChild(box);

      const editFoot = document.createElement('div');
      editFoot.className = 'entry-foot';
      const editMeta = document.createElement('div');
      editMeta.className = 'entry-meta';
      const editTime = document.createElement('time');
      editTime.className = 'meta';
      editTime.dateTime = entry.time;
      editTime.textContent = showDate ? formatWhen(entry) : L.formatTime(entry.time);
      editMeta.appendChild(editTime);
      editFoot.appendChild(editMeta);

      const editActions = document.createElement('div');
      editActions.className = 'entry-actions';
      editActions.appendChild(makeButton('Save', 'btn small', 'save-edit', 'save-edit'));
      editActions.appendChild(makeButton('Cancel', 'btn small', 'cancel-edit', 'cancel-edit'));
      editFoot.appendChild(editActions);
      wrap.appendChild(editFoot);
      return wrap;
    }

    const text = document.createElement('p');
    text.className = 'entry-text';
    text.textContent = entry.text;
    wrap.appendChild(text);

    const foot = document.createElement('div');
    foot.className = 'entry-foot';

    const meta = document.createElement('div');
    meta.className = 'entry-meta';
    if (pinned) meta.appendChild(makePinMark());
    const time = document.createElement('time');
    time.className = 'meta';
    time.dateTime = entry.time;
    time.textContent = showDate ? formatWhen(entry) : L.formatTime(entry.time);
    meta.appendChild(time);
    foot.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'entry-actions';

    if (confirmId === entry.id) {
      wrap.classList.add('is-confirming');
      const ask = document.createElement('span');
      ask.className = 'confirm-text';
      ask.textContent = 'Delete this?';
      actions.appendChild(ask);
      actions.appendChild(makeButton('Delete', 'btn small danger', 'confirm-delete', 'confirm-delete'));
      actions.appendChild(makeButton('Cancel', 'btn small', 'confirm-cancel', 'confirm-cancel'));
    } else {
      actions.appendChild(makeButton('Edit', 'btn small', 'edit'));
      actions.appendChild(makeButton('Copy', 'btn small', 'copy'));
      actions.appendChild(makeButton(pinned ? 'Unpin' : 'Pin', 'btn small', pinned ? 'unpin' : 'pin'));
      actions.appendChild(makeButton('Delete', 'btn small', 'delete'));
    }

    foot.appendChild(actions);
    wrap.appendChild(foot);
    return wrap;
  }

  // ---- Rendering ----

  // "From before" never repeats an entry shown in "On this day".
  function refreshBefore(excludeId) {
    const now = new Date();
    const stillInList = beforeEntry && entries.some(function (e) { return e.id === beforeEntry.id; }) &&
      !L.isFromToday(beforeEntry, now) && !onThisDayIds.has(beforeEntry.id);
    if (!excludeId && stillInList) return;
    const pick = L.pickFromBefore(entries, now, Math.random, excludeId || null, onThisDayIds);
    if (pick) beforeEntry = pick;
    else beforeEntry = null;
  }

  function renderBefore() {
    refreshBefore(null);
    if (!beforeEntry) {
      beforeSection.hidden = true;
      return;
    }
    const d = new Date(beforeEntry.time);
    beforeSection.hidden = false;
    beforeText.textContent = beforeEntry.text;
    beforeMeta.textContent = L.formatDayHeading(d) + ' ' + d.getFullYear() + ' at ' + L.formatTime(d);
  }

  // "On this day": entries from this day and month in earlier years, newest year first, up to 5.
  // Read only. The extra line says how many more there are. Hides when there is none.
  function renderOnThisDay() {
    const now = new Date();
    const result = L.onThisDay(entries, now, 5);
    onThisDayIds = new Set(result.entries.map(function (e) { return e.id; }));
    if (!result.entries.length) {
      daySection.hidden = true;
      dayList.textContent = '';
      dayMore.hidden = true;
      dayMore.textContent = '';
      return;
    }
    dayList.textContent = '';
    result.entries.forEach(function (entry) {
      const item = document.createElement('div');
      item.className = 'day-item';
      const text = document.createElement('p');
      text.className = 'day-item-text';
      text.textContent = entry.text;
      const meta = document.createElement('p');
      meta.className = 'meta';
      const d = new Date(entry.time);
      meta.textContent = L.formatDayHeading(d) + ' ' + d.getFullYear() + ' at ' + L.formatTime(d);
      item.appendChild(text);
      item.appendChild(meta);
      dayList.appendChild(item);
    });
    const more = result.total - result.entries.length;
    dayMore.textContent = more > 0 ? 'and ' + more + ' more' : '';
    dayMore.hidden = more <= 0;
    daySection.hidden = false;
  }

  // One-line note under the search box when the thread shows a single day.
  function renderDayFilter() {
    if (!filterDay) {
      dayFilterEl.hidden = true;
      return;
    }
    dayFilterText.textContent = L.dayFilterLabel(filterDay, new Date());
    dayFilterEl.hidden = false;
  }

  function renderThread() {
    const query = searchInput.value;
    const hasQuery = query.trim().length > 0;
    // A day filter with no entries left (for example after a delete) is dropped.
    if (filterDay && !entries.some(function (e) { return L.dayKey(e.time) === filterDay; })) {
      filterDay = null;
    }
    renderDayFilter();
    const base = filterDay ? entries.filter(function (e) { return L.dayKey(e.time) === filterDay; }) : entries;
    const filtered = L.filterEntries(base, query);
    const groups = L.groupByDay(filtered);

    threadEl.textContent = '';

    // Pinned entries sit above the day groups, oldest pin first.
    // The section hides while a search or a day filter is active.
    if (!hasQuery && !filterDay) {
      const pinned = L.pinnedEntries(entries);
      if (pinned.length) {
        const section = document.createElement('section');
        section.className = 'day pinned-group';
        const h = document.createElement('h3');
        h.className = 'day-heading pinned-heading';
        h.appendChild(makePinDot());
        h.appendChild(document.createTextNode('Pinned'));
        section.appendChild(h);
        pinned.forEach(function (entry) {
          section.appendChild(entryNode(entry, true));
        });
        threadEl.appendChild(section);
      }
    }

    groups.forEach(function (group) {
      const section = document.createElement('section');
      section.className = 'day';
      const h = document.createElement('h3');
      h.className = 'day-heading';
      h.textContent = group.heading;
      section.appendChild(h);
      group.entries.forEach(function (entry) {
        section.appendChild(entryNode(entry));
      });
      threadEl.appendChild(section);
    });

    clearSearchBtn.hidden = !hasQuery;
    emptyEl.hidden = entries.length > 0 || hasQuery;
    noResultsEl.hidden = !(hasQuery && entries.length > 0 && filtered.length === 0);
    if (hasQuery) {
      searchCount.textContent = filtered.length + (filtered.length === 1 ? ' match' : ' matches');
    } else {
      searchCount.textContent = '';
    }

    if (focusAfterRender) {
      const target = threadEl.querySelector('[data-focus="' + focusAfterRender + '"]');
      focusAfterRender = null;
      if (target) {
        target.focus();
        if (target.tagName === 'TEXTAREA' && typeof target.setSelectionRange === 'function') {
          const end = target.value.length;
          target.setSelectionRange(end, end);
        }
      }
    }
  }

  function renderWords() {
    const list = L.topWords(entries, new Date(), 12);
    wordsEl.textContent = '';
    list.forEach(function (item) {
      const li = document.createElement('li');
      const word = document.createElement('button');
      word.type = 'button';
      word.className = 'word-btn';
      word.dataset.word = item.word;
      word.textContent = item.word;
      word.setAttribute('aria-label', 'search for ' + item.word);
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = item.count;
      li.appendChild(word);
      li.appendChild(count);
      wordsEl.appendChild(li);
    });
    wordsEl.hidden = list.length === 0;
    wordsEmpty.hidden = list.length > 0;
    syncWordButtons();
  }

  // Highlight the word button that matches the search box exactly.
  function syncWordButtons() {
    wordsEl.querySelectorAll('.word-btn').forEach(function (btn) {
      const active = L.isActiveWord(searchInput.value, btn.dataset.word);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  // Tapping a word puts it in the search box; tapping it again clears the search.
  function onWordClick(word) {
    const next = L.wordSearch(searchInput.value, word);
    searchInput.value = next;
    confirmId = null;
    syncWordButtons();
    renderThread();
    if (next) {
      const panel = threadEl.closest('section');
      if (panel) {
        const r = panel.getBoundingClientRect();
        if (r.top > window.innerHeight - 120 || r.bottom < 80) {
          panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }
  }

  // Month picker: only months with entries, newest first.
  function renderPrintOptions() {
    const months = L.monthsWithEntries(entries);
    const keep = printMonth.value;
    printMonth.textContent = '';
    months.forEach(function (m) {
      const opt = document.createElement('option');
      opt.value = m.key;
      opt.textContent = m.label;
      printMonth.appendChild(opt);
    });
    if (months.some(function (m) { return m.key === keep; })) printMonth.value = keep;
    const hasMonths = months.length > 0;
    printMonth.disabled = !hasMonths;
    printBtn.disabled = !hasMonths;
  }

  // Build the sheet that the browser prints. Only this sheet shows in print.
  function buildPrintSheet(key) {
    const list = L.entriesForMonth(entries, key);
    printSheet.textContent = '';

    const head = document.createElement('header');
    head.className = 'print-head';
    const title = document.createElement('h1');
    title.className = 'print-title';
    title.textContent = 'Pebbles';
    const month = document.createElement('p');
    month.className = 'print-month';
    month.textContent = L.monthLabel(key);
    head.appendChild(title);
    head.appendChild(month);
    printSheet.appendChild(head);

    L.groupByDay(list).forEach(function (group) {
      const section = document.createElement('section');
      section.className = 'print-day';
      const h = document.createElement('h2');
      h.className = 'print-day-heading';
      h.textContent = group.heading;
      section.appendChild(h);
      group.entries.forEach(function (entry) {
        const article = document.createElement('article');
        article.className = 'print-entry';
        const meta = document.createElement('div');
        meta.className = 'print-entry-meta';
        const time = document.createElement('span');
        time.className = 'print-time';
        time.textContent = L.formatTime(entry.time);
        meta.appendChild(time);
        if (L.isPinned(entry)) {
          const pin = document.createElement('span');
          pin.className = 'print-pin';
          const dot = document.createElement('span');
          dot.className = 'print-pin-dot';
          dot.setAttribute('aria-hidden', 'true');
          pin.appendChild(dot);
          pin.appendChild(document.createTextNode('pinned'));
          meta.appendChild(pin);
        }
        const text = document.createElement('p');
        text.className = 'print-entry-text';
        text.textContent = entry.text;
        article.appendChild(meta);
        article.appendChild(text);
        section.appendChild(article);
      });
      printSheet.appendChild(section);
    });
  }

  // Last backup line, and a gentle nudge only when there are entries and no recent backup.
  function renderBackup() {
    const state = L.backupLines(lastExport, entries.length, new Date());
    backupLine.textContent = state.line;
    backupNudge.textContent = state.nudge;
    backupNudge.hidden = !state.nudge;
  }

  // ---- Your year ----

  function monthKeyFor(year, month) {
    return year + '-' + String(month).padStart(2, '0');
  }

  // Update the line above the grids for one day.
  function showDayLine(key) {
    activeDayKey = key;
    yearLine.textContent = L.daySummary(key, countsByDay[key] || 0);
  }

  // Roving tabindex: one tab stop per month, on the chosen day.
  function setRoving(gridEl, target) {
    gridEl.querySelectorAll('.cal-day').forEach(function (b) {
      b.tabIndex = b === target ? 0 : -1;
    });
    if (gridEl.dataset.month) rovingDay.set(gridEl.dataset.month, Number(target.dataset.day));
  }

  function renderYear() {
    const now = new Date();
    const currentYear = now.getFullYear();
    if (viewYear > currentYear) viewYear = currentYear;
    countsByDay = L.dayCounts(entries);
    const years = L.yearsWithEntries(entries);
    const earlier = years.filter(function (y) { return y < viewYear; });
    prevYearBtn.disabled = earlier.length === 0;
    nextYearBtn.disabled = viewYear >= currentYear;
    yearNumber.textContent = String(viewYear);

    // Keep keyboard focus on the same square when the grid is rebuilt.
    const focused = document.activeElement && document.activeElement.classList &&
      document.activeElement.classList.contains('cal-day') ? document.activeElement.dataset.key : null;

    if (!activeDayKey || Number(activeDayKey.slice(0, 4)) !== viewYear) {
      if (viewYear === currentYear) {
        activeDayKey = L.dayKey(now);
      } else {
        const firstWith = Object.keys(countsByDay).filter(function (k) {
          return Number(k.slice(0, 4)) === viewYear;
        }).sort()[0];
        activeDayKey = firstWith || (viewYear + '-01-01');
      }
    }

    const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    yearGrid.textContent = '';
    for (let m = 1; m <= 12; m++) {
      const grid = L.monthGrid(viewYear, m, now);
      const mKey = monthKeyFor(viewYear, m);
      const monthEl = document.createElement('div');
      monthEl.className = 'month';
      const label = document.createElement('p');
      label.className = 'month-label';
      label.setAttribute('aria-hidden', 'true');
      label.textContent = MONTH_SHORT[m - 1];
      monthEl.appendChild(label);
      const cellsEl = document.createElement('div');
      cellsEl.className = 'month-grid';
      cellsEl.dataset.month = mKey;
      cellsEl.dataset.days = String(grid.daysInMonth);
      cellsEl.setAttribute('role', 'group');
      cellsEl.setAttribute('aria-label', L.monthLabel(mKey));

      let rove = rovingDay.get(mKey);
      if (!rove || rove > grid.daysInMonth) {
        rove = 1;
        grid.weeks.forEach(function (week) {
          week.forEach(function (cell) { if (cell && cell.isToday) rove = cell.day; });
        });
        rovingDay.set(mKey, rove);
      }

      grid.weeks.forEach(function (week) {
        week.forEach(function (cell) {
          if (!cell) {
            const blank = document.createElement('span');
            blank.className = 'cal-blank';
            blank.setAttribute('aria-hidden', 'true');
            cellsEl.appendChild(blank);
            return;
          }
          const count = countsByDay[cell.key] || 0;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'cal-day' +
            (cell.isFuture ? ' is-future' : count === 0 ? ' is-none' : count === 1 ? ' is-one' : ' is-many') +
            (cell.isToday ? ' is-today' : '');
          b.dataset.key = cell.key;
          b.dataset.day = String(cell.day);
          b.tabIndex = cell.day === rove ? 0 : -1;
          b.setAttribute('aria-label', L.daySummary(cell.key, count));
          cellsEl.appendChild(b);
        });
      });
      monthEl.appendChild(cellsEl);
      yearGrid.appendChild(monthEl);
    }

    if (activeDayKey) showDayLine(activeDayKey);

    if (focused) {
      const again = yearGrid.querySelector('.cal-day[data-key="' + focused + '"]');
      if (again) again.focus({ preventScroll: true });
    }
  }

  function selectDay(btn) {
    showDayLine(btn.dataset.key);
    const gridEl = btn.closest('.month-grid');
    if (gridEl) setRoving(gridEl, btn);
    if ((countsByDay[btn.dataset.key] || 0) > 0) {
      filterDay = btn.dataset.key;
      renderThread();
    }
  }

  function renderAll() {
    renderOnThisDay();
    renderBefore();
    renderThread();
    renderYear();
    renderWords();
    renderPrintOptions();
    renderBackup();
  }

  // ---- Actions ----

  function focusEditButton(id) {
    const esc = window.CSS && CSS.escape ? CSS.escape(id) : id;
    const target = threadEl.querySelector('.entry[data-id="' + esc + '"] [data-action="edit"]');
    if (target) target.focus();
  }

  // Start editing one entry. Starting another edit cancels the first.
  function startEdit(id) {
    if (!entries.some(function (e) { return e.id === id; })) return;
    editId = id;
    confirmId = null;
    setNotice(notice, '');
    focusAfterRender = 'edit-box';
    renderThread();
  }

  function editBoxFor(id) {
    const esc = window.CSS && CSS.escape ? CSS.escape(id) : id;
    return threadEl.querySelector('textarea[data-edit-id="' + esc + '"]');
  }

  function saveEdit(id, refocus) {
    const box = editBoxFor(id);
    if (!box) return;
    const result = L.editEntry(entries, id, box.value);
    if (!result.changed) {
      const clean = String(box.value).replace(/\r\n?/g, '\n').trim();
      if (!clean) {
        // Empty text cannot be saved. Keep the box open.
        setNotice(notice, 'Write something first.');
        box.focus();
        return;
      }
      // Same words as before: close the box with no change.
      editId = null;
      renderThread();
      if (refocus) focusEditButton(id);
      return;
    }
    if (!saveState(result.entries, lastExport)) {
      // Same plain storage message as the write box. Keep the box open.
      setNotice(notice, 'Could not save. Browser storage is full or blocked. Your text is still in the box.', true);
      box.focus();
      return;
    }
    entries = result.entries;
    editId = null;
    setNotice(notice, '');
    renderAll();
    if (refocus) focusEditButton(id);
  }

  function cancelEdit(id, refocus) {
    if (editId !== id) return;
    editId = null;
    renderThread();
    if (refocus) focusEditButton(id);
  }

  function onSend() {
    const clean = textInput.value.replace(/\r\n?/g, '\n').trim();
    if (!clean) {
      setNotice(notice, 'Write something first.');
      textInput.focus();
      return;
    }
    const entry = L.createEntry(clean, new Date());
    const next = entries.concat(entry).sort(function (a, b) {
      return Date.parse(a.time) - Date.parse(b.time);
    });
    if (!saveState(next, lastExport)) {
      setNotice(notice, 'Could not save. Browser storage is full or blocked. Your text is still in the box.', true);
      return;
    }
    entries = next;
    textInput.value = '';
    confirmId = null;
    editId = null;
    setNotice(notice, 'kept');
    renderAll();
    textInput.focus();
  }

  function setPin(id, pin) {
    const next = pin ? L.pinEntry(entries, id, new Date()) : L.unpinEntry(entries, id);
    if (!saveState(next, lastExport)) {
      setNotice(notice, 'Could not save the change. Browser storage is full or blocked.', true);
      return;
    }
    entries = next;
    confirmId = null;
    editId = null;
    renderAll();
    // Keep keyboard focus on this entry's pin button after the re-render.
    // When the entry is pinned, the first match is its Unpin button in the Pinned section.
    const esc = window.CSS && CSS.escape ? CSS.escape(id) : id;
    const target = threadEl.querySelector('.entry[data-id="' + esc + '"] [data-action="' + (pin ? 'unpin' : 'pin') + '"]');
    if (target) target.focus();
    setNotice(notice, pin ? 'pinned' : 'unpinned');
  }

  function askDelete(id) {
    confirmId = id;
    editId = null;
    focusAfterRender = 'confirm-delete';
    renderThread();
  }

  function cancelDelete() {
    const id = confirmId;
    confirmId = null;
    focusAfterRender = 'delete';
    renderThread();
    if (id) {
      const back = threadEl.querySelector('.entry[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"] [data-action="delete"]');
      if (back) back.focus();
    }
    focusAfterRender = null;
  }

  function doDelete(id) {
    const next = entries.filter(function (e) { return e.id !== id; });
    if (!saveState(next, lastExport)) {
      setNotice(notice, 'Could not save the change. Browser storage is full or blocked.', true);
      return;
    }
    entries = next;
    confirmId = null;
    editId = null;
    renderAll();
    setNotice(notice, 'deleted');
  }

  function legacyCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    return ok;
  }

  async function copyEntry(entry) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(entry.text);
      ok = true;
    } catch (err) {
      ok = legacyCopy(entry.text);
    }
    if (ok) setNotice(notice, 'copied');
    else setNotice(notice, 'Could not copy. Select the text and copy it by hand.', true);
  }

  function onExport() {
    const now = new Date();
    const data = L.formatExport(entries);
    const blob = new Blob([data], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = L.exportFileName(now);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    // Remember this export on this device: when it happened and how many entries it held.
    const record = { at: now.toISOString(), count: entries.length };
    if (saveState(entries, record)) lastExport = record;
    renderBackup();
    const n = entries.length;
    setNotice(notice, n ? 'Exported ' + n + (n === 1 ? ' entry.' : ' entries.') : 'Exported an empty file.');
  }

  async function onImportFile(file) {
    let content = '';
    try {
      content = await file.text();
    } catch (err) {
      setNotice(importNote, 'Could not read that file.', true);
      return;
    }
    const incoming = L.parseExport(content);
    const result = L.mergeImport(entries, incoming);
    if (result.added > 0) {
      if (!saveState(result.entries, lastExport)) {
        setNotice(importNote, 'Could not save imported entries. Browser storage is full or blocked.', true);
        return;
      }
      entries = result.entries;
      confirmId = null;
      editId = null;
      renderAll();
    }
    setNotice(importNote, 'Added ' + result.added + '. Skipped ' + result.skipped + '.');
  }

  function onPrint() {
    const key = printMonth.value;
    if (!key) return;
    buildPrintSheet(key);
    window.print();
  }

  // ---- Events ----

  sendBtn.addEventListener('click', onSend);

  textInput.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onSend();
    }
  });

  shuffleBtn.addEventListener('click', function () {
    if (!beforeEntry) return;
    refreshBefore(beforeEntry.id);
    if (beforeEntry) {
      const d = new Date(beforeEntry.time);
      beforeText.textContent = beforeEntry.text;
      beforeMeta.textContent = L.formatDayHeading(d) + ' ' + d.getFullYear() + ' at ' + L.formatTime(d);
    }
  });

  wordsEl.addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('.word-btn') : null;
    if (btn) onWordClick(btn.dataset.word);
  });

  searchInput.addEventListener('input', function () {
    confirmId = null;
    syncWordButtons();
    renderThread();
  });

  clearSearchBtn.addEventListener('click', function () {
    searchInput.value = '';
    confirmId = null;
    syncWordButtons();
    renderThread();
    searchInput.focus();
  });

  clearDayBtn.addEventListener('click', function () {
    filterDay = null;
    renderThread();
  });

  prevYearBtn.addEventListener('click', function () {
    const earlier = L.yearsWithEntries(entries).filter(function (y) { return y < viewYear; });
    if (!earlier.length) return;
    viewYear = Math.max.apply(null, earlier);
    activeDayKey = null;
    renderYear();
  });

  nextYearBtn.addEventListener('click', function () {
    if (viewYear >= new Date().getFullYear()) return;
    viewYear += 1;
    activeDayKey = null;
    renderYear();
  });

  yearGrid.addEventListener('mouseover', function (e) {
    const btn = e.target.closest ? e.target.closest('.cal-day') : null;
    if (btn) showDayLine(btn.dataset.key);
  });

  yearGrid.addEventListener('focusin', function (e) {
    const btn = e.target.closest ? e.target.closest('.cal-day') : null;
    if (!btn) return;
    const gridEl = btn.closest('.month-grid');
    if (gridEl) setRoving(gridEl, btn);
    showDayLine(btn.dataset.key);
  });

  yearGrid.addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('.cal-day') : null;
    if (btn) selectDay(btn);
  });

  // Arrow keys move between days inside one month grid. Enter or Space selects (native button click).
  yearGrid.addEventListener('keydown', function (e) {
    const btn = e.target.closest ? e.target.closest('.cal-day') : null;
    if (!btn) return;
    let delta = 0;
    if (e.key === 'ArrowLeft') delta = -1;
    else if (e.key === 'ArrowRight') delta = 1;
    else if (e.key === 'ArrowUp') delta = -7;
    else if (e.key === 'ArrowDown') delta = 7;
    else return;
    e.preventDefault();
    const gridEl = btn.closest('.month-grid');
    const day = Number(btn.dataset.day);
    const total = Number(gridEl.dataset.days) || 31;
    const next = Math.min(Math.max(day + delta, 1), total);
    const target = gridEl.querySelector('.cal-day[data-day="' + next + '"]');
    if (target) {
      setRoving(gridEl, target);
      target.focus();
    }
  });

  threadEl.addEventListener('input', function (e) {
    const box = e.target;
    if (!box || box.tagName !== 'TEXTAREA' || !box.dataset.editId) return;
    // A pinned entry shows in two places. Keep both boxes in step.
    threadEl.querySelectorAll('textarea[data-edit-id="' + box.dataset.editId + '"]').forEach(function (other) {
      if (other !== box && other.value !== box.value) other.value = box.value;
    });
  });

  threadEl.addEventListener('keydown', function (e) {
    const box = e.target;
    if (!box || box.tagName !== 'TEXTAREA' || !box.dataset.editId) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit(box.dataset.editId, true);
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      saveEdit(box.dataset.editId, true);
    }
  });

  // Clicking away cancels the edit and changes nothing. Save and Cancel sit inside
  // the entry, so they do not count as clicking away.
  threadEl.addEventListener('focusout', function (e) {
    const box = e.target;
    if (!box || box.tagName !== 'TEXTAREA' || !box.dataset.editId) return;
    const id = box.dataset.editId;
    const wrap = box.closest('.entry');
    const next = e.relatedTarget;
    if (next && wrap && wrap.contains(next)) return;
    setTimeout(function () {
      if (editId === id) cancelEdit(id, false);
    }, 0);
  });

  threadEl.addEventListener('click', function (e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const wrap = btn.closest('.entry');
    if (!wrap) return;
    const id = wrap.dataset.id;
    const entry = entries.find(function (en) { return en.id === id; });
    if (!entry) return;
    const action = btn.dataset.action;
    if (action === 'copy') copyEntry(entry);
    else if (action === 'edit') startEdit(id);
    else if (action === 'save-edit') saveEdit(id, true);
    else if (action === 'cancel-edit') cancelEdit(id, true);
    else if (action === 'pin') setPin(id, true);
    else if (action === 'unpin') setPin(id, false);
    else if (action === 'delete') askDelete(id);
    else if (action === 'confirm-delete') doDelete(id);
    else if (action === 'confirm-cancel') cancelDelete();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && confirmId !== null) {
      e.preventDefault();
      cancelDelete();
    }
  });

  exportBtn.addEventListener('click', onExport);

  printBtn.addEventListener('click', onPrint);

  importBtn.addEventListener('click', function () { importInput.click(); });

  importInput.addEventListener('change', function () {
    const file = importInput.files && importInput.files[0];
    importInput.value = '';
    if (file) onImportFile(file);
  });

  // ---- Install prompt: show a small Install button only when the browser offers one ----

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installPrompt = e;
    installBtn.hidden = false;
  });

  installBtn.addEventListener('click', function () {
    if (!installPrompt) return;
    const promptEvent = installPrompt;
    installPrompt = null;
    installBtn.hidden = true;
    promptEvent.prompt();
    if (promptEvent.userChoice && typeof promptEvent.userChoice.then === 'function') {
      promptEvent.userChoice.then(function () {}, function () {});
    }
  });

  window.addEventListener('appinstalled', function () {
    installPrompt = null;
    installBtn.hidden = true;
  });

  // ---- Start ----

  const loaded = loadState();
  entries = loaded.entries;
  lastExport = loaded.lastExport;
  renderAll();
  if (loaded.blocked) {
    setNotice(notice, 'Browser storage is blocked. Pebbles cannot keep entries in this browser. Your text stays in the box.', true);
  }

  // Offline shell. If service workers are not available, the page still works online.
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
