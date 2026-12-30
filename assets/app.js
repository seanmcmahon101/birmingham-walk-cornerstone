'use strict';
const LOW = .5;    // confidence below this is low, as in sections.csv
const GAP = 25;    // metres between one section's end and the next one's start
const FAST = 4;    // metres per second
const LONG = 30;   // seconds of unbroken low confidence
const SVG = 'http://www.w3.org/2000/svg';
const VIDEO = 'https://youtu.be/IlzFH4yE2Z8';
const NOTES = {
  5: 'Compressed while passing indoors through Grand Central and New Street station.',
  6: 'Has a brief speed spike while nearly stationary in Victoria Square.',
  7: 'Drifted north toward Cambridge Street while panning in Chamberlain Square.',
  11: 'Less certain under the Broad Street canal bridge and towpath.'
};
const el = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const draw = (tag, attrs, text) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
const short = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const compass = d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Samples: every keyframe of every section, in video order
const sections = window.ROUTES, samples = [];
sections.forEach((s, j) => {
  s.offset = samples.length;
  s.rows.forEach(([t, lat, lon, height, heading, confidence, frame], i) => {
    const before = i ? samples.at(-1) : null, at = L.latLng(lat, lon);
    samples.push({t, at, height, heading, confidence, frame, j, speed: before ? at.distanceTo(before.at) / (t - before.t) : 0});
  });
  s.last = s.offset + s.rows.length - 1;
});
sections.forEach((s, j) => { s.gap = j + 1 < sections.length ? samples[s.last].at.distanceTo(samples[sections[j + 1].offset].at) : null; });
const T0 = sections[0].start, T1 = sections.at(-1).end;
function indexAt(t) { let a = 0, b = samples.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (samples[m].t <= t) a = m; else b = m - 1; } return a; }
// Stretches where every sample passes the test, joining those up to `join` samples apart
function runs(test, join = 1) {
  const out = [];
  samples.forEach((q, i) => {
    if (!test(q)) return;
    const r = out.at(-1);
    if (r && i - r.b <= join && samples[r.b].j === q.j) r.b = i; else out.push({a: i, b: i});
  });
  return out;
}

// Map
const map = L.map('map', {zoomControl: false, renderer: L.canvas({tolerance: 8})});
const everywhere = L.latLngBounds(samples.map(q => q.at)).pad(.08);
map.fitBounds(everywhere, {animate: false}); // must come before any canvas layer is added
L.control.zoom({position: 'topright'}).addTo(map);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
const corner = (position, node) => { const c = L.control({position}); c.onAdd = () => { L.DomEvent.disableClickPropagation(node); return node; }; c.addTo(map); };
const whole = make('button', {className: 'control', textContent: 'Full walk'});
corner('topleft', whole);
const legend = make('div', {className: 'control legend'});
for (const [name, line] of [['Estimated route', 'stroke="#00866f" stroke-width="5"'], ['Low confidence', 'stroke="#c2541a" stroke-width="5" stroke-dasharray="1 7" stroke-linecap="round"'], ['Gap', 'stroke="#18332f" stroke-width="2" stroke-dasharray="4 4"']]) {
  const item = make('span'); item.innerHTML = `<svg aria-hidden="true"><path d="M2 3h21" ${line}/></svg>`; item.append(name); legend.append(item);
}
corner('bottomleft', legend);

const lines = sections.map((s, j) => {
  const part = samples.slice(s.offset, s.last + 1), group = [];
  const add = (points, style) => { const l = L.polyline(points, style).addTo(map).on('click', e => pick(e.latlng, j)); l.full = style.opacity ?? 1; group.push(l); };
  add(part.map(q => q.at), {weight: 9, color: '#fff', opacity: .9});
  let begin = 0;
  for (let i = 1; i < part.length; i++) {
    const low = part[begin].confidence < LOW;
    if (i < part.length - 1 && part[i].confidence < LOW === low) continue;
    add(part.slice(begin, i + 1).map(q => q.at), low ? {weight: 5, color: '#c2541a', dashArray: '1 7'} : {weight: 5, color: '#00866f'});
    begin = i;
  }
  if (s.gap >= GAP) L.polyline([part.at(-1).at, samples[s.last + 1].at], {weight: 2, color: '#18332f', dashArray: '4 4', interactive: false}).addTo(map);
  return group;
});
const badges = sections.map((s, j) => {
  // Sections 4 and 5 start at the same place: move the later badge aside
  const crowded = sections.slice(0, j).some(o => samples[o.offset].at.distanceTo(samples[s.offset].at) < 90);
  return L.marker(samples[s.offset].at, {keyboard: false, title: s.title, icon: L.divIcon({className: 'badge', html: String(s.section), iconSize: [21, 21], iconAnchor: [crowded ? -10 : 10.5, 10.5]})}).addTo(map).on('click', () => openSection(j));
});
const here = L.marker(samples[0].at, {interactive: false, keyboard: false, zIndexOffset: 1000, icon: L.divIcon({className: 'here', iconSize: [30, 30], html: '<svg viewBox="-15 -15 30 30" width="30" height="30"><path d="M0-22 9-7H-9z" fill="#12302b" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><circle r="9" stroke="#fff" stroke-width="3"/></svg>'})}).addTo(map);
const ghost = L.marker(samples[0].at, {interactive: false, keyboard: false, icon: L.divIcon({className: 'ghost', iconSize: [16, 16]})});
let moving = false, follow = true;
map.on('movestart', () => { moving = true; }).on('moveend', () => { moving = false; }).on('dragstart', () => { follow = false; });

