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

**resmon-dashboard** turns **FiveM** profiler recordings into a readable report: which resources cost the most time, when the spikes happen and which threads or events cause them. It is a single web page with no dependencies, and your files never leave your computer.

![Dashboard with sample data](docs/dashboard.jpg)

<sub>Screenshot made with the synthetic sample recording.</sub>

<br />

## Usage

1. Download the repository.
2. Record on your server console (or in the F8 console for client performance):

```cfg
profiler record 500
profiler saveJSON run.json
```

On a server the file is written in the server folder.

3. Open `web/index.html` in a browser and drop `run.json` on the page.

To try it without a server, load `examples/sample-recording.json`.

<br />

## What You See

- Average and worst script time per frame
- A per-frame chart of the five most expensive resources
- A table with average, worst frame, share and number of calls per resource
- The threads and events behind each resource (click a row)
- With two or more recordings, a before / after comparison

<br />

## How It Measures

- Times come from the `tick (resource)` and `event:name (resource)` spans in the recording.
- Nested time is counted once, for the resource that actually runs it.
- The figures are **averages over the recorded frames**, so they can differ from the live `resmon` overlay.
- Very large recordings can be slow to open: a few hundred frames are usually enough.

<br />

## Tests

```bash
npm test
```

The parser is tested against the event format of FiveM's [`Profiler.cpp`](https://github.com/citizenfx/fivem/blob/master/code/components/citizen-scripting-core/src/Profiler.cpp), using synthetic recordings.

<br />

---

<div align="center">

<sub>Designed & developed by hatingnights · Rage Studios · MIT License</sub>

</div>
