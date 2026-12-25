// 浏览器里的 wx 接口
(function () {
  const L = window.__L;
  const cv = document.getElementById('c');
  let first = true; const listeners = { ts: [], tm: [], te: [], rs: [], show: [], hide: [] };
  let rot = false, gw = innerWidth, gh = innerHeight;
  function applyLayout() {
    const w = innerWidth, h = innerHeight;
    rot = h > w;
    if (rot) {
      gw = h; gh = w;
      cv.style.position = 'fixed'; cv.style.left = '0'; cv.style.top = '0';
      cv.style.width = gw + 'px'; cv.style.height = gh + 'px';
      cv.style.transformOrigin = '0 0';
      cv.style.transform = 'translate(' + w + 'px, 0) rotate(90deg)';
    } else {
      gw = w; gh = h;
      cv.style.position = 'fixed'; cv.style.left = '0'; cv.style.top = '0';
      cv.style.width = gw + 'px'; cv.style.height = gh + 'px';
      cv.style.transformOrigin = ''; cv.style.transform = '';
    }
  }
  applyLayout();
  const mapPt = (x, y) => rot ? { clientX: y, clientY: innerWidth - x } : { clientX: x, clientY: y };
  const conv = (e) => { const p = mapPt(e.clientX, e.clientY); return { changedTouches: [{ identifier: e.pointerId, clientX: p.clientX, clientY: p.clientY }] }; };
  const AC = window.AudioContext || window.webkitAudioContext;
  let actx = null;
  const abufCache = Object.create(null);
  function ensureAC() {
    if (!AC) return null;
    if (!actx) actx = new AC();
    if (actx.state === 'suspended') actx.resume().catch(() => { });
    return actx;
  }
  function loadBuf(url) {
    if (!abufCache[url]) {
      abufCache[url] = L.bytes(url)
        .then(ab => { const c = ensureAC(); return c ? new Promise((ok, no) => c.decodeAudioData(ab, ok, no)) : null; })
        .catch(() => { delete abufCache[url]; return null; });
    }
    return abufCache[url];
  }
  cv.addEventListener('pointerdown', e => { ensureAC(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } listeners.ts.forEach(f => f(conv(e))); });
  cv.addEventListener('pointermove', e => listeners.tm.forEach(f => f(conv(e))));
  cv.addEventListener('pointerup', e => { ensureAC(); listeners.te.forEach(f => f(conv(e))); });
  cv.addEventListener('pointercancel', e => listeners.te.forEach(f => f(conv(e))));
  const onResize = () => { applyLayout(); listeners.rs.forEach(f => f({ windowWidth: gw, windowHeight: gh })); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 150));
  window.__shareCalls = [];
  window.wx = {
    getWindowInfo: () => ({ windowWidth: gw, windowHeight: gh, pixelRatio: window.devicePixelRatio || 1, safeArea: { left: 0, top: 0, right: gw, bottom: gh } }),
    getSystemInfoSync: () => window.wx.getWindowInfo(),
    createCanvas: () => { if (first) { first = false; return cv; } return document.createElement('canvas'); },
    createImage: () => L.image(),
    getFileSystemManager: () => ({
      readFileSync: (p) => L.text(p),
      accessSync: (p) => { if (!L.has(p)) throw new Error('nofile'); },
    }),
    getStorageSync: (k) => { const v = L.get(k); return v ? JSON.parse(v) : ''; },
    setStorageSync: (k, v) => L.set(k, JSON.stringify(v)),
    onTouchStart: f => listeners.ts.push(f), onTouchMove: f => listeners.tm.push(f), onTouchEnd: f => listeners.te.push(f), onTouchCancel: f => listeners.te.push(f),
    onWindowResize: f => listeners.rs.push(f), onShow: f => listeners.show.push(f), onHide: f => listeners.hide.push(f),
    loadSubpackage: (o) => { setTimeout(() => o.success && o.success(), 50); return { onProgressUpdate: f => f({ progress: 100 }) }; },
    createInnerAudioContext: () => {
      let _src = '', _loop = false, _vol = 1, _srcNode = null, _gainNode = null, _playing = false;
      const errCbs = [], endCbs = [];
      function stopNode() {
        _playing = false;
        if (_srcNode) { try { _srcNode.onended = null; _srcNode.stop(); } catch (_) { } _srcNode = null; }
      }
      return {
        set src(v) { _src = v; if (v) loadBuf(v); },
        get src() { return _src; },
        set loop(v) { _loop = !!v; if (_srcNode) _srcNode.loop = _loop; },
        set volume(v) { _vol = Math.max(0, Math.min(1, Number(v) || 0)); if (_gainNode) _gainNode.gain.value = _vol; },
        play() {
          const c = ensureAC();
          if (!c || !_src) return;
          stopNode();
          _playing = true;
          const mySrc = _src;
          loadBuf(mySrc).then(buf => {
            if (!_playing || mySrc !== _src) return;
            if (!buf) { errCbs.forEach(f => f()); return; }
            if (c.state === 'suspended') c.resume().catch(() => { });
            const src = c.createBufferSource();
            const gain = c.createGain();
            src.buffer = buf; src.loop = _loop; gain.gain.value = _vol;
            src.connect(gain); gain.connect(c.destination);
            src.onended = () => { if (_srcNode === src) { _srcNode = null; _playing = false; endCbs.forEach(f => f()); } };
            _srcNode = src; _gainNode = gain;
            try { src.start(0); } catch (_) { }
          });
        },
        pause: () => stopNode(),
        stop: () => stopNode(),
        seek: () => { },
        onError: f => errCbs.push(f),
        onEnded: f => endCbs.push(f),
        destroy: () => stopNode(),
      };
    },
    vibrateShort: () => { },
    shareAppMessage: (o) => window.__shareCalls.push(o),
    showShareMenu: () => { }, onShareAppMessage: () => { },
    getLaunchOptionsSync: () => ({ query: {} }),
  };
})();
