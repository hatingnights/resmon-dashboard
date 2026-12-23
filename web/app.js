// Page logic. File contents are untrusted: they only ever reach the page as text.
(function () {
  'use strict';

  const { analyze, downsample } = window.Resmon;
  const byId = (id) => document.getElementById(id);
  const recordings = []; // { name, report }
  const fmt = (ms) => `${ms.toFixed(ms < 10 ? 3 : 1)} ms`;

  function el(tag, attributes, ...children) {
    const svg = ['svg', 'line', 'path', 'text', 'rect'].includes(tag);
    const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [key, value] of Object.entries(attributes || {})) node.setAttribute(key, value);
    node.append(...children);
    return node;
  }

  const key = (color) => {
    const node = el('span', { class: 'key' });
    node.style.background = color;
    return node;
  };

  async function load(files) {
    const errors = [];
    for (const file of files) {
      try {
        recordings.push({ name: file.name, report: analyze(JSON.parse(await file.text())) });
      } catch (error) {
        errors.push(`${file.name}: ${error.message}`);
      }
    }
    byId('error').textContent = errors.join('\n');
    byId('error').hidden = errors.length === 0;
    if (recordings.length === 0) return;

    const select = byId('recording');
    select.replaceChildren(...recordings.map((item, index) => el('option', { value: index }, item.name)));
    select.value = String(recordings.length - 1);
    byId('report').hidden = false;
    render();
  }

  function render() {
    const { report } = recordings[Number(byId('recording').value)];
    byId('ignored').hidden = report.ignoredSpans === 0;
    byId('ignored').textContent =
      `Function-level entries from "profiler resource" are not shown (${report.ignoredSpans} of them). ` +
      'The times here come from the tick and event entries only.';
    tiles(report);
    chart(report);
    resources(report);
    compare();
  }

  function tiles(report) {
    const data = [
      [fmt(report.avgFrameMs), 'average script time per frame'],
      [fmt(report.worstFrameMs), 'worst frame'],
      [String(report.frames), 'frames recorded'],
      [String(report.resources.length), 'active resources'],
    ];
    byId('tiles').replaceChildren(
      ...data.map(([value, label]) => el('div', { class: 'tile' }, el('b', {}, value), el('span', {}, label))),
    );
  }

  function chart(report) {
    const top = report.resources.slice(0, 5).map((item) => item.name);
    const lines = top.map((name, index) => ({
      name,
      color: `var(--series-${index + 1})`,
      values: report.series.map((frame) => frame[name] || 0),
    }));
    if (report.resources.length > top.length) {
      lines.push({
        name: 'Other',
        color: 'var(--series-other)',
        values: report.series.map((frame) =>
          Object.entries(frame).reduce((sum, [name, value]) => (top.includes(name) ? sum : sum + value), 0),
        ),
      });
    }

    let step = 1;
    for (const line of lines) {
      const sampled = downsample(line.values, 300);
      step = sampled.step;
      line.points = sampled.points;
      line.at = sampled.at;
    }
    byId('chart-note').textContent =
      step === 1 ? 'Milliseconds, one point per frame.' : `Milliseconds. Each point is the worst of ${step} frames.`;
    byId('legend').replaceChildren(...lines.map((line) => el('span', {}, key(line.color), line.name)));

    const width = 960;
    const height = 260;
    const left = 52;
    const bottom = 22;
    const count = lines[0].points.length;
    const max = Math.max(...lines.flatMap((line) => line.points), 0.001);
    const x = (index) => left + (count === 1 ? 0 : (index / (count - 1)) * (width - left - 8));
    const y = (value) => (height - bottom) * (1 - value / max) + 4 * (value / max);

    const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'Script time per frame' });
    for (const part of [0, 0.5, 1]) {
      svg.append(
        el('line', { class: 'grid', x1: left, x2: width - 8, y1: y(max * part), y2: y(max * part) }),
        el('text', { x: left - 6, y: y(max * part) + 4, 'text-anchor': 'end' }, (max * part).toFixed(2)),
      );
    }
    svg.append(
      el('text', { x: left, y: height - 6 }, 'frame 1'),
      el('text', { x: width - 8, y: height - 6, 'text-anchor': 'end' }, `frame ${report.frames}`),
    );
    for (const line of [...lines].reverse()) {
      const path = line.points.map((value, i) => `${i ? 'L' : 'M'}${x(i)} ${y(value)}`).join('');
      const node = el('path', { d: count === 1 ? `${path}h4` : path, fill: 'none', 'stroke-width': 2 });
      node.style.stroke = line.color;
      svg.append(node);
    }

    const cross = el('line', { class: 'cross', y1: 4, y2: height - bottom, visibility: 'hidden' });
    const hit = el('rect', { x: left, y: 0, width: width - left - 8, height: height - bottom, fill: 'transparent' });
    svg.append(cross, hit);

    const tooltip = byId('tooltip');
    hit.addEventListener('pointermove', (event) => {
      const box = svg.getBoundingClientRect();
      const position = ((event.clientX - box.left) / box.width) * width;
      const ratio = (position - left) / (width - left - 8);
      const index = Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1))));
      cross.setAttribute('x1', x(index));
      cross.setAttribute('x2', x(index));
      cross.setAttribute('visibility', 'visible');
      const start = index * step + 1;
      // with grouped frames, each line may have its worst one in a different frame: name it
      const frameOf = (line) => (step === 1 ? '' : ` (frame ${line.at[index] + 1})`);
      tooltip.replaceChildren(
        el('b', {}, step === 1 ? `Frame ${start}` : `Frames ${start}–${Math.min(report.frames, start + step - 1)}`),
        ...lines.map((line) =>
          el('div', {}, key(line.color), `${line.name}: ${fmt(line.points[index])}${frameOf(line)}`),
        ),
      );
      tooltip.hidden = false;
      const card = tooltip.parentElement.getBoundingClientRect();
      const offset = event.clientX - card.left;
      tooltip.style.left = `${offset > card.width / 2 ? offset - tooltip.offsetWidth - 12 : offset + 12}px`;
      tooltip.style.top = `${event.clientY - card.top + 12}px`;
    });
    hit.addEventListener('pointerleave', () => {
      tooltip.hidden = true;
      cross.setAttribute('visibility', 'hidden');
    });
    byId('chart').replaceChildren(svg);
  }

  const header = (names) => el('thead', {}, el('tr', {}, ...names.map((name) => el('th', {}, name))));

  function resources(report) {
    const body = el('tbody', {});
    for (const item of report.resources) {
      const fill = el('i', {});
      fill.style.width = `${(item.share * 100).toFixed(1)}%`;
      const row = el(
        'tr',
        { class: 'row', tabindex: 0, 'aria-expanded': 'false' },
        el('td', {}, item.name),
        el('td', {}, fmt(item.avgMs)),
        el('td', {}, fmt(item.maxMs)),
        el('td', {}, el('span', { class: 'bar' }, fill), `${(item.share * 100).toFixed(1)}%`),
        el('td', {}, String(item.calls)),
      );
      const cell = el(
        'td',
        { colspan: 5 },
        ...item.scopes.map((scope) => el('div', {}, `${fmt(scope.totalMs)} total: ${scope.label}`)),
      );
      if (item.more.count > 0) {
        cell.append(el('div', {}, `+ ${item.more.count} more not listed: ${fmt(item.more.totalMs)} total`));
      }
      const detail = el('tr', { class: 'detail' }, cell);
      detail.hidden = true;
      const toggle = () => {
        detail.hidden = !detail.hidden;
        row.setAttribute('aria-expanded', String(!detail.hidden));
      };
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggle();
        }
      });
      body.append(row, detail);
    }
    byId('resources').replaceChildren(
      header(['Resource', 'Average / frame', 'Worst frame', 'Share of script time', 'Calls']),
      body,
    );
  }

  function compare() {
    byId('compare-card').hidden = recordings.length < 2;
    if (recordings.length < 2) return;
    const maps = recordings.map((item) => new Map(item.report.resources.map((r) => [r.name, r.avgMs])));
    const names = [...new Set(maps.flatMap((map) => [...map.keys()]))];
    const latest = maps[maps.length - 1];
    names.sort((a, b) => (latest.get(b) || 0) - (latest.get(a) || 0));
    const rows = names.map((name) => {
      const change = (latest.get(name) || 0) - (maps[0].get(name) || 0);
      return el(
        'tr',
        {},
        el('td', {}, name),
        ...maps.map((map) => el('td', {}, map.has(name) ? fmt(map.get(name)) : '-')),
        el('td', {}, `${change > 0 ? '+' : ''}${fmt(change)}`),
      );
    });
    byId('compare').replaceChildren(
      header(['Resource', ...recordings.map((item) => item.name), 'Change']),
      el('tbody', {}, ...rows),
    );
  }

  const drop = byId('drop');
  byId('files').addEventListener('change', (event) => {
    load([...event.target.files]);
    event.target.value = '';
  });
  byId('recording').addEventListener('change', render);
  for (const type of ['dragover', 'drop']) {
    window.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.toggle('over', type === 'dragover');
      if (type === 'drop') load([...event.dataTransfer.files]);
    });
  }
  window.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) drop.classList.remove('over');
  });
})();
