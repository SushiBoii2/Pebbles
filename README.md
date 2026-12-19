# Pebbles

A quiet, local-only notebook for small everyday things. One page. No accounts, no server, no tracking.

Live: https://sushiboii2.github.io/Pebbles/

## Why it exists

Big notes apps ask for a lot. Pebbles asks for one small thing: what small thing happened? It is private by default. Every entry stays in your own browser, on your own device. Nothing is sent anywhere.

## How to open it

Open the live page in any modern browser on a phone or desktop. That is all.

To run it from your computer, open `index.html` in a browser. No build step and no install.

## What it does

- Write box: type a small thing and press **Send** or **Ctrl + Enter**. The box clears and a small "kept" note shows.
- Thread: all entries, oldest first, under day headings like "Sat 20 Dec". Each entry has **Copy**, **Pin** and **Delete**. Delete asks first. Press **Esc** to cancel.
- Pins: press **Pin** to pin an entry. Pinned entries show a small clay dot and sit at the top under **Pinned**, oldest pin first, with their date and time. Press **Unpin** to unpin. Pinned entries stay in their day group too. The **Pinned** list hides while you search.
- On this day: entries from the same date in earlier years, newest year first, up to 5. A dim "and N more" line says when there are more. It shows only when some exist.
- From before: one old entry, not from today and not one shown in **On this day**. Older entries show up more often. **Shuffle** picks another.
- Words: the top 12 words from the last 30 days. Small and common words are skipped. Press a word to search for it; press the same word again to clear the search.
- Search: filters the thread by text. It ignores case and shows how many entries match.
- Export and Import: keep a backup and restore it on another browser.
- Install and offline: open the browser menu and choose **Add to home screen** or **Install app**. After the first visit, Pebbles also opens without a network connection.

## Back up with export

Click **Export pebbles.txt**. The browser downloads a plain text file. Keep it safe. To restore, click **Import a backup** and pick that file. Import adds only entries that are not already there. You can import the same file twice. The second time adds nothing.

Clearing your browser data deletes your entries. Export first.

## File format

One line per entry:

```
YYYY-MM-DDTHH:MM | text
```

The time is local time, to the minute. Newlines inside the text are written as `\n`. Pinned entries start with `* ` before the date. Older files without the marker import as unpinned.

Example:

```
* 2026-12-19T09:05 | coffee on the balcony
2026-12-20T18:30 | line one\nline two
```

## Install and offline

Pebbles can be installed from the browser. On a phone, open the browser menu and choose **Add to home screen** or **Install app**. Where the browser offers an install prompt, a small **Install** button also appears in the "Your data" card.

A service worker (`sw.js`) keeps the app shell in a local cache so the page opens offline. Your entries stay in `localStorage`. The service worker never caches or touches your entries, and it never caches other sites.

### Updates and the cache version

`sw.js` starts with `const CACHE_VERSION = 'pebbles-v1';`. When you change any app shell file, bump that value (for example to `'pebbles-v2'`). On the next visit the browser downloads the new worker. It activates at once (`skipWaiting` and `clients.claim`), deletes old `pebbles-*` caches, and the next load gets the new files. GitHub Pages serves files with normal caching (about 10 minutes), so a second visit picks up the new service worker.

## Run the tests

```sh
node test.js
```

No dependencies. `node test.js` runs all the test files. You can also run each one alone: `node test-on-this-day.js` and `node test-words.js`. The tests cover export and import, pins, the word count, word search, search, day grouping, print months, the year view, the On this day card, the manifest and the app shell files.

## Files

- `index.html`: the page
- `pebbles.css`: the look
- `pebbles.js`: storage and page logic
- `logic.js`: pure logic, shared by the page and the tests
- `sw.js`: service worker for offline use
- `manifest.webmanifest`: app name, colours and icons
- `icons/`: app icons (made by `tools/make-icons.js`)
- `tools/make-icons.js`: icon generator, Node built-ins only (`node tools/make-icons.js`)
- `test.js`: Node tests, runs every test file
- `test-on-this-day.js`: tests for the On this day card and the From before exclusion
- `test-words.js`: tests for word search

## License

MIT. See [LICENSE](LICENSE).
