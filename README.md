# Pebbles

Pebbles is a quiet notebook for small everyday things. It is one page, with no accounts, no server and no tracking. Everything you write stays in your own browser on your own device. Nothing is sent anywhere.

Live page: https://sushiboii2.github.io/Pebbles/

## What it does

- **Write**: type a small thing in the box and press **Send**, or press **Ctrl + Enter**. Entries appear in the Thread, oldest first, under day headings like "Sat 19 Dec".
- **Pins**: press **Pin** on an entry to keep it at the top under **Pinned**, oldest pin first. A small clay dot marks a pinned entry. Press **Unpin** to remove the pin. Pinned entries also stay in their day group.
- **On this day**: entries written on the same day and month in earlier years, newest year first, up to 5. If there are more, a dim line says "and N more". The card is read only and hides when no earlier year matches.
- **From before**: one older entry from a day other than today. It never repeats an entry shown in **On this day**. **Shuffle** picks another one, and the card hides when nothing is left to show.
- **Your year**: a grid of twelve months for the year. Days with entries show a mark. Tap a day to filter the Thread to that day, or use the arrow keys to move around the grid and press Enter.
- **Words**: the top 12 words you used in the last 30 days. Small and common words are skipped. Tap a word to search for it, and tap it again to clear the search.
- **Search**: type in the search box to filter the Thread. It ignores case and shows how many entries match.
- **Edit**: press **Edit** on an entry to change its words. Press **Save** or **Ctrl + Enter** to keep the change. Press **Cancel** or **Esc** to leave it as it was. An entry also has **Copy** and **Delete**. Delete asks first.
- **Print a month**: choose a month in **Your data** and press **Print**. The browser prints one clean sheet for that month, with pinned entries marked.
- **Export and import**: save a backup file of all entries, and load it back or move it to another browser.
- **Install on a phone**: add Pebbles to your home screen and open it like an app.
- **Works offline**: after the first visit, Pebbles opens without a network connection.

## Put it on a phone

1. Open https://sushiboii2.github.io/Pebbles/ in your phone's browser.
2. Open the browser menu and choose **Add to home screen** or **Install app**.
3. Open Pebbles from the home screen icon.

On some browsers a small **Install** button also appears in the **Your data** card. If you see it, you can press it instead of using the menu. Your entries stay only in the browser where you wrote them. To move them to another browser or phone, use **Export** and **Import**.

## Backups

Click **Export pebbles.txt** in **Your data**. The browser downloads a plain text file with one line per entry. Keep it somewhere safe.

To restore, click **Import a backup** and pick that file. Import adds only entries that are not already there. You can import the same file twice; the second time adds nothing. After an export, the page shows a "Last backup" line. If you have entries and have not backed up for 30 days or more, a gentle nudge reminds you.

Clearing your browser data deletes your entries. Export a copy first.

## Export file format

One line per entry:

```
YYYY-MM-DDTHH:MM | text
```

- The time is local time, to the minute.
- Newlines inside the text are written as `\n`.
- A pinned entry starts with `* ` (a star and a space) before the date.
- Older backups without the star import as unpinned.

Example:

```
* 2026-12-19T09:05 | coffee on the balcony
2026-12-20T18:30 | line one\nline two
```

## Install and offline

A service worker (`sw.js`) keeps the app shell in a local cache so the page opens without a network connection. Your entries live in `localStorage`. The service worker never reads or caches your entries, and it never caches other sites.

### Cache version

`sw.js` starts with `const CACHE_VERSION = 'pebbles-v8';`. Change this value (for example to `'pebbles-v9'`) whenever any app shell file changes. Why: the browser keeps the old cached files until a new worker arrives. The new worker installs, activates at once (`skipWaiting` and `clients.claim`), deletes old `pebbles-*` caches, and the next load gets the new files. GitHub Pages can take a few minutes to serve a new version, so a second visit may be needed after an update.

## Run it from a computer

Open `index.html` in any modern browser. There is no build step. You can also serve the folder with any small static web server.

## Run the tests

```sh
node test.js
```

No dependencies are needed. `node test.js` runs all the test files. You can also run each one alone:

```sh
node test-on-this-day.js
node test-words.js
```

The tests cover export and import, pins, On this day, From before, word count, word search, search, day grouping, edit, print months, the year view, backups, the manifest and the app shell files.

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