// State
const frames = frameLoader(el('frame'));
let now = 0, clock = samples[0].t, active = -1, focused = null, playing = false, stride = 1, stalled = 0, tick = 0;
const folder = s => 'walk' + String(s.section).padStart(2, '0') + '/';
function frameOf(i) { const q = samples[i], s = sections[q.j], k = i - s.offset; return folder(s) + 'frames/video/' + samples[s.offset + k - k % stride].frame + '.jpg'; }

function focus(j) {
  focused = j;
  lines.forEach((g, i) => g.forEach(l => l.setStyle({opacity: j === null || i === j ? l.full : .3})));
}
function show(i) {
  now = Math.min(samples.length - 1, Math.max(0, i));
  const q = samples[now], s = sections[q.j], low = q.confidence < LOW, t = Math.floor(q.t);
  if (q.j !== active) {
    active = q.j;
    document.querySelectorAll('#sections .row').forEach((b, j) => b.setAttribute('aria-current', j === active));
    document.querySelectorAll('.note').forEach(n => { n.hidden = Number(n.dataset.j) !== active; });
    badges.forEach((b, j) => b.getElement().classList.toggle('on', j === active));
    if (focused !== null && focused !== active) focus(active);
  }
  frames.show(frameOf(now), !playing);
  el('scrub').value = now;
  el('scrub').setAttribute('aria-valuetext', `${clockText(q.t)}, section ${s.section}`);
  el('clock').textContent = clockText(q.t);
  el('where').textContent = `${s.section}. ${s.title}`;
  el('quality').textContent = low ? 'Low confidence' : 'Estimated position';
  el('quality').classList.toggle('low', low);
  el('detail').textContent = `${q.confidence.toFixed(2)} · ${q.at.lat.toFixed(5)}, ${q.at.lng.toFixed(5)} · ${compass(q.heading)} ${Math.round(q.heading)}° · ${Math.round(q.height)} m elevation`;
  el('map2').href = folder(s) + 'index.html#t=' + q.t;
  el('map3').href = folder(s) + '3d.html#t=' + q.t;
  el('tube').href = VIDEO + '?t=' + t;
  here.setLatLng(q.at);
  const mark = here.getElement().firstChild;
  mark.style.transform = `rotate(${q.heading}deg)`;
  mark.lastChild.setAttribute('fill', low ? '#c2541a' : '#00866f');
  if (follow && !moving && !map.getBounds().pad(-.08).contains(q.at)) map.panTo(q.at, {animate: !calm.matches, duration: .4});
  playhead(q);
}
function seek(i) { pause(); follow = true; show(i); clock = samples[now].t; remember(); }
let saving;
function save() { clearTimeout(saving); history.replaceState(null, '', '#t=' + samples[now].t); }
function remember() { clearTimeout(saving); saving = setTimeout(save, 300); } // Safari limits how often the address may change
function pick(point, j) {
  const s = sections[j]; let best = Infinity, found = s.offset;
  for (let i = s.offset; i <= s.last; i++) { const d = point.distanceTo(samples[i].at); if (d < best) { best = d; found = i; } }
  seek(found);
}
function openSection(j) {
  const s = sections[j];
  focus(j);
  map.fitBounds(L.latLngBounds(samples.slice(s.offset, s.last + 1).map(q => q.at)).pad(.17), {animate: false});
  seek(s.offset);
}
function openCheck(c) {
  focus(null);
  map.fitBounds(L.latLngBounds(samples.slice(c.a, c.b + 1).map(q => q.at)).pad(.6), {animate: false, maxZoom: 18});
  seek(c.at);
}

