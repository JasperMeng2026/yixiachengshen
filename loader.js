// 网页版加载器：所有文件按清单下载（不会请求不存在的文件），急用的先下，断网自动重试
(function () {
  var FILES = window.__FILES, TEXTS = window.__TEXTS, MAX = 6, STALL = 20000;
  var jobs = {}, queue = [], active = 0, urgent = 0, seq = 0, mem = {};
  function key(p) { return String(p).split('?')[0].replace(/^\.?\//, ''); }
  function get(k) { try { var v = localStorage.getItem(k); return v === null ? mem[k] || null : v; } catch (e) { return mem[k] || null; } }
  function set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { } }
  // 数字越小越先下
  function saved() { try { return JSON.parse(get('yxcs_save_v2') || 'null') || {}; } catch (e) { return {}; } }
  function rank(k) {
    if (/_L2_W_1_/.test(k)) return saved().ep >= 2 ? 1 : 4.5; // 第 1 集打着的时候在后台备好文鳐鱼
    if (/_menu_|bg_river_2|\/sp_(fish|loach)\./.test(k)) return 0;
    if (/_cute_(eat|hurt|idle|blink|start|stop)[._]|_turn\.|sp_(eel|puffer|catfish)|skill_/.test(k) && !/_cute_turn/.test(k)) return /_cute_eat/.test(k) ? 3.5 : 4;
    if (/_tf_charge|_tf_appear/.test(k)) return 5;
    if (/_tf_|_mighty/.test(k)) return 6;
    if (/_cute_win/.test(k)) return 7;
    if (/^assets\/images\/(rig_|enemy_|chest|mat_|item_)/.test(k)) return 3;
    return /\/audio\//.test(k) ? 1 : 2;
  }
  function pump() {
    while (active < MAX && queue.length) {
      var b = 0; for (var i = 1; i < queue.length; i++) if (queue[i].rank < queue[b].rank || queue[i].rank === queue[b].rank && queue[i].seq < queue[b].seq) b = i;
      if (queue[b].rank > 3 && urgent) return; // 急用的没下完，先不占网速
      run(queue.splice(b, 1)[0]);
    }
  }
  function mime(n) { return { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg', wav: 'audio/wav' }[n.split('.').pop()]; }
  function run(j) {
    active++; var u = j.rank <= 3; if (u) urgent++; var f = FILES[j.k], ctl = window.AbortController ? new AbortController() : null, timer;
    var kick = function () { clearTimeout(timer); timer = setTimeout(function () { if (ctl) ctl.abort(); }, STALL); };
    kick(); j.got = 0;
    fetch('a/' + f[0], ctl ? { signal: ctl.signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (x) { return [x]; });
      var rd = r.body.getReader(), out = [];
      return (function next() { return rd.read().then(function (x) { if (x.done) return out; out.push(x.value); j.got += x.value.length; kick(); return next(); }); })();
    }).then(function (parts) {
      var blob = new Blob(parts, { type: mime(f[0]) });
      if (blob.size !== f[1]) throw new Error('size');
      j.got = f[1]; j.done = true; j.ok(blob);
    }).catch(function () {
      j.got = 0;
      if (++j.tries < 5) setTimeout(function () { queue.push(j); pump(); }, 600 * j.tries);
      else { delete jobs[j.k]; j.no(new Error('load ' + j.k)); }
    }).then(function () { clearTimeout(timer); active--; if (u) urgent--; pump(); });
  }
  function load(k) {
    if (jobs[k]) return jobs[k];
    var j = jobs[k] = { k: k, rank: rank(k), seq: seq++, tries: 0, got: 0, done: false };
    j.p = new Promise(function (ok, no) { j.ok = ok; j.no = no; }); j.p.catch(function () { });
    queue.push(j); Promise.resolve().then(pump); return j;
  }
  function url(k) { var j = load(k); return j.u || (j.u = j.p.then(function (b) { return URL.createObjectURL(b); })); }
  var desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  function image() {
    var im = new Image();
    Object.defineProperty(im, 'src', {
      get: function () { return desc.get.call(im); },
      set: function (p) {
        var k = key(p), bad = function () { im.onerror && im.onerror(); };
        if (!FILES[k]) { setTimeout(bad, 0); return; }
        url(k).then(function (u) { desc.set.call(im, u); }, bad);
      }
    });
    return im;
  }
  // 第一屏必需的文件；老玩家直接备好自己那只虾
  function firstNeed() {
    var s = saved(), v = s.seenStory ? s.playerVariant : null, id = s.ep >= 2 ? 'L2_W_1' : 'L1_C_1';
    if (/[?&]first=1/.test(location.search)) v = null;
    var re = v ? new RegExp('bg_river_2|_' + id + '_' + v + '_cute_menu_|/beast_' + id + '_' + v + '_|/sp_fish\\.') : /bg_river_2|_L1_C_1_[mf]_cute_menu_|\/beast_L1_C_1_[mf]_cute\.|\/sp_fish\./;
    return Object.keys(FILES).filter(function (k) { return re.test(k); });
  }
  function boot() {
    var $ = function (id) { return document.getElementById(id); }, ks = firstNeed(), total = 0, stop = false;
    ks.forEach(function (k) { total += FILES[k][1]; });
    $('r').style.display = 'none'; $('m').textContent = '正在载入… 0%';
    var js = ks.map(load);
    js.forEach(function (j) { j.rank = 0; });
    var tick = setInterval(function () {
      var g = 0; js.forEach(function (j) { g += j.got; });
      var p = Math.min(100, Math.floor(g / total * 100)); $('f').style.width = p + '%'; $('m').textContent = '正在载入… ' + p + '%';
    }, 100);
    Promise.all(js.map(function (j) { return j.p; })).then(function () {
      clearInterval(tick); $('s').parentNode.removeChild($('s')); window.__startGame();
    }, function () {
      if (stop) return; stop = true; clearInterval(tick); $('m').textContent = '网络断了，还没载入完'; $('r').style.display = 'block'; $('r').onclick = boot;
    });
  }
  window.__L = {
    image: image, boot: boot, get: get, set: set,
    has: function (p) { var k = key(p); return k in FILES || k in TEXTS; },
    text: function (p) { var k = key(p); if (!(k in TEXTS)) throw new Error('nofile'); return TEXTS[k]; },
    bytes: function (p) { var k = key(p); return FILES[k] ? load(k).p.then(function (b) { return new Response(b).arrayBuffer(); }) : Promise.reject(new Error('nofile')); }
  };
})();
