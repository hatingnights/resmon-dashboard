[← README](../README.md)

# Reference

Everything here is taken from [`web/analyze.js`](../web/analyze.js) and [`web/app.js`](../web/app.js). Statements about FiveM itself come from reading its source, not from a live server.

## Input

A JSON file holding an object with a `traceEvents` array, which is what `profiler saveJSON <file>` writes.

The fields that are read are `name`, `ph`, `ts` (microseconds) and `tid`.

| Event | Effect |
| --- | --- |
| `name` is `BeginFrame` | the next frame starts |
| `ph` is `"B"` | opens a span on thread `tid` |
| `ph` is `"E"` | closes the latest open span on that `tid` (its name is not checked) |
| anything else (metadata, screenshots, counters) | ignored |

How a span gets a resource:

| Span name | Counted for |
| --- | --- |
| `tick (resource)` | that resource (its name may contain brackets); adds one call |
| `event:name (resource)` | that resource; adds one call |
| any other name, inside one of the above | the surrounding resource, listed under its own name |
| any other name, outside them | nobody (for example the own time of `Resource Manager Tick`) |

- An `E` with no open span is ignored. A `B` that is never closed is not counted.
- Not accepted: the binary file from `profiler save`, or a bare array of events.

A minimal input:

```json
{ "traceEvents": [
  { "name": "BeginFrame", "ph": "I", "ts": 0, "tid": 1 },
  { "name": "tick (shop)", "ph": "B", "ts": 0, "tid": 2 },
  { "name": "thread @shop/a.lua[1..9]", "ph": "B", "ts": 1000, "tid": 2 },
  { "name": "thread @shop/a.lua[1..9]", "ph": "E", "ts": 4000, "tid": 2 },
  { "name": "tick (shop)", "ph": "E", "ts": 5000, "tid": 2 }
] }
```

`shop` gets 5 ms and one call: 3 ms under the thread and 2 ms under `tick`.

## Self time and frames

**Self time** is the duration of a span minus the duration of the spans nested in it on the same `tid`. Every microsecond is counted once, for the innermost span. If an event handled by resource B runs inside a thread of resource A, that time is B's, not A's.

**Frames** are counted from `BeginFrame` events. A span belongs to the latest frame started when the span *ends*; work between two ticks is counted in the earlier frame, and anything before the first `BeginFrame` in frame 1. A file with no `BeginFrame` is treated as a single frame.

