// Turns a FiveM "profiler saveJSON" recording into per-resource timings.
// Loaded by the page with a <script> tag and by the tests with require().
(function (root) {
  'use strict';

  // Resource spans are named "tick (resource)" or "event:name (resource)".
  const RESOURCE_SPAN = /^(tick|event:[\s\S]*) \(([^()]+)\)$/;

  function analyze(recording) {
    const events = recording && recording.traceEvents;
    if (!Array.isArray(events)) {
      throw new Error('Not a profiler recording: use "profiler saveJSON <file>".');
    }

    const stacks = new Map(); // thread id -> open spans
    const resources = new Map();
    const frames = []; // per frame: Map(resource -> microseconds)
    let beginFrames = 0;
    let first = null;
    let last = null;

    for (const event of events) {
      if (event.name === 'BeginFrame') {
        beginFrames++;
        continue;
      }
      if (event.ph !== 'B' && event.ph !== 'E') continue;
      if (first === null) first = event.ts;
      last = event.ts;

      let stack = stacks.get(event.tid);
      if (!stack) stacks.set(event.tid, (stack = []));

      if (event.ph === 'B') {
        const match = RESOURCE_SPAN.exec(event.name);
        const parent = stack[stack.length - 1];
        stack.push({
          start: event.ts,
          children: 0,
          // a plain scope belongs to the resource that contains it
          owner: match ? match[2] : parent ? parent.owner : null,
          label: match ? match[1] : event.name,
          entry: Boolean(match),
        });
        continue;
      }

      const span = stack.pop();
      if (!span) continue;
      const duration = event.ts - span.start;
      const parent = stack[stack.length - 1];
      if (parent) parent.children += duration;
      if (span.owner === null) continue;

      // self time: nested spans are counted once, on their own owner
      const self = Math.max(0, duration - span.children);
      let resource = resources.get(span.owner);
      if (!resource) resources.set(span.owner, (resource = { total: 0, calls: 0, scopes: new Map() }));
      resource.total += self;
      if (span.entry) resource.calls++;
      resource.scopes.set(span.label, (resource.scopes.get(span.label) || 0) + self);

      const index = Math.max(0, beginFrames - 1);
      const frame = frames[index] || (frames[index] = new Map());
      frame.set(span.owner, (frame.get(span.owner) || 0) + self);
    }

    if (resources.size === 0) throw new Error('No resource activity found in this recording.');

    const frameCount = Math.max(beginFrames, frames.length, 1);
    const ms = (microseconds) => microseconds / 1000;
    const series = Array.from({ length: frameCount }, (_, index) =>
      Object.fromEntries([...(frames[index] || [])].map(([name, value]) => [name, ms(value)])),
    );
    const totals = series.map((frame) => Object.values(frame).reduce((sum, value) => sum + value, 0));
    const scriptMs = totals.reduce((sum, value) => sum + value, 0);

    const list = [...resources]
      .map(([name, data]) => ({
        name,
        totalMs: ms(data.total),
        avgMs: ms(data.total) / frameCount,
        maxMs: series.reduce((max, frame) => Math.max(max, frame[name] || 0), 0),
        share: scriptMs > 0 ? ms(data.total) / scriptMs : 0,
        calls: data.calls,
        scopes: [...data.scopes]
          .map(([label, value]) => ({ label, totalMs: ms(value) }))
          .sort((a, b) => b.totalMs - a.totalMs)
          .slice(0, 8),
      }))
      .sort((a, b) => b.totalMs - a.totalMs);

    return {
      frames: frameCount,
      durationMs: first === null ? 0 : ms(last - first),
      avgFrameMs: scriptMs / frameCount,
      worstFrameMs: totals.reduce((max, value) => Math.max(max, value), 0),
      resources: list,
      series,
    };
  }

  /** At most `size` points; each keeps the worst frame of its group so spikes stay visible. */
  function downsample(values, size) {
    const step = Math.max(1, Math.ceil(values.length / size));
    const points = [];
    for (let i = 0; i < values.length; i += step) {
      points.push(Math.max(...values.slice(i, i + step)));
    }
    return { step, points };
  }

  const api = { analyze, downsample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Resmon = api;
})(this);
