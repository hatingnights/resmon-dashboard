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
  assert.deepEqual(downsample([1, 9, 2, 3, 4], 3), { step: 2, points: [9, 3, 4] });
  assert.deepEqual(downsample([1, 2], 300), { step: 1, points: [1, 2] });
});

test('the sample recording is readable', () => {
  const report = analyze(JSON.parse(readFileSync(join(__dirname, '../examples/sample-recording.json'), 'utf8')));
  assert.equal(report.frames, 240);
  assert.equal(report.resources[0].name, 'inventory');
});
