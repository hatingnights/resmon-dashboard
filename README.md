<div align="center">

<img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=500&size=28&duration=3500&pause=1200&color=F97316&center=true&vCenter=true&width=700&lines=resmon-dashboard.;FiveM+Performance+Dashboard.;Find+the+Resource+That+Costs+You." />

<p>
  <img src="https://img.shields.io/badge/FiveM-profiler%20saveJSON-F97316?style=flat-square" />
  <img src="https://img.shields.io/badge/Runs%20In-Your%20Browser-181818?style=flat-square" />
  <img src="https://img.shields.io/badge/License-MIT-5865F2?style=flat-square" />
</p>

</div>

<br />

## Overview

**resmon-dashboard** turns **FiveM** profiler recordings into a readable report: which resources cost the most time, when the spikes happen and which threads or events cause them. It is a single web page with no dependencies and no build step. The page makes no network requests, so your recordings stay on your computer.

<br />

## Showcase

![Animation: a recording is loaded, a resource row is opened to list its threads and events, then a second recording is loaded and compared](docs/images/demo.webp)

<sub>The real page with synthetic recordings. No game or server produced these numbers.</sub>

**The overview: totals and spikes**

![Overview of the sample recording: 2.075 ms average script time per frame, 7.903 ms worst frame, 240 frames, 7 resources, and a per-frame chart where inventory spikes four times](docs/images/overview.png)

**Which thread costs the time**

![Resources table with the inventory row open: one thread accounts for 266.2 ms of the recording, followed by an event handler and a second thread](docs/images/threads.png)

**What a change did**

![Comparison table: inventory goes from 1.312 ms to 0.135 ms per frame, the other four resources do not change](docs/images/compare.png)

<br />

## Quick Start

1. Get the code:

```bash
git clone https://github.com/hatingnights/resmon-dashboard.git
```

2. Record in your server console, or in the F8 console for client performance:

```cfg
profiler record 500
profiler saveJSON run.json
```

Run the second command once the recording has stopped.

3. Open `web/index.html` in a browser and drop `run.json` on the page.

No server at hand? Drop `examples/sample-recording.json` on the page.

<br />

## What You See

- Average and worst script time per frame
- A per-frame chart of the five most expensive resources, plus the rest as `Other`
- A table with average, worst frame, share and number of calls per resource
- The threads and events behind each resource (click a row)
- With two or more recordings, a before / after comparison

<br />

## Documentation

| Page | What is in it |
| --- | --- |
| [Tutorial](docs/tutorial.md) | Record, open, read the numbers, find the costly thread, fix it, compare |
| [Reference](docs/reference.md) | Every panel and column, how each number is computed, accepted input |
| [How it works](docs/how-it-works.md) | Code layout, design decisions, privacy, extending, tests |
| [Troubleshooting](docs/troubleshooting.md) | Error messages and common questions |

<br />

## Limits

- It has **not been run on a recording from a live server**. The parser follows the format written by FiveM's [`Profiler.cpp`](https://github.com/citizenfx/fivem/blob/master/code/components/citizen-scripting-core/src/Profiler.cpp) and is tested with synthetic data.
- The figures are **averages over the recorded frames**, so they can differ from the live `resmon` overlay.
- Each resource lists its 8 most expensive threads and events, then how many more there are and their total.
- Function-level data from `profiler resource` is not shown; the page tells you when a file has it.
- The page was checked in Microsoft Edge on Windows. Other browsers and systems were not tried.
- The whole file is loaded into memory: very large recordings can be slow to open.

<br />

## Tests

```bash
npm test
```

Needs Node.js 18 or newer. The tests cover the parser, not the page.

<br />

---

<div align="center">

<sub>Designed & developed by hatingnights · Rage Studios · MIT License</sub>

</div>
