// Writes a SYNTHETIC recording in the same shape as "profiler saveJSON",
// useful to try the dashboard without a server.
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const resources = [
  ['inventory', 900], ['hud', 450], ['garage', 260], ['police', 180],
  ['weather', 90], ['shops', 60], ['chat', 30],
];

let ts = 0;
const traceEvents = [];
const push = (ph, name, tid = 2) => traceEvents.push({ cat: 'blink.user_timing', name, ph, ts, pid: 1, tid });

for (let frame = 0; frame < 240; frame++) {
  traceEvents.push({ name: 'BeginFrame', ph: 'I', ts, pid: 1, tid: 1 });
  push('B', 'Resource Manager Tick');
  resources.forEach(([name, cost], index) => {
    const spike = name === 'inventory' && frame % 60 === 59 ? 6 : 1;
    const time = Math.round(cost * spike * (1 + 0.3 * Math.sin(frame / (7 + index))));
    push('B', `tick (${name})`);
    ts += Math.round(time * 0.2);
    // FiveM names a Lua thread after its file and the first and last line of its function
    push('B', `thread @${name}/client/main.lua[10..24]`);
    ts += Math.round(time * 0.8);
    push('E', `thread @${name}/client/main.lua[10..24]`);
    push('E', `tick (${name})`);
  });
  push('E', 'Resource Manager Tick');
  ts += 16000;
}

writeFileSync(join(__dirname, 'sample-recording.json'), JSON.stringify({ traceEvents }));
