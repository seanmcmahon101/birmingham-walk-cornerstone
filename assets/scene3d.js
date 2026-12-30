// 3D view of one section. Based on tools/scene3d.html in Cornerstone.
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {Line2} from 'three/addons/lines/Line2.js';
import {LineGeometry} from 'three/addons/lines/LineGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';

const $ = q => document.querySelector(q), SKY = 0xcfd8dc, PACE = 7; // keyframes per second
const number = Number(document.body.dataset.section), all = window.ROUTES, section = all.find(s => s.section === number), rows = section.rows;
const page = n => `../walk${String(n).padStart(2, '0')}/3d.html`;
const frames = frameLoader($('#cam')), frameUrl = i => `frames/video/${rows[i][6]}.jpg`;

const renderer = new T.WebGLRenderer({antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);
const scene = new T.Scene(); scene.background = new T.Color(SKY); scene.fog = new T.Fog(SKY, 250, 900);
const camera = new T.PerspectiveCamera(55, 1, .5, 6000), orbit = new OrbitControls(camera, renderer.domElement);
orbit.maxPolarAngle = 1.5; orbit.enableDamping = true;
const wide = new LineMaterial({linewidth: 6, vertexColors: true});
function size() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); wide.resolution.set(innerWidth, innerHeight); }
addEventListener('resize', () => { size(); if (view === 'whole') frameWhole(); });

function phone() {
  const g = new T.Group(), flat = (c, o) => new T.MeshBasicMaterial({color: c, ...o});
  const body = new T.Mesh(new T.BoxGeometry(.8, .55, .45), flat(0x00866f)), top = new T.Mesh(new T.BoxGeometry(.3, .14, .3), flat(0x12302b)), lens = new T.Mesh(new T.CylinderGeometry(.2, .2, .3, 24).rotateX(Math.PI / 2), flat(0x12302b));
  top.position.y = .34; lens.position.z = -.36;
  const q = [[-.95, -.55], [.95, -.55], [.95, .55], [-.95, .55]].map(([x, y]) => [x, y, -1.9]), o = [0, 0, -.3];
  const shape = f => new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(q.flatMap((a, i) => f(a, q[(i + 1) % 4])), 3));
  g.add(body, top, lens, new T.Mesh(shape((a, b) => [...o, ...a, ...b]), flat(0x5fd0b6, {transparent: true, opacity: .25, side: T.DoubleSide, depthWrite: false})), new T.LineSegments(shape((a, b) => [...o, ...a, ...a, ...b]), new T.LineBasicMaterial({color: 0x12302b})));
  return g;
}

let data, points, path, route, k = 0, part = 0, playing = false, view = 'whole';
const marker = phone();

async function download(url, bytes) {
  const r = await fetch(url);
  if (!r.ok) throw Error(`${url} returned ${r.status}`);
  const out = new Uint8Array(bytes), reader = r.body.getReader(); let got = 0;
  for (;;) {
    const {done, value} = await reader.read(); if (done) break;
    out.set(value, got); got += value.length;
    $('#load progress').value = got / bytes; $('#load span').textContent = `Loading 3D points, ${(got / 1e6).toFixed(0)} of ${(bytes / 1e6).toFixed(0)} MB`;
  }
  if (got !== bytes) throw Error(`${url} ended early`);
  return out.buffer;
}
function build(json, buffer) {
  data = json;
  const N = data.cum.at(-1), world = (x, y) => [x - data.offset[0], -y - data.offset[2]];
  const cloud = new T.BufferGeometry();
  cloud.setAttribute('position', new T.BufferAttribute(new Uint16Array(buffer, 0, N * 3), 3));
  cloud.setAttribute('color', new T.BufferAttribute(new Uint8Array(buffer, N * 6, N * 3), 3, true));
  points = new T.Points(cloud, new T.PointsMaterial({size: data.size, vertexColors: true}));
  points.frustumCulled = false; points.scale.setScalar(data.unit); points.position.y = -1; scene.add(points);
  const loader = new T.TextureLoader(); loader.setCrossOrigin('anonymous');
  for (const [x, y, ...c] of data.tiles) {
    const w = [0, 1, 2, 3].map(i => world(c[2 * i], c[2 * i + 1])), g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0, 3, 1, 1, 3, 2].flatMap(i => [w[i][0], -.05, w[i][1]]), 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 0], 2));
    const m = new T.MeshBasicMaterial({color: 0xe6e6e2, side: T.DoubleSide}); scene.add(new T.Mesh(g, m));
    loader.load(`https://tile.openstreetmap.org/${data.zoom}/${x}/${y}.png`, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); m.map = t; m.color.set(0xffffff); m.needsUpdate = true; });
  }
  const ground = new T.Mesh(new T.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({color: 0xdde3df})); ground.position.y = -1.5; scene.add(ground);
  path = data.track.map(p => world(p[1], p[2]));
  const line = new LineGeometry(), good = new T.Color(0x00866f), low = new T.Color(0xc2541a);
  line.setPositions(path.flatMap(([x, z]) => [x, .6, z]));
  line.setColors(rows.flatMap(r => (r[5] < .5 ? low : good).toArray()));
  route = new Line2(line, wide); route.frustumCulled = false; route.renderOrder = 1; scene.add(route, marker);
}

