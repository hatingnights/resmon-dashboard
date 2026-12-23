// Writes two SYNTHETIC client recordings for docs/tutorial.md: before.json and after.json.
// Same span names as "profiler saveJSON"; the timings are invented, no game or server is involved.
//
//   node examples/make-tutorial.js [output folder]     (default: tutorial-data)
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const FRAMES = 240;

function record(fixed) {
  const traceEvents = [];
  let ts = 0;
  const push = (ph, name) => traceEvents.push({ cat: 'blink.user_timing', name, ph, ts, pid: 1, tid: 2 });
  // a span that spends `us` microseconds of its own, then runs whatever is nested in it
  const span = (name, us, nested) => {
    push('B', name);
    ts += Math.round(us);
    if (nested) nested();
    push('E', name);
  };

  for (let frame = 0; frame < FRAMES; frame++) {
    const wave = (period) => 1 + 0.25 * Math.sin(frame / period);
    const tick = (resource, threads) =>
      span(`tick (${resource})`, 12, () => threads.forEach(([name, us]) => span(`thread @${resource}/${name}`, us)));

    traceEvents.push({ name: 'BeginFrame', ph: 'I', ts, pid: 1, tid: 1 });
    push('B', 'Resource Manager Tick');
    tick('inventory', [
      ['client/main.lua[12..38]', (fixed ? 40 : 1100) * wave(9)], // the loop the tutorial fixes
      ['client/main.lua[41..55]', 60],
    ]);
    tick('hud', [['client/main.lua[8..31]', 420 * wave(11)]]);
    tick('garage', [['client/main.lua[5..22]', 190 * wave(13)]]);
    tick('police', [['client/main.lua[20..44]', 140 * wave(8)]]);
    tick('chat', [['client/main.lua[3..9]', 30]]);
    if (frame % 40 === 39) {
      span('event:inventory:refresh (inventory)', 20, () =>
        span('event inventory:refresh [@inventory/client/events.lua[3..30]]', fixed ? 900 : 5200));
    }
    push('E', 'Resource Manager Tick');
    ts += 14000;
  }
  return { traceEvents };
}

const folder = process.argv[2] || 'tutorial-data';
mkdirSync(folder, { recursive: true });
for (const [file, fixed] of [['before.json', false], ['after.json', true]]) {
  writeFileSync(join(folder, file), JSON.stringify(record(fixed)));
  console.log(`wrote ${join(folder, file)}`);
}