// Playback follows a clock. If frames arrive too slowly it waits, then shows fewer of them.
function pause() {
  if (!playing) return;
  playing = false; cancelAnimationFrame(tick); stride = 1;
  el('play').classList.remove('on'); el('play').lastChild.textContent = 'Play';
  show(now); // playback may have been showing every few frames: now show the exact one
  remember();
}
function play() {
  if (now === samples.length - 1) show(0);
  clock = samples[now].t; playing = true; follow = true; stalled = 0;
  const usual = stride = Number(el('speed').value) >= 30 ? 3 : 1;
  el('play').classList.add('on'); el('play').lastChild.textContent = 'Pause';
  const after = i => Array.from({length: stride > usual ? 4 : 20}, (_, n) => frameOf(Math.min(samples.length - 1, i + n * stride)));
  let last = performance.now(), steady = 0; // seconds since the last wait
  tick = requestAnimationFrame(function step(time) {
    if (!playing) return;
    const passed = Math.min(.25, Math.max(0, (time - last) / 1000)); last = time;
    const next = clock + passed * Number(el('speed').value);
    let i = now; while (i < samples.length - 1 && samples[i + 1].t <= next) i++;
    if (frames.ready(frameOf(i))) {
      clock = next; stalled = 0; steady += passed;
      if (i !== now) {
        show(i);
        const coming = after(now + stride);
        frames.ahead(coming);
        if (stride > usual && steady > 2 && coming.every(frames.ready)) { stride = Math.max(usual, stride >> 1); steady = 0; }
      }
    } else if (steady = 0, (stalled += passed) > .3) { stride = Math.min(8, stride * 2); stalled = 0; frames.ahead(after(i)); }
    if (now === samples.length - 1) pause(); else tick = requestAnimationFrame(step);
  });
}

// Places to check, found from the track itself
const peak = r => { let m = r.a; for (let i = r.a; i <= r.b; i++) if (samples[i].speed > samples[m].speed) m = i; return m; };
const checks = [
  {title: 'Gaps between sections', note: `One section's last position is ${GAP} m or more from the next section's first.`,
    items: sections.flatMap((s, j) => s.gap >= GAP ? [{a: s.last, b: s.last + 1, at: s.last, size: s.gap, text: `Section ${s.section} to ${s.section + 1}`, value: Math.round(s.gap) + ' m'}] : [])},
  {title: 'Too fast for walking', note: `Peaks of ${FAST} m/s or more between keyframes 0.8 s apart.`,
    items: runs(q => q.speed >= FAST, 12).map(r => { const at = peak(r); return {a: Math.max(0, r.a - 12), b: Math.min(samples.length - 1, r.b + 12), at, size: samples[at].speed, text: `Section ${sections[samples[at].j].section}`, value: samples[at].speed.toFixed(1) + ' m/s'}; })},
  {title: 'Long low confidence', note: `Confidence stays below ${LOW} for ${LONG} s or more.`,
    items: runs(q => q.confidence < LOW).map(r => ({...r, at: r.a, size: samples[r.b].t - samples[r.a].t, text: `Section ${sections[samples[r.a].j].section}`})).filter(r => r.size >= LONG).map(r => ({...r, value: Math.round(r.size) + ' s'}))}
];
checks.forEach(c => c.items.sort((a, b) => b.size - a.size));

// Lists
el('meta').textContent = `Estimated from video alone, no GPS. ${sections.length} sections, ${(sections.reduce((v, s) => v + s.metres, 0) / 1000).toFixed(2)} km, ${(sections.reduce((v, s) => v + s.points, 0) / 1e6).toFixed(1)}M 3D points.`;
sections.forEach((s, j) => {
  const facts = make('small', {}, `${short(s.end - s.start)} · ${s.metres} m · `, make('span', {className: Math.round(s.low_percent) >= 15 ? 'bad' : '', textContent: `${Math.round(s.low_percent)}% low confidence`}));
  const row = make('button', {className: 'row', onclick: () => openSection(j)}, make('img', {src: folder(s) + 'frames/video/' + s.rows[Math.floor(s.rows.length / 2)][6] + '.jpg', alt: '', loading: 'lazy', width: 76, height: 43}), make('span', {}, make('b', {textContent: `${s.section}. ${s.title}`}), facts));
  const item = make('li', {}, row);
  if (NOTES[s.section]) { const n = make('p', {className: 'note', hidden: true, textContent: NOTES[s.section]}); n.dataset.j = j; item.append(n); }
  el('sections').firstChild.append(item);
});
el('count').textContent = checks.reduce((n, c) => n + c.items.length, 0);
for (const c of checks) el('checks').append(make('h2', {textContent: c.title}), make('p', {textContent: c.note}), make('ol', {}, ...c.items.map(i => make('li', {}, make('button', {className: 'row', onclick: () => openCheck(i)}, make('time', {textContent: clockText(samples[i.at].t)}), make('span', {textContent: i.text}), make('b', {textContent: i.value}))))));