function show() {
  const [t, , , , heading, confidence] = rows[k], low = confidence < .5;
  $('#t').value = k; $('#t').setAttribute('aria-valuetext', clockText(t)); $('#clock').textContent = clockText(t);
  $('#quality').textContent = low ? 'Low confidence' : 'Estimated position'; $('#quality').classList.toggle('low', low);
  $('#detail').textContent = `${confidence.toFixed(2)} · ${Math.round(heading)}°`;
  $('#map').href = `../index.html#t=${t}`;
  frames.show(frameUrl(k), !playing);
  if (playing) frames.ahead(Array.from({length: 14}, (_, i) => frameUrl(Math.min(rows.length - 1, k + 1 + i))));
  points.geometry.setDrawRange(0, view === 'whole' ? Infinity : data.cum[k]);
}
// Backs the camera away until every position is clear of the panels
function frameWhole() {
  const box = new T.Box3(); path.forEach(([x, z]) => box.expandByPoint(new T.Vector3(x, 0, z)));
  const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3()), w = innerWidth, h = innerHeight;
  const top = $('#top').getBoundingClientRect(), bar = $('#bottom').getBoundingClientRect(), beside = w > 760;
  const left = beside ? top.right + 24 : 24, right = w - 24, high = beside ? 24 : top.bottom + 24, low = bar.top - 24;
  camera.setViewOffset(w, h, (w - left - right) / 2, (h - high - low) / 2, w, h);
  const wide = right - left > low - high, side = s.x >= s.z === wide ? [0, 1] : [1, 0]; // so the route runs along the longer way
  orbit.target.copy(c);
  for (let reach = 60; reach < 4000; reach *= 1.04) {
    camera.position.set(c.x + side[0] * reach * .62, reach * .72, c.z + side[1] * reach * .62);
    camera.lookAt(c); camera.updateMatrixWorld();
    if (path.every(([x, z]) => { const p = new T.Vector3(x, 0, z).project(camera), px = (p.x + 1) / 2 * w, py = (1 - p.y) / 2 * h; return p.z < 1 && px > left && px < right && py > high && py < low; })) break;
  }
}
function setView(next) {
  view = next;
  for (const b of document.querySelectorAll('.view button')) b.setAttribute('aria-pressed', b.dataset.view === view);
  scene.fog.near = view === 'whole' ? 1500 : 250; scene.fog.far = view === 'whole' ? 5000 : 900;
  wide.depthTest = view !== 'whole'; wide.linewidth = view === 'whole' ? 4 : 6; // from afar the points would hide the route
  if (view === 'whole') frameWhole(); else if (view === 'follow') camera.clearViewOffset();
  show();
}
const eye = new T.Vector3(), look = new T.Vector3();
function place(ease) {
  const p = path[k], next = Math.min(k + 1, path.length - 1), q = path[next], x = p[0] + (q[0] - p[0]) * part, z = p[1] + (q[1] - p[1]) * part;
  const a = data.track[k][3], b = data.track[next][3], h = (a + (((b - a + 540) % 360 + 360) % 360 - 180) * part) * Math.PI / 180;
  marker.position.set(x, 1.5, z); marker.rotation.y = -h; marker.scale.setScalar(view === 'whole' ? 6 : 1);
  route.geometry.instanceCount = view === 'whole' ? path.length - 1 : k;
  if (view !== 'follow') return;
  eye.set(x - Math.sin(h) * 13, 7.5, z + Math.cos(h) * 13); look.set(x + Math.sin(h) * 8, 1, z - Math.cos(h) * 8);
  camera.position.lerp(eye, ease); orbit.target.lerp(look, ease);
}
function setPlaying(on) { playing = on; $('#play').textContent = on ? 'Pause' : 'Play'; if (!on && data) history.replaceState(null, '', '#t=' + rows[k][0]); }
let last = performance.now();
function draw(time) {
  requestAnimationFrame(draw);
  const passed = Math.min(.1, (time - last) / 1000); last = time;
  if (playing) {
    part += passed * PACE; const steps = Math.floor(part); part -= steps;
    if (steps) { k = Math.min(k + steps, rows.length - 1); show(); if (k === rows.length - 1) { part = 0; setPlaying(false); } }
  }
  place(1 - Math.exp(-passed * 3.5)); orbit.update(); renderer.render(scene, camera);
}

$('#play').onclick = () => {
  if (!playing && k === rows.length - 1) { k = 0; part = 0; }
  if (!playing && view === 'whole') { setView('follow'); place(1); }
  setPlaying(!playing);
  show();
};
$('#t').oninput = e => { k = Number(e.target.value); part = 0; show(); };
$('#pts').onchange = e => { points.visible = e.target.checked; };
document.querySelectorAll('.view button').forEach(b => { b.onclick = () => { setView(b.dataset.view); if (view === 'follow') place(1); }; });
renderer.domElement.addEventListener('pointerdown', () => { if (view === 'follow') setView('free'); });
addEventListener('keydown', e => { if (e.key === ' ' && !e.target.closest('button,a,input') && data) { e.preventDefault(); $('#play').click(); } });

for (const [id, n] of [['#before', number - 1], ['#after', number + 1]]) { const there = all.some(s => s.section === n); $(id).hidden = !there; if (there) $(id).href = page(n); }
$('#src').textContent = `${section.metres} m from ordinary video. Heights are relative to the road.`;
$('#t').max = rows.length - 1;
const wanted = hashTime();
if (wanted !== null) while (k < rows.length - 1 && rows[k + 1][0] <= wanted) k++;
frames.show(frameUrl(k)); $('#clock').textContent = clockText(rows[k][0]);
size();
const [json, buffer] = await Promise.all([fetch('scene/video.json').then(r => r.json()), download('scene/video.bin', section.points * 9)]);
build(json, buffer);
$('#load').hidden = true;
for (const c of document.querySelectorAll('#bottom :disabled')) c.disabled = false;
setView(k ? 'follow' : 'whole'); place(1);
requestAnimationFrame(draw);
window.view3d = {onScreen: () => path.map(([x, z]) => { const p = new T.Vector3(x, 0, z).project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; })}; // for checks
