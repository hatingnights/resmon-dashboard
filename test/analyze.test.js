const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { analyze, downsample } = require('../web/analyze.js');

const span = (ph, name, ts, tid = 2) => ({ cat: 'blink.user_timing', name, ph, ts, pid: 1, tid });
const frame = (ts) => ({ name: 'BeginFrame', ph: 'I', ts, pid: 1, tid: 1 });

test('counts self time, scopes and frames', () => {
  const report = analyze({
    traceEvents: [
      { name: 'thread_name', ph: 'M', ts: 0 },
      frame(0),
      span('B', 'Resource Manager Tick', 0),
      span('B', 'tick (shop)', 0),
      span('B', 'thread @shop/a.lua:1', 1000),
      // an event handled by another resource while shop is running
      span('B', 'event:pay (bank)', 2000),
      span('E', 'event:pay (bank)', 5000),
      span('E', 'thread @shop/a.lua:1', 6000),
      span('E', 'tick (shop)', 7000),
      span('E', 'Resource Manager Tick', 9000),
      frame(16000),
      span('B', 'tick (shop)', 16000),
      span('E', 'tick (shop)', 17000),
    ],
  });
  assert.equal(report.frames, 2);
  assert.deepEqual(report.resources.map((r) => [r.name, r.totalMs, r.avgMs, r.maxMs, r.calls]), [
    ['shop', 5, 2.5, 4, 2],
    ['bank', 3, 1.5, 3, 1],
  ]);
  assert.equal(report.worstFrameMs, 7);
  assert.equal(report.resources[0].scopes.find((s) => s.label === 'thread @shop/a.lua:1').totalMs, 2);
});

test('ignores unmatched events and rejects other files', () => {
  const report = analyze({
    traceEvents: [span('E', 'tick (a)', 1), span('B', 'tick (a)', 2), span('E', 'tick (a)', 4), span('B', 'tick (b)', 5)],
  });
  assert.deepEqual(report.resources.map((r) => r.name), ['a']);
  assert.throws(() => analyze({}), /saveJSON/);
  assert.throws(() => analyze({ traceEvents: [] }), /No resource activity/);
});

test('downsampling keeps spikes', () => {
  assert.deepEqual(downsample([1, 9, 2, 3, 4], 3), { step: 2, points: [9, 3, 4], at: [1, 3, 4] });
  assert.deepEqual(downsample([1, 2], 300), { step: 1, points: [1, 2], at: [0, 1] });
});

const readSample = () => analyze(JSON.parse(readFileSync(join(__dirname, '../examples/sample-recording.json'), 'utf8')));

test('the sample recording is readable', () => {
  const report = readSample();
  assert.equal(report.frames, 240);
  assert.equal(report.resources[0].name, 'inventory');
});

// a span that starts and ends
const work = (name, ts, duration, tid) => [span('B', name, ts, tid), span('E', name, ts + duration, tid)];

test('does not count the unfinished last frame of "profiler record N"', () => {
  // Profiler.cpp stops inside the Nth BeginTick: BeginFrame, an open manager tick, nothing else
  const report = analyze({
    traceEvents: [
      frame(0), ...work('tick (a)', 0, 3000),
      frame(10000), ...work('tick (a)', 10000, 3000),
      frame(20000), span('B', 'Resource Manager Tick', 20000),
    ],
  });
  assert.equal(report.frames, 2);
  assert.equal(report.series.length, 2);
  assert.equal(report.avgFrameMs, 3);
  assert.equal(report.resources[0].avgMs, 3);
});

test('counts idle frames in the middle, and an idle last frame that finished', () => {
  const idle = (ts) => [frame(ts), ...work('Resource Manager Tick', ts, 10)];
  const report = analyze({
    traceEvents: [frame(0), ...work('tick (a)', 0, 3000), ...idle(10000), frame(20000), ...work('tick (a)', 20000, 3000), ...idle(30000)],
  });
  assert.equal(report.frames, 4);
  assert.equal(report.avgFrameMs, 1.5);
});

test('downsampling remembers which frame holds each peak', () => {
  assert.deepEqual(downsample([1, 9, 2, 3, 4], 3).at, [1, 3, 4]);
});

test('counts, without adding, the function spans of "profiler resource"', () => {
  // they sit on the resource's own thread and repeat time already inside its tick
  const report = analyze({
    traceEvents: [
      span('B', 'Resource Manager Tick', 0),
      span('B', 'tick (a)', 0),
      ...work('@a/x.lua', 100, 800, 3),
      span('E', 'tick (a)', 1000),
      span('E', 'Resource Manager Tick', 1100),
    ],
  });
  assert.equal(report.resources[0].totalMs, 1);
  assert.equal(report.ignoredSpans, 1);
  assert.equal(readSample().ignoredSpans, 0);
});

test('keeps resource names that contain parentheses', () => {
  const report = analyze({
    traceEvents: [...work('tick (a(old))', 0, 1000), ...work('event:pay (x) (bank (copy))', 2000, 3000)],
  });
  assert.deepEqual(report.resources.map((r) => [r.name, r.scopes[0].label]), [
    ['bank (copy)', 'event:pay (x)'],
    ['a(old)', 'tick'],
  ]);
});

test('says how much is left out of the eight listed threads and events', () => {
  const events = [span('B', 'tick (a)', 0)];
  // twelve threads of 1, 2, ... 12 ms, then 1 ms of the tick itself
  for (let i = 1, ts = 0; i <= 12; ts += i * 1000, i++) events.push(...work(`thread ${i}`, ts, i * 1000));
  events.push(span('E', 'tick (a)', 79000));
  const [resource] = analyze({ traceEvents: events }).resources;
  assert.equal(resource.scopes.length, 8);
  assert.deepEqual(resource.more, { count: 5, totalMs: 1 + 2 + 3 + 4 + 1 });
});

test('the sample names threads the way FiveM does', () => {
  const labels = readSample().resources.flatMap((r) => r.scopes.map((s) => s.label)).filter((label) => label !== 'tick');
  assert.ok(labels.length > 0);
  for (const label of labels) assert.match(label, /^thread @[\w-]+\/[\w/]+\.lua\[\d+\.\.\d+\]$/);
});
