"""Rebuilds the section pages from assets/routes.js.

walkNN/3d.html is written from the template below. walkNN/index.html is Cornerstone's own
2D viewer (run_video.py) with small edits, each of which must match exactly once.
Run it after copying in new Cornerstone output: python tools/build_pages.py
"""
import html
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
MARK = '<link rel="icon" href="../assets/icon.svg" type="image/svg+xml">'

THREE_D = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} | Cornerstone 3D</title>
{mark}
<link rel="stylesheet" href="../assets/scene3d.css">
<script type="importmap">{{"imports":{{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}}}</script>
</head><body data-section="{n}">
<section id="top"><h1>{n}. {title}</h1>
<figure><img id="cam" src="frames/video/0.jpg" alt="Video frame at the current position" width="620" height="349"><span class="fallback">This frame did not load</span><time id="clock"></time></figure>
<p id="readout"><span id="quality"></span><span id="detail"></span></p><p id="src"></p></section>
<div id="load" role="status"><span>Loading 3D points</span><progress max="1" value="0" aria-label="Download"></progress></div>
<div id="bottom"><button id="play" disabled>Play</button><input id="t" type="range" min="0" value="0" aria-label="Position in the section" disabled>
<div class="view" role="group" aria-label="Camera"><button data-view="whole" aria-pressed="false" disabled>Whole section</button><button data-view="follow" aria-pressed="false" disabled>Follow</button></div>
<label><input type="checkbox" id="pts" checked disabled>3D points</label>
<nav class="links" aria-label="Sections"><a id="before" rel="prev">Previous</a><a id="after" rel="next">Next</a><a id="map" href="../index.html">All sections</a></nav></div>
<div id="credit">Map &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors</div>
<script>
function failed(){{const l=document.querySelector('#load');l.hidden=false;l.textContent='The 3D view could not load. Check the connection and that WebGL is on, then reload the page.'}}
addEventListener('error',failed);addEventListener('unhandledrejection',failed);
</script>
<script src="../assets/routes.js"></script><script src="../assets/frames.js"></script>
<script type="module" src="../assets/scene3d.js" onerror="failed()"></script>
</body></html>
"""

TWO_D = [
    ('<link rel="stylesheet" href="../assets/leaflet.css">', MARK + '<link rel="stylesheet" href="../assets/leaflet.css">'),
    ('background:#fcfcfb;border-radius:8px;left:12px}', 'background:#12302b;color:#f2f7f4;border-radius:9px;box-shadow:0 2px 12px #0b211d40;left:12px}h1{font-size:16px;line-height:1.3;margin:0 0 9px;text-wrap:balance}'),
    ('gap:14px;align-items:center}', 'gap:10px 12px;align-items:center;flex-wrap:wrap}#bottom a{display:inline-grid;place-content:center;min-height:38px;padding:0 12px;border:1px solid #47685f;border-radius:7px;text-decoration:none;white-space:nowrap}#bottom a:hover{background:#1e433c}'),
    ('background:#e9e8e3}', 'background:#0b211d;display:block;aspect-ratio:620/349}'),
    ('padding:7px 14px;border:0;border-radius:6px;background:#1b1b19;color:#fff;min-width:74px;', 'min-height:38px;padding:0 14px;border:0;border-radius:7px;background:#5fd0b6;color:#0b211d;font-weight:600;min-width:78px;'),
    ('input{flex:1;min-width:0;accent-color:#1b1b19}', 'input{flex:1 1 140px;min-width:0;height:28px;accent-color:#5fd0b6}'),
    ('outline:2px solid #257de0', 'outline:3px solid #5fd0b6'),
    ('<div id="top">', '<div id="top"><h1>{heading}</h1>'),
    ('<a href="3d.html">3D view</a>', '{beside}<a href="3d.html">3D view</a>'),
    ("all=L.polyline(D.p,{color:'#257de0'", "all=L.polyline(D.p,{color:'#00866f'"),
    ("done=L.polyline([],{color:'#257de0'", "done=L.polyline([],{color:'#00866f'"),
    ("fillColor:'#1757ac'", "fillColor:'#12302b'"),
    ('.leaflet-control-zoom{display:none}', '.leaflet-tile-pane{filter:saturate(.45) contrast(.92) brightness(1.05)}@media(max-width:760px){.leaflet-control-zoom{display:none}}'),
    ('<script src="gpx.js"></script>', '<script src="gpx.js"></script><script src="../assets/frames.js"></script>'),
    ("m=L.map('map');", "m=L.map('map',{zoomControl:false});L.control.zoom({position:'topright'}).addTo(m);const frames=frameLoader($('#cam'));"),
    ('m.fitBounds(all.getBounds().pad(.15));',
     "m.fitBounds(all.getBounds().pad(.15));for(let i=0,b=0;i<D.c.length;i++)if(D.c[i]<.5&&(i==D.c.length-1||D.c[i+1]>=.5)){b=i;while(b&&D.c[b-1]<.5)b--;"
     "L.polyline(D.p.slice(b,i+2),{color:'#c2541a',weight:6,dashArray:'1 9'}).addTo(m)}car.bringToFront();"),
    ("$('#cam').src=`frames/video/${D.f[k]}.jpg`;",
     "frames.show(`frames/video/${D.f[k]}.jpg`);frames.ahead([1,2,3,4,5,6,7,8].map(n=>`frames/video/${D.f[Math.min(k+n,D.f.length-1)]}.jpg`));"
     "document.querySelectorAll('#bottom a:not([rel])').forEach(a=>a.hash='t='+at(k));"),
    ('${(D.start+D.f[k]/D.fps).toFixed(0)} s, height', '${clockText(at(k))}, height'),
    ("${D.c[k]<.5?'unsure of the position':'estimated position'}", "${D.c[k]<.5?'low confidence':'estimated position'}"),
    ('let k=0,timer;', "let k=0,timer;const at=i=>D.start+D.f[i]/D.fps;{const t=hashTime();if(t!==null)while(k<D.p.length-1&&at(k+1)<=t)k++}"),
]


def main():
    text = (root / 'assets/routes.js').read_text(encoding='utf8')
    sections = json.loads(text.removeprefix('window.ROUTES=').rstrip().removesuffix(';'))
    numbers = [s['section'] for s in sections]
    for s in sections:
        folder = root / f"walk{s['section']:02d}"
        (folder / '3d.html').write_text(THREE_D.format(title=html.escape(s['title']), n=s['section'], mark=MARK), encoding='utf8', newline='\n')
        page = folder / 'index.html'
        code = page.read_text(encoding='utf8')
        if MARK in code:
            continue
        beside = ''.join(f'<a rel="{rel}" href="../walk{n:02d}/index.html">{name}</a>' for rel, n, name in
                         (('prev', s['section'] - 1, 'Previous'), ('next', s['section'] + 1, 'Next')) if n in numbers)
        for old, new in TWO_D:
            new = new.replace('{heading}', f"{s['section']}. {html.escape(s['title'])}").replace('{beside}', beside)
            assert code.count(old) == 1, f'{page}: expected once, found {code.count(old)}: {old}'
            code = code.replace(old, new)
        page.write_text(code, encoding='utf8', newline='\n')


if __name__ == '__main__':
    main()