**The last frame is not counted if nothing ends in it.** `profiler record N` stops just as the Nth frame begins (`BeginTick` in FiveM's `Profiler.cpp`), leaving a `BeginFrame` and an unfinished `Resource Manager Tick`. Such a recording has N − 1 frames. Idle frames elsewhere still count, and so does an idle last frame whose tick finished.

## Loading files

- Click the box to choose one or more `.json` files, or drop them anywhere on the page.
- Each file is added to the list. Loading the same file twice lists it twice. To remove recordings, reload the page.
- **Recording** (dropdown) selects what the tiles, chart and table show. After a load it points to the last file added. It does not affect the comparison.

## Tiles

| Tile | Computed as |
| --- | --- |
| average script time per frame | self time of all resources ÷ frames |
| worst frame | the largest total of all resources within one frame |
| frames recorded | number of `BeginFrame` events, at least 1, without an unfinished last frame |
| active resources | resources with at least one closed span |

"Script time" means time attributed to a resource. It is not the whole frame time of the game or server.

## Chart: script time per frame

- One line each for the five resources with the most total time. If there are more, `Other` is the sum of the rest.
- Lines are drawn over each other, not stacked. The vertical axis goes from 0 to the highest point, in ms.
- At most 300 points per line. With more than 300 frames, frames are grouped by `ceil(frames / 300)` and each line shows **its own worst frame** of the group, so spikes stay visible. The note above the chart says how many frames a point covers.
- The tooltip is titled `Frame k`. When frames are grouped it is titled `Frames a–b` and every line names the frame its value comes from, such as `(frame 2)`; different lines can name different frames.

## Resources table

Rows are ordered by total self time, highest first.

| Column | Computed as |
| --- | --- |
| Resource | the name between brackets in the span |
| Average / frame | the resource's self time ÷ all frames, including frames where it did nothing |
| Worst frame | its largest self time within one frame |
| Share of script time | its self time ÷ the self time of all resources |
| Calls | number of closed `tick (…)` and `event:… (…)` spans |

`Calls` is not the number of times one of your functions ran. The worst frames of different resources can be different frames, so they do not add up to the **worst frame** tile.

### Opened row

Click a row, or focus it with Tab and press Enter or Space. Each line reads `<time> total: <label>`: self time over the **whole recording**, not per frame. The **8** most expensive labels are listed. If there are more, a last line reads `+ N more not listed: <time> total`.

| Label | What it is |
| --- | --- |
| `tick` | time in the resource's tick outside any named part |
| `event:name` | time in an event dispatch outside any named part |
| `thread @res/file.lua[a..b]` | a Lua thread; `a` and `b` are the first and last line of its function |
| `event name [@res/file.lua[a..b]]` | a Lua event handler |
| `ref call [@res/file.lua[a..b]]` | a Lua function called through a reference, such as an export |
| any other text | a scope added with `ProfilerEnterScope` or by the script runtime |

The Lua name formats come from FiveM's Lua runtime and its `scheduler.lua`, and labels are shown exactly as the file has them. The C# runtimes add scopes of their own. No such calls turned up in the JavaScript runtime, so a JavaScript resource may only show `tick` and `event:` lines.

`profiler resource <name>` also records function-level spans, on a separate thread id per resource. They cover time during which the resource was already running, so adding them would count it twice. The dashboard ignores them and says so above the tiles, with their number.

## Comparison

Appears once two or more recordings are loaded.

- One column per recording, headed by its file name, in the order they were loaded.
- Each cell is the resource's average per frame; `-` if it is not in that recording.
- **Change** = average in the *last* recording − average in the *first*. A missing resource counts as 0. Recordings in between are shown but not used.
- Rows are ordered by the average in the last recording.

## Number format

Times are in milliseconds, with 3 decimals below 10 ms and 1 decimal from 10 ms up (negative changes always have 3). Shares have 1 decimal.

## Messages

Problems appear under the drop box as `<file name>: <message>`, one line per file. Other files in the same selection still load.

| Message | Cause |
| --- | --- |
| `Not a profiler recording: use "profiler saveJSON <file>".` | no `traceEvents` array |
| `No resource activity found in this recording.` | no closed resource span |
| a JSON parser message, such as `Unexpected token 'h', "hello" is not valid JSON` | the file is not JSON (wording depends on the browser; this one is from Edge) |

## Profiler commands

| Command | Effect |
| --- | --- |
| `profiler record <frames>` | record that many frames, then stop |
| `profiler record start` | record until stopped |
| `profiler record stop` | stop recording |
| `profiler status` | is it recording, and how much is in the buffer |
| `profiler saveJSON <file>` | write the file this dashboard reads |
| `profiler help` | list the subcommands |

## Parser API

`web/analyze.js` works with `require()` in Node and as `window.Resmon` in the page.

**`analyze(recording)`** takes the parsed JSON and returns:

| Field | Content |
| --- | --- |
| `frames` | number of frames |
| `durationMs` | last minus first `B`/`E` timestamp (not shown on the page) |
| `avgFrameMs`, `worstFrameMs` | the first two tiles |
| `resources[]` | `name`, `totalMs`, `avgMs`, `maxMs`, `share` (0 to 1), `calls`, `scopes[]` (`label`, `totalMs`; 8 at most), `more` (`count` and `totalMs` of the labels left out) |
| `series[]` | one object per frame: resource name → ms |
| `ignoredSpans` | spans on threads that carry no `tick` or `event:` span |

It throws an `Error` with one of the two messages above.

**`downsample(values, size)`** returns `{ step, points, at }`: `values` cut into groups of `step = max(1, ceil(length / size))`. `points` holds the maximum of each group and `at` its index in `values` (the first one, on a tie).

## Scripts

| Command | Effect |
| --- | --- |
| `npm test` | run the parser tests |
| `npm run sample` | rewrite `examples/sample-recording.json` |
| `node examples/make-tutorial.js [folder]` | write `before.json` and `after.json` (default folder `tutorial-data`) |

---

Next: [How it works →](how-it-works.md)
