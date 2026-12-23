[← README](../README.md)

# How it works

## Layout

```text
web/
  index.html    the page
  analyze.js    recording → numbers; no DOM, also used by the tests
  app.js        file loading, tiles, chart, tables
  style.css     light and dark theme
examples/
  make-sample.js          writes sample-recording.json
  sample-recording.json   synthetic recording
  make-tutorial.js        writes the two tutorial recordings
test/
  analyze.test.js         parser tests
```

## Data flow

1. `app.js` reads each chosen file with `File.text()` and `JSON.parse`.
2. `analyze()` walks `traceEvents` once. It keeps a stack of open spans per thread id and, on each end event, adds the span's self time to its resource, label and frame. It then drops an unfinished last frame and counts the spans it had to ignore.
3. The report is kept in memory and drawn: tiles, an SVG chart built by hand, two tables.

The format it expects is the one produced by `ConvertToJSON` in FiveM's [`Profiler.cpp`](https://github.com/citizenfx/fivem/blob/master/code/components/citizen-scripting-core/src/Profiler.cpp): resource spans named `<cause> (<resource>)`, where the cause is `tick` or `event:<name>`, and a `BeginFrame` event for each tick.

## Design decisions

- **A static page.** No server, no build, no dependencies. It uses plain `<script>` tags, not ES modules, so it runs when opened straight from disk.
- **One parser for page and tests.** `analyze.js` exports through `module.exports` under Node and `window.Resmon` in the browser.
- **Self time.** Adding full durations would count nested work twice and blame a resource for events that others handled.
- **Worst frame when thinning the chart.** Averaging the groups would hide the spikes you are looking for. The position of each peak is kept, so the tooltip can name its frame.
- **Nothing left out silently.** Labels beyond the eighth are summed in one line, and function spans from `profiler resource` are announced, not added: the tick and event spans already cover that time.
- **Theme** follows the system's light or dark setting.

## Privacy and safety

**Recordings do not leave your computer.** The code has no `fetch`, `XMLHttpRequest`, WebSocket or beacon, no form, and no external script, font, style or image. Nothing is written to cookies or browser storage; reloading the page forgets every recording.

This was checked in headless Edge 155, with the page opened from disk and the browser's network events logged while loading files with the file picker and by drag and drop, including invalid ones. The only requests were for the page's own four files: `index.html`, `style.css`, `analyze.js` and `app.js`. To check it yourself, open the developer tools, watch the **Network** tab and drop a file.

That covers the page. It says nothing about extensions installed in your browser.

**File contents are treated as untrusted.** Resource and event names reach the page only as text nodes, never as HTML, and nothing in a file is executed.

**Before sharing a recording:** it contains resource names, event names and script paths, and FiveM's source shows that a client recording also contains screenshots of your game.

## Extending it

| Change | Where |
| --- | --- |
| Add a tile | the `data` array in `tiles()`, `web/app.js` |
| List more than 8 threads and events | `LISTED_SCOPES` in `web/analyze.js` |
| Draw more than 5 lines | `.slice(0, 5)` in `chart()`, and add `--series-6`, … to both themes in `web/style.css` |
| Recognise another kind of span | `resourceSpan()` in `web/analyze.js` |
| Read another field of the report | it is already in the object returned by `analyze()` |

Change the parser and add a case to `test/analyze.test.js`; then reload the page. There is nothing to rebuild.

## Tests

```bash
npm test
```

```text
✔ counts self time, scopes and frames
✔ ignores unmatched events and rejects other files
✔ downsampling keeps spikes
✔ the sample recording is readable
✔ does not count the unfinished last frame of "profiler record N"
✔ counts idle frames in the middle, and an idle last frame that finished
✔ downsampling remembers which frame holds each peak
✔ counts, without adding, the function spans of "profiler resource"
✔ keeps resource names that contain parentheses
✔ says how much is left out of the eight listed threads and events
✔ the sample names threads the way FiveM does
ℹ tests 11
ℹ pass 11
ℹ fail 0
```

(Timings and some summary lines removed.) The tests use Node's built-in runner and cover `analyze.js` only. `app.js` has no automated tests, and no test uses a recording from a live server.

---

Next: [Troubleshooting →](troubleshooting.md)
