// Shows video frames in an <img> without flicker: a frame is swapped in only once it has decoded.
function frameLoader(img, limit = 80) {
  const cache = new Map();
  let want = '';
  const box = img.parentElement;
  img.style.visibility = 'hidden'; // until the frame that matches the clock is ready
  function paint(entry) {
    box.classList.remove('waiting');
    box.classList.toggle('missing', entry.failed);
    if (!entry.failed) { img.src = entry.image.src; img.style.visibility = ''; }
  }
  function get(url) {
    let entry = cache.get(url);
    if (entry) { cache.delete(url); cache.set(url, entry); return entry; }
    entry = {image: new Image(), done: false, failed: false};
    entry.image.src = url;
    entry.image.decode().catch(() => { entry.failed = true; }).then(() => {
      entry.done = true;
      if (want === url) paint(entry);
    });
    cache.set(url, entry);
    if (cache.size > limit) {
      const [old, stale] = cache.entries().next().value;
      cache.delete(old);
      if (!stale.done) stale.image.src = '';
    }
    return entry;
  }
  function keepOnly(urls) { for (const [url, e] of cache) if (!e.done && !urls.includes(url)) { cache.delete(url); e.image.src = ''; } }
  return {
    ready: url => get(url).done,
    ahead(urls) { keepOnly([want, ...urls]); urls.forEach(get); },
    // exact: nothing is playing, so drop other downloads and dim the old picture until this one arrives
    show(url, exact = false) {
      if (cache.get(url)?.failed) cache.delete(url);
      want = url;
      if (exact) keepOnly([url]);
      const entry = get(url);
      box.classList.toggle('waiting', exact && !entry.done);
      if (entry.done) paint(entry);
    }
  };
}
const clockText = s => [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':');
const hashTime = () => { const m = /(?:^#|&)t=(\d+(?:\.\d+)?)/.exec(location.hash); return m ? Number(m[1]) : null; };
