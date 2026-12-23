// Turns a FiveM "profiler saveJSON" recording into per-resource timings.
// Loaded by the page with a <script> tag and by the tests with require().
(function (root) {
  'use strict';

  const LISTED_SCOPES = 8;

  // Resource spans are named "tick (resource)" or "event:name (resource)".
  function resourceSpan(name) {
    if (typeof name !== 'string' || !name.endsWith(')')) return null;
    let open = -1;
    if (name.startsWith('tick (')) {
      open = 5;
    } else if (name.startsWith('event:')) {
      // event and resource names may both contain brackets: take the pair that closes last
      for (let i = name.length - 1, depth = 0; i >= 0 && open < 0; i--) {
        if (name[i] === ')') depth++;
        else if (name[i] === '(' && --depth === 0) open = i;
      }
    }
    if (open < 1 || name[open - 1] !== ' ' || open + 2 >= name.length) return null;
    return { label: name.slice(0, open - 1), owner: name.slice(open + 1, -1) };
  }

  function analyze(recording) {
    const events = recording && recording.traceEvents;
    if (!Array.isArray(events)) {
      throw new Error('Not a profiler recording: use "profiler saveJSON <file>".');
    }

    const stacks = new Map(); // thread id -> open spans
    const resources = new Map();
    const frames = []; // per frame: Map(resource -> microseconds)
    let beginFrames = 0;
    let closedIn = -1; // index of the latest frame in which a span ended
    const resourceThreads = new Set(); // thread ids with tick or event spans
    const unowned = new Map(); // thread id -> spans that belong to no resource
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
        const match = resourceSpan(event.name);
        const parent = stack[stack.length - 1];
        // a plain scope belongs to the resource that contains it
        const owner = match ? match.owner : parent ? parent.owner : null;
        if (match) resourceThreads.add(event.tid);
        else if (owner === null) unowned.set(event.tid, (unowned.get(event.tid) || 0) + 1);
        stack.push({
          start: event.ts,
          children: 0,
          owner,
          label: match ? match.label : event.name,
          entry: Boolean(match),
        });
        continue;
      }

      const span = stack.pop();
      if (!span) continue;
      closedIn = Math.max(0, beginFrames - 1);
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

      const frame = frames[closedIn] || (frames[closedIn] = new Map());
      frame.set(span.owner, (frame.get(span.owner) || 0) + self);
    }

    if (resources.size === 0) throw new Error('No resource activity found in this recording.');

    // "profiler record N" stops just as the Nth frame begins, so nothing ends in that frame
    const unfinished = beginFrames > 1 && closedIn < beginFrames - 1;
    const frameCount = Math.max(beginFrames - (unfinished ? 1 : 0), frames.length, 1);
    // function spans of "profiler resource" run on threads of their own, over time already in a tick
    let ignoredSpans = 0;
    for (const [tid, count] of unowned) if (!resourceThreads.has(tid)) ignoredSpans += count;
    const ms = (microseconds) => microseconds / 1000;
    const series = Array.from({ length: frameCount }, (_, index) =>
      Object.fromEntries([...(frames[index] || [])].map(([name, value]) => [name, ms(value)])),
    );
    const totals = series.map((frame) => Object.values(frame).reduce((sum, value) => sum + value, 0));
    const scriptMs = totals.reduce((sum, value) => sum + value, 0);

    const list = [...resources]
      .map(([name, data]) => {
        const scopes = [...data.scopes].sort((a, b) => b[1] - a[1]);
        const hidden = scopes.slice(LISTED_SCOPES);
        return {
          name,
          totalMs: ms(data.total),
          avgMs: ms(data.total) / frameCount,
          maxMs: series.reduce((max, frame) => Math.max(max, frame[name] || 0), 0),
          share: scriptMs > 0 ? ms(data.total) / scriptMs : 0,
          calls: data.calls,
          scopes: scopes.slice(0, LISTED_SCOPES).map(([label, value]) => ({ label, totalMs: ms(value) })),
          more: { count: hidden.length, totalMs: ms(hidden.reduce((sum, [, value]) => sum + value, 0)) },
        };
      })
      .sort((a, b) => b.totalMs - a.totalMs);

    return {
      frames: frameCount,
      durationMs: first === null ? 0 : ms(last - first),
      avgFrameMs: scriptMs / frameCount,
      worstFrameMs: totals.reduce((max, value) => Math.max(max, value), 0),
      resources: list,
      series,
      ignoredSpans,
    };
  }

  /**
   * At most `size` points; each keeps the worst frame of its group so spikes stay visible.
   * `at` holds the index in `values` of each point.
   */
  function downsample(values, size) {
    const step = Math.max(1, Math.ceil(values.length / size));
    const points = [];
    const at = [];
    for (let i = 0; i < values.length; i += step) {
      let peak = i;
      for (let j = i + 1; j < Math.min(i + step, values.length); j++) {
        if (values[j] > values[peak]) peak = j;
      }
      points.push(values[peak]);
      at.push(peak);
    }
    return { step, points, at };
  }

  const api = { analyze, downsample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Resmon = api;
})(this);
