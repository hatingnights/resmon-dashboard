[← README](../README.md)

# Troubleshooting

The messages from FiveM quoted here are copied from its source; they were not observed on a live server.

## Loading a file

### `Not a profiler recording: use "profiler saveJSON <file>".`

The file is valid JSON but has no `traceEvents` list. Check that you picked the file written by `profiler saveJSON`, not another `.json` file.

### `Unexpected token … is not valid JSON`

The file is not JSON. The usual causes:

- it was written by `profiler save`, which produces a binary file: record again, or run `profiler saveJSON` if the recording is still in the buffer;
- it was copied before the profiler printed `Save complete`, so it is cut short (the parser's wording is then different).

The exact text depends on your browser.

### `No resource activity found in this recording.`

The file has no finished `tick (resource)` or `event:name (resource)` span. This happens with a recording that was stopped almost at once. Record more frames.

### The page is slow or stops responding on a big file

The whole file is read and parsed in memory. Record fewer frames. Client recordings are the heavy ones because they hold a screenshot per frame.

## Recording

### `A recording is already taking place`

Wait for it to finish, or run `profiler record stop`.

### `Invalid path <file>.`

The profiler could not create the file. Try a plain file name such as `run.json`.

### `` `profiler …` not found. See `profiler help` for available commands ``

Check the spelling: `saveJSON` has capital `JSON`.

### I cannot find the saved file

- **Server:** FiveM's guide says the folder that contains `run.bat`. If you start the server another way, search for the file name.
- **Client:** going by the source, the `citizen` folder of the game application, by default `%LocalAppData%\FiveM\FiveM.app\citizen\`.

## Reading the report

### The numbers differ from `resmon`

`resmon` is a live readout; the dashboard shows averages over the frames of one recording, counting only time inside resource ticks and events. Use the dashboard to compare resources and recordings, not to reproduce `resmon`'s figures.

### One frame fewer than I recorded

Expected with `profiler record N`: the last frame never finishes, so it is not counted. See [Self time and frames](reference.md#self-time-and-frames).

### A resource is missing

It has no finished `tick` or `event` span in the file: it did nothing while the profiler was recording.

### A resource only shows `tick`

No named thread or scope was recorded for it. Named thread entries come from the Lua and C# runtimes. To get entries of your own, use `ProfilerEnterScope` and `ProfilerExitScope` (see the [tutorial](tutorial.md#4-find-the-costly-thread)).

### `Function-level entries from "profiler resource" are not shown`

The file was recorded with `profiler resource`. Tick and event times are complete; the function-by-function detail is not read. Use `profiler view` for that.

### A thread I know about is not listed

Only the 8 most expensive entries of each resource are listed. The line `+ N more not listed` gives the total of the others.

### The comparison is the wrong way round

`Change` is the last file loaded minus the first. Reload the page and load the old recording first, then the new one.

---

Next: [Tutorial →](tutorial.md)