const tabs = [...document.querySelectorAll('[role=tab]')];
function openTab(tab) { for (const t of tabs) { const on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; el(t.getAttribute('aria-controls')).hidden = !on; } }
tabs.forEach((t, i) => {
  t.onclick = () => openTab(t);
  t.onkeydown = e => { const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; openTab(n); n.focus(); } };
});

// Slider track: full height where confident, thinner and orange where not
{
  const n = samples.length - 1, stops = [[], []];
  let from = 0;
  for (let i = 1; i <= n; i++) {
    const low = samples[from].confidence < LOW;
    if (i < n && samples[i].confidence < LOW === low) continue;
    const a = (from / n * 100).toFixed(2) + '%', b = (i / n * 100).toFixed(2) + '%';
    stops[0].push(`${low ? 'transparent' : '#5fd0b6'} ${a} ${b}`); stops[1].push(`${low ? '#f0935a' : 'transparent'} ${a} ${b}`);
    from = i;
  }
  el('scrub').max = n;
  el('scrub').style.setProperty('--band', `linear-gradient(90deg,${stops[0]}) 0 0/100% 100%,linear-gradient(90deg,${stops[1]}) 0 50%/100% 4px`);
}

// Signals: each pixel column shows its worst sample
const chart = el('signals').querySelector('svg'), tip = el('tip');
const ROW = {top: 16, conf: 46, between: 12, speed: 34, foot: 22, cap: 5};
let plot = {left: 0, width: 1}, needle, hover;
const X = t => plot.left + (t - T0) / (T1 - T0) * plot.width;
function signals() {
  const box = el('signals'), width = Math.floor(box.clientWidth - parseFloat(getComputedStyle(box).paddingRight));
  if (width < 80) return;
  plot = {left: width < 560 ? 12 : 96, width: 0}; plot.width = width - plot.left;
  const narrow = plot.left < 50, confTop = ROW.top + (narrow ? 15 : 0), confBase = confTop + ROW.conf, speedTop = confBase + ROW.between + (narrow ? 6 : 0), speedBase = speedTop + ROW.speed, height = speedBase + ROW.foot;
  chart.setAttribute('viewBox', `0 0 ${width} ${height}`); chart.style.height = height + 'px'; chart.replaceChildren();
  const add = (...a) => { const e = draw(...a); chart.append(e); return e; };
  const cols = Array.from({length: Math.ceil(plot.width / 2)}, () => ({c: 1, v: 0, on: false}));
  for (const q of samples) { const k = cols[Math.min(cols.length - 1, Math.floor((X(q.t) - plot.left) / 2))]; k.on = true; k.c = Math.min(k.c, q.confidence); k.v = Math.max(k.v, q.speed); }
  const paths = {good: '', low: '', walk: '', fast: ''};
  cols.forEach((k, i) => {
    if (!k.on) return;
    const x = plot.left + i * 2, bar = (base, h) => `M${x} ${base}v${-Math.max(1, h).toFixed(1)}h2V${base}z`;
    paths[k.c < LOW ? 'low' : 'good'] += bar(confBase, k.c * ROW.conf);
    paths[k.v >= FAST ? 'fast' : 'walk'] += bar(speedBase, Math.min(1, k.v / ROW.cap) * ROW.speed);
  });
  add('path', {d: paths.good, fill: '#00866f'}); add('path', {d: paths.low, fill: '#c2541a'});
  add('path', {d: paths.walk, fill: '#6f8a83'}); add('path', {d: paths.fast, fill: '#c2541a'});
  add('path', {d: `M${plot.left} ${confTop + ROW.conf * (1 - LOW)}h${plot.width}`, stroke: '#fbfcf9', 'stroke-width': 1, 'stroke-dasharray': '3 3'});
  if (!narrow) {
    add('text', {x: 16, y: confTop + 11, class: 'name'}, 'Confidence'); add('text', {x: 16, y: confTop + 27}, 'low under .5');
    add('text', {x: 16, y: speedTop + 11, class: 'name'}, 'Speed'); add('text', {x: 16, y: speedTop + 27}, 'top 5 m/s');
    add('text', {x: 16, y: height - 5, class: 'name'}, 'Gaps');
  }
  sections.forEach((s, j) => {
    const x = X(s.start);
    if (j) add('path', {d: `M${x} 4V${speedBase + 4}`, stroke: '#fbfcf9', 'stroke-width': 3}), add('path', {d: `M${x} 2V${speedBase + 4}`, stroke: '#9fb3ac', 'stroke-width': 1});
    add('text', {x: x + 4, y: 11}, s.section);
    if (s.gap >= GAP) add('text', {x: X(s.end), y: height - 5, 'text-anchor': 'middle', class: 'strong'}, Math.round(s.gap) + (narrow ? '' : ' m'));
  });
  if (narrow) for (const [y, text] of [[confTop - 4, 'Confidence, low under .5'], [speedTop - 4, 'Speed, top 5 m/s'], [height - 5, 'Gaps, metres']]) add('text', {x: 14, y, class: 'name', stroke: '#fbfcf9', 'stroke-width': 4, 'paint-order': 'stroke'}, text);
  let free = 0;
  for (const i of [...checks[1].items].sort((a, b) => a.at - b.at)) {
    const x = X(samples[i.at].t); if (i.size <= ROW.cap || x < free) continue;
    add('text', {x: x + 6, y: speedTop + 9, class: 'strong', stroke: '#fbfcf9', 'stroke-width': 4, 'paint-order': 'stroke'}, i.size.toFixed(1)); free = x + 40;
  }
  hover = add('path', {stroke: '#18332f', 'stroke-width': 1, opacity: .5, d: `M0 0V${speedBase + 4}`, visibility: 'hidden'});
  needle = add('path', {stroke: '#12302b', 'stroke-width': 2, d: `M0 0V${speedBase + 4}`});
  playhead(samples[now]);
}
function playhead(q) { needle?.setAttribute('transform', `translate(${X(q.t)})`); }
function under(e) { const r = chart.getBoundingClientRect(); return indexAt(T0 + Math.min(1, Math.max(0, (e.clientX - r.left - plot.left) / plot.width)) * (T1 - T0)); }
function point(e) {
  const i = under(e), q = samples[i], s = sections[q.j], line = (a, b) => make('div', {}, make('b', {textContent: a}), ' ', make('span', {textContent: b}));
  tip.replaceChildren(line(clockText(q.t), `section ${s.section}`), line(q.confidence.toFixed(2), 'confidence'), line(q.speed.toFixed(1) + ' m/s', 'speed'));
  tip.hidden = false;
  tip.style.left = Math.min(el('signals').clientWidth - tip.offsetWidth - 6, Math.max(6, X(q.t) - tip.offsetWidth / 2)) + 'px';
  hover.setAttribute('transform', `translate(${X(q.t)})`); hover.setAttribute('visibility', 'visible');
  ghost.setLatLng(q.at).addTo(map);
  return i;
}
function leave() { tip.hidden = true; hover?.setAttribute('visibility', 'hidden'); ghost.remove(); }
let dragging = false;
el('signals').onpointerdown = e => { if (e.button) return; dragging = true; el('signals').setPointerCapture(e.pointerId); seek(point(e)); };
el('signals').onpointermove = e => { const i = point(e); if (dragging) seek(i); };
el('signals').onpointerup = e => { dragging = false; if (e.pointerType !== 'mouse') leave(); };
el('signals').onpointercancel = () => { dragging = false; leave(); };
el('signals').onpointerleave = () => { if (!dragging) leave(); };
new ResizeObserver(() => { signals(); map.invalidateSize({animate: false}); }).observe(document.querySelector('main'));

// Controls
el('play').onclick = () => playing ? pause() : play();
el('speed').onchange = () => { if (playing) { pause(); play(); } };
el('scrub').oninput = e => seek(Number(e.target.value));
whole.onclick = () => { focus(null); follow = true; map.fitBounds(everywhere, {animate: false}); };
let fade;
function say(text) { el('status').textContent = text; clearTimeout(fade); fade = setTimeout(() => { el('status').textContent = ''; }, 2500); }
el('copy').onclick = async () => {
  save();
  try { await navigator.clipboard.writeText(location.href); say(`Link to ${clockText(samples[now].t)} copied`); }
  catch { say('Could not copy. The link is in the address bar.'); }
};
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('button,a,input,select,#map,[role=tablist]')) return;
  const d = {ArrowLeft: -10, ArrowRight: 10}[e.key];
  if (e.key === ' ') { e.preventDefault(); el('play').click(); }
  else if (d) { e.preventDefault(); seek(indexAt(samples[now].t + d)); }
});
addEventListener('hashchange', () => { const t = hashTime(); if (t !== null) seek(indexAt(t)); });

signals();
show(indexAt(hashTime() ?? T0));
clock = samples[now].t;
