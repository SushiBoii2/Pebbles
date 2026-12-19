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
- From before: one old entry, not from today. Older entries show up more often. **Shuffle** picks another.
- On this day: entries from the same date in earlier years. It shows only when some exist.
- Words: the top 12 words from the last 30 days. Small and common words are skipped.
- Search: filters the thread by text. It ignores case and shows how many entries match.
- Export and Import: keep a backup and restore it on another browser.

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

## Run the tests

```sh
node test.js
```

No dependencies. The tests cover export and import, pins, the word count, search, and day grouping.

## Files

- `index.html`: the page
- `pebbles.css`: the look
- `pebbles.js`: storage and page logic
- `logic.js`: pure logic, shared by the page and the tests
- `test.js`: Node tests

## License

MIT. See [LICENSE](LICENSE).
