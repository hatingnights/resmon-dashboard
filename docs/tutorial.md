[← README](../README.md)

# Tutorial: from a recording to a fix

Record a session, find the thread that costs the most, change it and measure again.

The pictures and numbers on this page come from **synthetic recordings** built by `examples/make-tutorial.js`. The dashboard has not been run on a recording from a live server, so your labels and numbers will differ.

## What you need

- A modern browser.
- A FiveM server, or a game client connected to one, to record your own data.
- Node.js 18 or newer, only for the practice files and the tests.

```bash
git clone https://github.com/hatingnights/resmon-dashboard.git
cd resmon-dashboard
```

### Practice files (to follow along without a server)

```bash
node examples/make-tutorial.js
```

```text
wrote tutorial-data\before.json
wrote tutorial-data\after.json
```

`before.json` has an expensive `inventory` resource; `after.json` is the same session with that resource made cheaper. The `tutorial-data` folder can be deleted afterwards. To write somewhere else, pass a folder name as the argument.

With the practice files, skip to [step 2](#2-open-the-recording).

## 1. Record

Do whatever makes the game or server slow while the profiler is running: a recording only contains what happened during it.

The commands are the ones in FiveM's [profiler guide](https://docs.fivem.net/docs/scripting-manual/debugging/using-profiler/).

### On the server

Type in the server console:

```cfg
profiler record 500
profiler status
profiler saveJSON server-before.json
```

- `profiler record 500` records 500 frames and stops by itself. A frame here is one server tick. The dashboard will show 499: recording stops as the last one begins, so it holds nothing and is not counted.
- `profiler status` tells you whether it is still recording. Save once it has stopped.
- `profiler saveJSON` prints `Save complete` when the file is ready.

The FiveM guide says the file lands in the folder that contains your `run.bat`.

### On the client

Press **F8** in game and type the same commands, with another file name:

```cfg
profiler record 500
profiler saveJSON client-before.json
```

A frame here is one rendered frame, so at 60 FPS the 500 frames take about 8 seconds.

Going by FiveM's source (not tried on a real install), the client writes the file in the `citizen` folder of the game application, by default `%LocalAppData%\FiveM\FiveM.app\citizen\`. Give a plain file name, not a full path. Client recordings also store a screenshot per frame, which makes them much larger than server ones.

> A new `profiler record` throws away the previous one. Save before recording again, and use `saveJSON`: the file written by `profiler save` is binary and the dashboard cannot read it.

## 2. Open the recording

Double-click `web/index.html`. Then drop the file on the page, or click the box and choose it. For the practice run, load `tutorial-data/before.json`.

## 3. Read the numbers

Start with the four tiles. For `before.json`:

| Tile | Value | Meaning |
| --- | --- | --- |
| average script time per frame | 2.151 ms | what all resources together cost per frame, on average |
| worst frame | 7.463 ms | the most expensive single frame |
| frames recorded | 240 | length of the recording |
| active resources | 5 | resources that appear in it |

A worst frame far above the average means spikes. The chart shows where they are; hover it to read one frame.

![Per-frame chart with regular tall spikes from inventory; the tooltip on frame 40 shows inventory at 6.137 ms and every other resource below 0.4 ms](images/spike.png)

Here `inventory` has a steady cost of about 1 ms and a spike every 40 frames. The other resources stay flat.

## 4. Find the costly thread

The **Resources** table is sorted by cost. `inventory` is first, with 61.0% of all script time. Click its row:

![The inventory row opened, listing five entries with their total time; thread main.lua lines 12 to 38 is first with 266.2 ms](images/threads.png)

```text
266.2 ms total: thread @inventory/client/main.lua[12..38]
31.2 ms total: event inventory:refresh [@inventory/client/events.lua[3..30]]
14.4 ms total: thread @inventory/client/main.lua[41..55]
2.880 ms total: tick
0.120 ms total: event:inventory:refresh
```

These are totals over the whole recording. How to read them:

- `thread @inventory/client/main.lua[12..38]` is a thread whose function runs from line 12 to line 38 of `client/main.lua` in the `inventory` resource. Open the file there.
- `event inventory:refresh [...]` is an event handler, with the file and lines where it is written.
- `tick` and `event:inventory:refresh` are the time spent in the resource outside those named parts.

Two things stand out:

- **The steady cost.** 266.2 ms ÷ 240 frames ≈ 1.1 ms in every frame, from one thread.
- **The spikes.** `Calls` is 246: one tick in each of the 240 frames, plus 6 events. So the 31.2 ms of the handler come in 6 bursts of about 5.2 ms.

### A thread is too long to guess which part is slow

FiveM has two natives that add your own entries to the list:

```lua
ProfilerEnterScope('draw markers')
-- the code you want to measure
ProfilerExitScope()
```

Call `ProfilerExitScope` before any `Wait`, otherwise the entries get mixed up. Record again and the new name appears under the resource.

## 5. Fix it

The usual cause of a steady cost is a loop that runs every frame even when it has nothing to do. An example of that shape (illustrative code, not run in game; `DrawStashMarker` stands for your `DrawMarker` call):

```lua
-- before: checks every stash in every frame
CreateThread(function()
    while true do
        Wait(0)
        for _, stash in ipairs(Config.Stashes) do
            if #(GetEntityCoords(PlayerPedId()) - stash) < 10.0 then
                DrawStashMarker(stash)
            end
        end
    end
end)
```

```lua
-- after: sleeps 500 ms while no stash is near
CreateThread(function()
    while true do
        local sleep = 500
        local position = GetEntityCoords(PlayerPedId())
        for _, stash in ipairs(Config.Stashes) do
            if #(position - stash) < 10.0 then
                sleep = 0
                DrawStashMarker(stash)
            end
        end
        Wait(sleep)
    end
end)
```

For a spike in an event handler, make the handler do less (update only what changed, not the whole list), or spread the work over several frames.

Restart the resource to apply the change, for example with `restart inventory` in the server console.

## 6. Record again and compare

Record under the same conditions: same place, same number of players, same number of frames.

```cfg
profiler record 500
profiler saveJSON client-after.json
```

Load the old file first and the new one second (with the practice files, `before.json` and then `after.json`). Load them one at a time: if you pick both together, the order may not be the one you clicked.

![Comparison table with before.json, after.json and Change columns; inventory goes from 1.312 ms to 0.135 ms, a change of -1.176 ms](images/compare.png)

`Change` is the last file minus the first, so a negative number means cheaper. In the practice run:

| | before | after |
| --- | --- | --- |
| average script time per frame | 2.151 ms | 0.974 ms |
| worst frame | 7.463 ms | 1.965 ms |
| `inventory`, average per frame | 1.312 ms | 0.135 ms |

The practice files are identical apart from `inventory`. Real recordings are never that clean: record each side more than once before trusting a small difference.

---

Next: [Reference →](reference.md)
