// Open Edition — the app for the four days in Miami.
// Five tabs: Today (what's on now, the house, what to wear), Plan (each day's schedule),
// Photos (one shared album, visible to everyone straight away) and People (who's coming).
// URL switches: ?at=fri-14:30 pretends it's that day and time in Miami; ?sample shows the app with no server data.
(function () {
  'use strict';

  var TRIP = { start: '2026-12-04', end: '2026-12-07' };
  var DAYKEYS = { fri: '2026-12-04', sat: '2026-12-05', sun: '2026-12-06', mon: '2026-12-07' };
  var Q = new URLSearchParams(location.search);
  var SAMPLE = Q.has('sample');
  var PLAYLIST = 'https://open.spotify.com/playlist/6nVE5YsGJgZkczU6wE9S9C';
  var A = '/assets/';

  // What to wear, from the Wardrobe section of the site.
  var WEAR = {
    Friday: [
      { when: 'Flying in', level: 'Easy', tip: 'Soft layers and relaxed denim. Flats or sneakers, mixer shoes in your carry-on.' },
      { when: 'The mixer, then Mangrove', level: 'Dressed up', tip: 'One outfit for both: satin, print and texture. Low heels or dressy flat sandals.' }
    ],
    Saturday: [
      { when: 'Untitled, Art Basel, then Soulection', level: 'One look, morning to late', tip: 'No stop at the house, so dress once: a gallery look with colour and shine you can dance in. Clean sneakers or flat sandals.' }
    ],
    Sunday: [
      { when: 'Church, matcha and the flea market', level: 'Easy', tip: 'Covered and comfortable. Flats or kitten heels.' },
      { when: 'Casa Neos', level: 'The dressiest', tip: 'Beach-club glam: flowing prints, a halter maxi or a ruffle mini. Mules or flat sandals, no stilettos in the sand.' }
    ],
    Monday: [
      { when: 'Last day and the flight home', level: 'Easy', tip: 'Linen over a swimsuit, a big tote. We carry our bags all day.' }
    ]
  };

  // ---------- helpers ----------
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('oe2-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('oe2-' + k, JSON.stringify(v)); } catch (e) {} }
  };
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('on'); }, 2600); }
  function api(path, opts) {
    return fetch(path, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } }, opts || {}))
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), { status: r.status }); return j; }); });
  }

  // ---------- time, always Miami ----------
  function miamiNow() {
    var at = Q.get('at'), m = at && at.match(/^(fri|sat|sun|mon)-(\d{1,2}):(\d{2})$/);
    if (m) return { date: DAYKEYS[m[1]], min: +m[2] * 60 + +m[3] };
    var o = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    return { date: o.year + '-' + o.month + '-' + o.day, min: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10) };
  }
  function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5); }
  function toMin(t) { var m = String(t).match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; }
  function clock(t) { var m = toMin(t); if (m == null) return t; var h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (mm ? ':' + String(mm).padStart(2, '0') : '') + ap; }
  function phase() {
    var n = miamiNow(), i = daysBetween(TRIP.start, n.date);
    return { n: n, before: i < 0, after: i > 3, i: Math.max(0, Math.min(3, i)), daysTo: -i };
  }

  // ---------- data ----------
  // Safe to film: /?safe or /app/?safe hides names, flights and the address on this device until ?safe=0.
  var SAFE = (function () { try { if (Q.has('safe')) localStorage.setItem('oe-safe', Q.get('safe') === '0' ? '' : '1'); return !!localStorage.getItem('oe-safe'); } catch (e) { return false; } })();
  if (SAFE) document.documentElement.classList.add('safe');
  var S = { days: [], memories: [], guests: [], house: null, name: store.get('name', ''), mine: store.get('mine', {}) };
  function load() {
    var jobs = [fetch('/app/itinerary.json').then(function (r) { return r.json(); }).then(function (j) { S.days = j.days || []; }).catch(function () {})];
    if (!SAMPLE) {
      jobs.push(api('/api/guests').then(function (j) { S.guests = j.guests || []; }).catch(function () {}));
      jobs.push(api('/api/house').then(function (j) { S.house = j.address ? j : null; }).catch(function () {}));
      jobs.push(loadPhotos());
    } else if (!Q.has('shot')) jobs.push(tripP.then(function (t) { S.memories = t; }));
    return Promise.all(jobs);
  }
  // Preview: the album starts empty; the real photos are the group's. A bar says how to get the real app.
  if (SAMPLE && Q.has('shot') && window.__demoMemories) S.memories = window.__demoMemories;   // recordings only
  function pvbar() {
    var b = document.createElement('a'); b.href = '/login?next=' + encodeURIComponent('/app/'); b.className = 'pvbar';
    b.innerHTML = '<span>Preview</span><span>Sign in with the group password to add photos →</span>'; document.body.prepend(b);
  }
  if (SAMPLE && !Q.has('shot')) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pvbar); else pvbar(); }
  // Our own trip photos ship with the app, so every day has real pictures; the group's uploads sit on top.
  var tripP = fetch('/assets/trip/trip.json').then(function (r) { return r.json(); }).then(function (j) { return j.memories || []; }).catch(function () { return []; });
  function loadPhotos() { return Promise.all([api('/api/memories').then(function (j) { return j.memories || []; }).catch(function () { return []; }), tripP]).then(function (a) { S.memories = a[0].concat(a[1]); }); }

  // ---------- navigation ----------
  var tab = 'today';
  function go(t) {
    tab = t;
    $$('.tabs [data-tab]').forEach(function (b) { var on = b.getAttribute('data-tab') === t; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
    ({ today: renderToday, plan: renderPlan, photos: renderPhotos, split: renderSplit, play: renderPlay, people: renderPeople })[t]();
    if (t === 'split') loadTab().then(function () { if (tab === 'split') renderSplit(); });
    if (t === 'play') loadGame().then(function () { if (tab === 'play') renderPlay(); });
    window.scrollTo(0, 0);
  }
  $$('.tabs [data-tab]').forEach(function (b) { b.onclick = function () { go(b.getAttribute('data-tab')); }; });
  function setDay(d) { document.documentElement.style.setProperty('--day', d ? d.color : '#D8E2DC'); }
  function who() { var b = $('#who'); b.textContent = S.name ? S.name.charAt(0).toUpperCase() : '+'; b.setAttribute('aria-label', S.name ? 'Your name: ' + S.name : 'Add your name'); }
  function tickClock() {
    var p = phase(), d = S.days[p.i], el = $('#clock span'); if (!el) return;
    var h = Math.floor(p.n.min / 60), m = p.n.min % 60, ap = h >= 12 ? 'pm' : 'am';
    el.textContent = (p.before ? 'Miami ' : (d ? d.day.slice(0, 3) + ' ' : '')) + ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + ap;
  }
  $('#who').onclick = function () { askName(); };

  function linksHTML(r) {
    return r.links && r.links.length ? '<div class="links">' + r.links.map(function (l) { return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + '</a>'; }).join('') + '</div>' : '';
  }

  // ---------- Today ----------
  function renderToday() {
    var p = phase(), d = S.days[p.i], el = $('#main');
    if (!d) { el.innerHTML = '<div class="page"><p class="small">Loading…</p></div>'; return; }
    setDay(d);
    var rows = d.rows, cur = null, next = null;
    if (!p.before && !p.after) rows.forEach(function (r, i) { var m = toMin(r.time); if (m != null && m <= p.n.min) cur = i; });
    next = cur == null ? rows[0] : rows[cur + 1] || null;
    var focus = cur != null ? rows[cur] : next;
    var tag = p.before ? (p.daysTo === 1 ? 'Starts tomorrow' : 'Starts in ' + p.daysTo + ' days') : p.after ? 'That’s a wrap' : cur != null ? 'Now' : 'First up';
    var title = p.before ? 'Friday, Dec 4' : d.day + ', Dec ' + (+d.date.slice(8));
    var start = rows.indexOf(focus);
    var later = rows.slice(start + 1, start + 4);

    var dn = p.before ? 'Friday' : d.day, dd = p.before ? 4 : +d.date.slice(8);
    el.innerHTML = '<div class="hero"><div class="hero-in"><p class="hero-k">' + (p.before ? 'Miami Art Week · starts ' + (p.daysTo === 1 ? 'tomorrow' : 'in ' + p.daysTo + ' days') : 'Day ' + (p.i + 1) + ' of 4 · Miami') + '</p>' +
        '<h1 class="hero-d"><span>' + esc(dn) + '</span><b>Dec ' + dd + '</b></h1></div></div>' +
      '<div class="page today"><div class="col">' +
      (focus ? '<section class="now"><span class="tag"><i></i>' + esc(tag) + (toMin(focus.time) != null ? ' · ' + esc(clock(focus.time)) : '') + '</span><h2 class="h2">' + esc(focus.title) + '</h2>' + (focus.desc ? '<p class="d">' + esc(focus.desc) + '</p>' : '') + linksHTML(focus) + '</section>' : '') +
      (later.length ? '<section><div class="sec-h"><h3 class="h3">Later</h3><button class="small" style="border:0;background:none;padding:0" data-go="plan">Full day →</button></div><div class="tl">' +
        later.map(function (r) { return '<div class="tl-r"><span class="t">' + esc(clock(r.time)) + '</span><p>' + esc(r.title) + '</p></div>'; }).join('') + '</div></section>' : '') +
      '</div><div class="col">' +
      '<section class="quick">' +
        '<button class="qa" style="--qc:#D8E2DC" data-q="house">' + ICON.home + '<div><b>The house</b><span>' + (S.house ? 'Address and directions' : 'Sign in to see it') + '</span></div></button>' +
        '<button class="qa" style="--qc:#E6C6D6" data-q="photo">' + ICON.cam + '<div><b>Add photos</b><span>To the shared album</span></div></button>' +
        '<a class="qa" style="--qc:#DCE2BE" href="' + PLAYLIST + '" target="_blank" rel="noopener">' + ICON.music + '<div><b>Soundtrack</b><span>Open in Spotify</span></div></a>' +
        '<button class="qa" style="--qc:#F8D9C8" data-q="bar">' + ICON.glass + '<div><b>The bar</b><span>I’m in for a round</span></div></button>' +
      '</section>' +
      '<section><div class="sec-h"><h3 class="h3">What to wear</h3><a class="small" href="/#wardrobe" style="text-decoration:none">All looks →</a></div><div class="wearx">' +
        (WEAR[d.day] || []).map(function (w) { return '<div class="wx nopic"><div class="wx-t"><p class="lvl">' + esc(w.level) + '</p><p class="label">' + esc(w.when) + '</p><p class="small">' + esc(w.tip) + '</p></div></div>'; }).join('') +
      '</div></section></div>' +
      '<a class="btn sec full" href="/">Open the site: costs, FAQs and more</a>' +
      '</div>';
    wire(el);
  }

  // ---------- The bar: menu and orders ----------
  var DRINKS = null, ORDERS = [], barTimer = null;
  function drinkById(id) { return (DRINKS || []).filter(function (d) { return d.id === id; })[0] || { name: id, color: '#ddd' }; }
  function ago(t) { var m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; }
  function loadOrders() { if (SAMPLE) return Promise.resolve(); return api('/api/orders').then(function (j) { ORDERS = j.orders || []; }).catch(function () {}); }
  function ordersHTML() {
    var mine = store.get('orders', {}), g = {};
    ORDERS.filter(function (o) { return !o.done; }).forEach(function (o) { (g[o.drink] = g[o.drink] || []).push(o); });
    var ks = Object.keys(g);
    if (!ks.length) return '<div class="bx-q"><p class="bx-no">Next rounds</p><p class="small">Nothing waiting. Tap I’m in on a drink and whoever’s mixing makes a round.</p></div>';
    return '<div class="bx-q"><p class="bx-no">Next rounds</p>' + ks.map(function (k) {
      var d = drinkById(k), ps = g[k], me = ps.filter(function (o) { return mine[o.id]; })[0];
      return '<div class="bx-o" style="--dc:' + d.color + '"><i></i><div><b>' + esc(d.name) + ' × ' + ps.length + '</b><span>' + ps.map(function (o) { return esc(o.name); }).join(', ') + '</span></div>' +
        (me ? '<button data-cancel="' + esc(me.id) + '">I’m out</button>' : '') + '<button class="mk" data-pour="' + esc(k) + '">Poured</button></div>';
    }).join('') + '</div>';
  }
  function barSheet() {
    var draw = function () {
      sheet('<div class="barx"><div class="sec-h" style="margin:0"><p class="eyebrow">The bar · Mixed at the house</p><button class="small" data-close style="border:0;background:none;padding:0;color:inherit">Close</button></div><h2 class="h1">The bar</h2>' +
        '<div id="bx-orders">' + ordersHTML() + '</div><div class="mlist">' + DRINKS.map(function (d) {
          return '<div class="mr" style="--dc:' + d.color + '"><div class="mr-t"><p class="bx-no">' + d.no + (d.zero ? ' · No alcohol' : '') + '</p><p class="bx-n">' + esc(d.name) + '</p><p class="bx-w">' + esc(d.what) + '</p><button class="bx-ord" data-order="' + d.id + '">I’m in</button></div><img src="/assets/drinks/' + d.id + '.png" alt="" loading="lazy"></div>';
        }).join('') + '</div>' +
        '<a class="btn" href="/bar" style="background:#F2F0EC;color:#151514">Open the bar on the iPad</a><a class="btn sec" href="/screen" style="background:transparent;color:#F2F0EC;box-shadow:inset 0 0 0 1px rgba(242,240,236,.3)">Play the big screen</a><p class="small" style="text-align:center">Water between rounds. Nobody drives.</p></div>');
      $('#sheet').classList.add('dark');
      $$('[data-close]', $('#sheet')).forEach(function (b) { b.onclick = closeSheet; });
      wireOrders();
    };
    var refresh = function () { var box = $('#bx-orders'); if (!box || !$('#sheet').classList.contains('on')) { clearInterval(barTimer); return; } loadOrders().then(function () { box.innerHTML = ordersHTML(); wireOrders(); }); };
    var go2 = function () { loadOrders().then(draw); clearInterval(barTimer); barTimer = setInterval(refresh, 15000); };
    if (DRINKS) return go2();
    fetch('/assets/drinks/drinks.json').then(function (r) { return r.json(); }).then(function (j) { DRINKS = j; go2(); }).catch(function () { toast('Couldn’t load the menu'); });
  }
  function wireOrders() {
    var sh = $('#sheet');
    $$('[data-order]', sh).forEach(function (b) { b.onclick = function () { orderDrink(b.getAttribute('data-order')); }; });
    $$('[data-pour]', sh).forEach(function (b) { b.onclick = function () { var k = b.getAttribute('data-pour'), ids = []; ORDERS.forEach(function (o) { if (!o.done && o.drink === k) { o.done = true; ids.push(o.id); } }); $('#bx-orders').innerHTML = ordersHTML(); wireOrders(); if (!SAMPLE) ids.forEach(function (id) { api('/api/orders', { method: 'POST', body: JSON.stringify({ action: 'done', id: id }) }).catch(function () {}); }); toast(drinkById(k).name + ' poured'); }; });
    $$('[data-cancel]', sh).forEach(function (b) { b.onclick = function () {
      var id = b.getAttribute('data-cancel'), mine = store.get('orders', {}), m = mine[id];
      ORDERS = ORDERS.filter(function (o) { return o.id !== id; }); delete mine[id]; store.set('orders', mine); $('#bx-orders').innerHTML = ordersHTML(); wireOrders();
      if (!SAMPLE && m) api('/api/orders', { method: 'POST', body: JSON.stringify({ action: 'cancel', key: m.key, token: m.token }) }).catch(function () {});
      toast('You’re out of that round');
    }; });
  }
  function orderDrink(id) {
    if (!S.name) { var keep = function () { barSheet(); setTimeout(function () { orderDrink(id); }, 400); }; askName(keep); return; }
    var d = drinkById(id);
    var done = function (o) { ORDERS.unshift(o); var box = $('#bx-orders'); if (box) { box.innerHTML = ordersHTML(); wireOrders(); } toast('You’re in for ' + d.name); };
    if (SAMPLE) { var oid = 's' + Date.now(); var mine = store.get('orders', {}); mine[oid] = { token: '', key: '' }; store.set('orders', mine); done({ id: oid, name: S.name, drink: id, at: Date.now(), done: false }); return; }
    api('/api/orders', { method: 'POST', body: JSON.stringify({ action: 'order', name: S.name, drink: id }) }).then(function (j) {
      var mine = store.get('orders', {}); mine[j.id] = { token: j.token, key: j.key }; store.set('orders', mine);
      done({ id: j.id, name: S.name, drink: id, at: Date.now(), done: false });
    }).catch(function (e) { toast(e.message); });
  }

  // ---------- Plan ----------
  var planDay = null;
  function renderPlan() {
    var p = phase(), el = $('#main');
    if (planDay == null) planDay = p.i;
    var d = S.days[planDay];
    if (!d) { el.innerHTML = '<div class="page"><p class="small">Loading…</p></div>'; return; }
    setDay(d);
    var isToday = !p.before && !p.after && planDay === p.i, cur = null;
    if (isToday) d.rows.forEach(function (r, i) { var m = toMin(r.time); if (m != null && m <= p.n.min) cur = i; });
    el.innerHTML = '<div class="page">' +
      '<div class="stack"><p class="eyebrow">Miami time</p><h1 class="h1">The plan</h1></div>' +
      '<div class="seg" role="tablist">' + S.days.map(function (x, i) {
        return '<button role="tab" aria-selected="' + (i === planDay) + '" class="' + (i === planDay ? 'on' : '') + '" data-d="' + i + '">' + x.day.slice(0, 3) + '<b>' + (+x.date.slice(8)) + '</b></button>';
      }).join('') + '</div>' +
      '<section><div class="sec-h"><div class="dayhead"><span class="dot" style="background:' + d.color + '"></span><h2 class="h2">' + esc(d.day) + '</h2></div>' + (isToday ? '<span class="small">Today</span>' : '') + '</div>' +
      '<div class="list">' + d.rows.map(function (r, i) {
        return '<div class="item' + (i === cur ? ' cur' : '') + '"><span class="t">' + esc(clock(r.time)) + '</span><div class="stack" style="gap:4px"><p class="h3" style="font-size:16px">' + esc(r.title) + '</p>' + (r.desc ? '<p class="small">' + esc(r.desc) + '</p>' : '') + linksHTML(r) + '</div></div>';
      }).join('') + '</div></section>' +
      '</div>';
    $$('[data-d]', el).forEach(function (b) { b.onclick = function () { planDay = +b.getAttribute('data-d'); renderPlan(); }; });
  }

  // ---------- Photos ----------
  function renderPhotos() {
    var el = $('#main'); setDay(S.days[phase().i]);
    var list = S.memories.filter(function (m) { return m.media && m.media.length; });
    var byDay = {}; list.forEach(function (m) { var k = m.day || 'Before the trip'; (byDay[k] = byDay[k] || []).push(m); });
    var order = ['Monday', 'Sunday', 'Saturday', 'Friday', 'Before the trip'].filter(function (k) { return byDay[k]; });
    var count = list.reduce(function (a, m) { return a + m.media.length; }, 0);
    el.innerHTML = '<div class="page">' +
      '<div class="stack"><p class="eyebrow">' + count + (count === 1 ? ' photo or video' : ' photos and videos') + ' · everyone can see them</p><h1 class="h1">Photos</h1></div>' +
      '<div class="row2"><button class="btn" data-q="photo">' + ICON.plus + 'Add photos or b-roll</button><a class="btn sec" href="/film' + (SAMPLE ? '?sample' : '') + '">' + ICON.vid + 'Watch the film</a></div>' +
      '<div id="up"></div>' +
      (order.length ? order.map(function (k) {
        var items = []; byDay[k].slice().reverse().forEach(function (m) { m.media.forEach(function (x, j) { items.push({ m: m, j: j, x: x }); }); });
        return '<section><div class="sec-h"><h2 class="h3">' + esc(k) + '</h2><span class="small">' + items.length + '</span></div><div class="grid">' + items.map(function (it) {
          return '<button data-m="' + esc(it.m.id) + '" data-j="' + it.j + '" aria-label="Photo by ' + esc(it.m.name) + '">' + (it.x.type === 'video' ? '<video src="' + esc(it.x.url) + '#t=0.1" muted playsinline preload="metadata"></video>' + ICON.vid : '<img src="' + esc(it.x.url) + '" alt="" loading="lazy">') + '</button>';
        }).join('') + '</div></section>';
      }).join('') : '<div class="empty stack"><p class="h3">No photos yet</p><p class="small">Add yours and they show up here for everyone, straight away.</p></div>') +
      '</div>';
    wire(el);
    $$('[data-m]', el).forEach(function (b) { b.onclick = function () { var m = S.memories.filter(function (x) { return x.id === b.getAttribute('data-m'); })[0]; if (m) view(m, +b.getAttribute('data-j')); }; });
  }

  function view(m, j) {
    var x = m.media[j], v = $('#viewer'), mine = S.mine[m.id];
    v.innerHTML = '<div class="vtop"><button data-x>Close</button>' + (mine ? '<button data-del>Delete</button>' : '') + '</div>' +
      '<div class="media">' + (x.type === 'video' ? '<video src="' + esc(x.url) + '" controls playsinline autoplay></video>' : '<img src="' + esc(x.url) + '" alt="">') + '</div>' +
      '<div class="vbot"><div><p style="color:#fff;font-weight:550;font-size:16px">' + esc(m.name || '') + '</p><p>' + esc(m.day || '') + (m.note ? ' · ' + esc(m.note) : '') + '</p></div><button data-share style="border:0;background:#fff;color:#1C1C1A;border-radius:999px;padding:10px 18px;font-weight:550">Save or share</button></div>';
    v.classList.add('on');
    $('[data-x]', v).onclick = function () { v.classList.remove('on'); v.innerHTML = ''; };
    $('[data-share]', v).onclick = function () { shareMedia(x.url); };
    var del = $('[data-del]', v);
    if (del) del.onclick = function () {
      if (!confirm('Delete this from the album? This can’t be undone.')) return;
      api('/api/memories', { method: 'DELETE', body: JSON.stringify({ id: m.id, token: mine }) }).then(function () {
        delete S.mine[m.id]; store.set('mine', S.mine);
        S.memories = S.memories.filter(function (y) { return y.id !== m.id; });
        v.classList.remove('on'); v.innerHTML = ''; toast('Deleted'); renderPhotos();
      }).catch(function (e) { toast(e.message); });
    };
  }
  function shareMedia(url) {
    if (!navigator.share) { window.open(url, '_blank'); return; }
    fetch(url).then(function (r) { return r.blob(); }).then(function (b) {
      var f = new File([b], 'open-edition.' + (/video/.test(b.type) ? 'mp4' : 'jpg'), { type: b.type || 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] });
      return navigator.share({ url: url });
    }).catch(function () {});
  }

  // Upload: photos are resized on the phone, videos go up as they are.
  function pickPhotos() {
    if (SAMPLE) { location.href = '/login?next=' + encodeURIComponent('/app/'); return; }
    if (!S.name) { askName(pickPhotos); return; }
    $('#pick').click();
  }
  $('#pick').onchange = function (e) {
    var files = Array.prototype.slice.call(e.target.files || []); e.target.value = '';
    if (!files.length) return;
    if (tab !== 'photos') go('photos');
    var box = $('#up'), done = 0, p = phase(), day = !p.before && !p.after ? S.days[p.i].day : '';
    box.innerHTML = '<div class="stack"><p class="small" id="up-t">Uploading 0 of ' + files.length + '…</p><div class="bar"><i id="up-b"></i></div></div>';
    var media = [];
    files.reduce(function (chain, f) {
      return chain.then(function () { return prep(f); }).then(function (blob) {
        var ext = /video/.test(blob.type) ? (/quicktime/.test(blob.type) ? 'mov' : 'mp4') : 'jpg';
        return window.OEUpload('album/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext, blob, { access: 'public', handleUploadUrl: '/api/upload', clientPayload: '{}', contentType: blob.type || 'image/jpeg' });
      }).then(function (b) {
        media.push({ url: b.url, type: f.type || 'image/jpeg' }); done++;
        var t = $('#up-t'), bar = $('#up-b'); if (t) t.textContent = 'Uploading ' + done + ' of ' + files.length + '…'; if (bar) bar.style.width = (done / files.length * 100) + '%';
      }).catch(function () {});
    }, Promise.resolve()).then(function () {
      if (!media.length) throw new Error('Upload failed. Check your signal and try again.');
      return api('/api/memories', { method: 'POST', body: JSON.stringify({ kind: 'memory', name: S.name, day: day, note: '', media: media }) });
    }).then(function (j) {
      if (j.id && j.token) { S.mine[j.id] = j.token; store.set('mine', S.mine); }
      return loadPhotos();
    }).then(function () {
      toast(media.length + (media.length === 1 ? ' photo' : ' photos') + ' added' + (media.length < files.length ? ', ' + (files.length - media.length) + ' failed' : ''));
      renderPhotos();
    }).catch(function (err) { box.innerHTML = ''; toast(err.message); });
  };
  function prep(f) {
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type)) return Promise.resolve(f);
    return new Promise(function (res) {
      var img = new Image(), u = URL.createObjectURL(f);
      img.onload = function () {
        var k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(function (b) { res(b || f); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(u); res(f); };
      img.src = u;
    });
  }


  // ---------- Play: Spotted, the trip game ----------
  // Last-day board: things you pass just walking around Miami Beach.
  var SQ = [
    'A palm tree taller than a building', 'A pink or pastel building', 'Someone on rollerblades', 'A lifeguard tower',
    'A dog in a stroller', 'A neon sign', 'Art Deco lettering', 'Someone in head-to-toe white',
    'A mural', 'A yacht or a boat', 'A fresh coconut or juice', 'A flamingo, anywhere',
    'A Lambo or a Rolls', 'A stranger compliments a fit', 'Someone filming content', 'Matching sunglasses moment'
  ];
  var COUNTERS = [
    { id: 'giving', label: 'Times someone said “it’s giving”' }, { id: 'lost', label: 'Times we lost someone at the fair' },
    { id: 'lambo', label: 'Lambos spotted' }, { id: 'uber', label: 'Ubers called' },
    { id: 'skip', label: 'Songs skipped on the aux' }, { id: 'banana', label: 'Bananas on walls' }
  ];
  var LINES = (function () { var L = [], r, c; for (r = 0; r < 4; r++) L.push([0, 1, 2, 3].map(function (x) { return r * 4 + x; })); for (c = 0; c < 4; c++) L.push([0, 1, 2, 3].map(function (x) { return x * 4 + c; })); L.push([0, 5, 10, 15], [3, 6, 9, 12]); return L; })();
  S.game = { players: [], tallies: {} };
  function scoreOf(sp) { var has = {}; Object.keys(sp || {}).forEach(function (k) { has[k] = 1; }); var b = LINES.filter(function (l) { return l.every(function (i) { return has[i]; }); }).length; var n = Object.keys(has).length; return { squares: n, bingos: b, points: n + b * 3 }; }
  function firstName(n) { return String(n || '').toLowerCase().split(' ')[0]; }
  function me() { var k = firstName(S.name); return S.game.players.filter(function (p) { return firstName(p.name) === k; })[0] || { name: S.name, spotted: {}, squares: 0, bingos: 0, points: 0 }; }
  function loadGame() { if (SAMPLE) return Promise.resolve(); return api('/api/game').then(function (j) { S.game = j; S.game.players = j.players || []; S.game.tallies = j.tallies || {}; }).catch(function () {}); }

  function renderPlay() {
    var el = $('#main'); setDay(S.days[phase().i]);
    var mine = me(), sp = mine.spotted || {}, sc = scoreOf(sp);
    var rank = S.game.players.indexOf(S.game.players.filter(function (p) { return firstName(p.name) === firstName(S.name); })[0]) + 1;
    var lit = {}; LINES.forEach(function (l) { if (l.every(function (i) { return sp[i]; })) l.forEach(function (i) { lit[i] = 1; }); });
    el.innerHTML = '<div class="page">' +
      '<header class="sp-hero"><div class="sp-k"><span class="eyebrow">The trip game</span><span class="eyebrow">16 squares</span></div><h1 class="sp-t">Spotted</h1><p class="sp-d">Last day, new board. Tap a square when you see it, photo optional. One point a square, three more for a full line.</p>' +
      '<div class="score"><div><b>' + sc.squares + '<span>/16</span></b><p>Spotted</p></div><div><b>' + sc.bingos + '</b><p>Lines</p></div><div><b>' + sc.points + '</b><p>Points</p></div><div><b>' + (rank > 0 ? '#' + rank : '–') + '</b><p>Place</p></div></div></header>' +
      '<div class="bingo">' + SQ.map(function (t, i) {
        var hit = sp[i], ph = hit && hit.photo;
        return '<button data-sq="' + i + '" class="' + (hit ? 'hit' : '') + (lit[i] ? ' lit' : '') + '">' + (ph ? '<img src="' + esc(ph) + '" alt="">' : '') + '<span class="n">' + String(i + 1).padStart(2, '0') + '</span><span class="t">' + esc(t) + '</span>' + (hit ? '<span class="ok">✓</span>' : '') + '</button>';
      }).join('') + '</div>' +
      '<section><div class="sec-h"><h2 class="h3">Leaderboard</h2><span class="small">Live</span></div><div class="list">' + (S.game.players.length ? S.game.players.map(function (p, i) {
        return '<div class="item lb' + (firstName(p.name) === firstName(S.name) ? ' cur' : '') + '"><span class="t">' + String(i + 1).padStart(2, '0') + '</span><div class="lbr"><p class="h3" style="font-size:16px">' + esc(p.name) + '</p><span class="small">' + p.squares + ' squares · ' + p.bingos + ' lines</span><b>' + p.points + '</b></div></div>';
      }).join('') : '<div class="item"><span class="t">–</span><p class="small">Nobody’s on the board yet. Spot something.</p></div>') + '</div></section>' +
      '<section><div class="sec-h"><h2 class="h3">Keep count</h2><span class="small">Everyone adds to these</span></div><div class="counters">' + COUNTERS.map(function (c) {
        return '<div class="counter"><b>' + (S.game.tallies[c.id] || 0) + '</b><p>' + c.label + '</p><div class="cbt"><button data-undo="' + c.id + '" aria-label="Undo">↺</button><button data-plus="' + c.id + '" class="plus" aria-label="Add one">+1</button></div></div>';
      }).join('') + '</div></section>' +
      '<a class="salon" href="/table"><span class="eyebrow">Also at the table</span><span class="h3">The Salon</span><span class="small">Questions about time, place, taste and culture. One phone, passed around.</span><span class="go">Draw a card →</span></a>' +
      '</div>';
    $$('[data-sq]', el).forEach(function (b) { b.onclick = function () { if (!S.name) { askName(function () { spotSheet(+b.getAttribute('data-sq')); }); return; } spotSheet(+b.getAttribute('data-sq')); }; });
    $$('[data-plus]', el).forEach(function (b) { b.onclick = function () { tally(b.getAttribute('data-plus'), b); }; });
    $$('[data-undo]', el).forEach(function (b) { b.onclick = function () { untally(b.getAttribute('data-undo')); }; });
  }
  function spotSheet(i) {
    var hit = (me().spotted || {})[i];
    if (hit) {
      sheet('<p class="eyebrow">Square ' + String(i + 1).padStart(2, '0') + ' · spotted</p><h2 class="h2">' + esc(SQ[i]) + '</h2>' + (hit.photo ? '<img src="' + esc(hit.photo) + '" alt="" style="width:100%;border-radius:16px">' : '') + '<button class="btn sec" id="sq-un">Unmark this square</button>');
      $('#sq-un').onclick = function () { saveSpot(i, 'unspot'); };
      return;
    }
    sheet('<p class="eyebrow">Square ' + String(i + 1).padStart(2, '0') + '</p><h2 class="h2">' + esc(SQ[i]) + '</h2><p class="small">One tap counts. A photo is optional and goes into the shared album.</p>' +
      '<button class="btn" id="sq-trust">Spotted it</button>' +
      '<label class="btn sec">Add a photo<input type="file" accept="image/*" capture="environment" id="sq-cam" hidden></label>' +
      '<label class="btn sec">From your camera roll<input type="file" accept="image/*" id="sq-lib" hidden></label>');
    ['#sq-cam', '#sq-lib'].forEach(function (sel) { $(sel).onchange = function (e) { var f = e.target.files && e.target.files[0]; if (f) proof(i, f); }; });
    $('#sq-trust').onclick = function () { saveSpot(i, 'spot'); };
  }
  function proof(i, f) {
    if (SAMPLE) { saveSpot(i, 'spot', URL.createObjectURL(f)); return; }
    toast('Uploading…');
    prep(f).then(function (blob) { return window.OEUpload('album/spotted-' + Date.now() + '.jpg', blob, { access: 'public', handleUploadUrl: '/api/upload', clientPayload: '{}', contentType: 'image/jpeg' }); })
      .then(function (b) {
        var p = phase(), day = !p.before && !p.after ? S.days[p.i].day : '';
        api('/api/memories', { method: 'POST', body: JSON.stringify({ kind: 'memory', name: S.name, day: day, note: 'Spotted: ' + SQ[i], media: [{ url: b.url, type: 'image/jpeg' }] }) }).then(function (j) { if (j.id && j.token) { S.mine[j.id] = j.token; store.set('mine', S.mine); } loadPhotos(); }).catch(function () {});
        saveSpot(i, 'spot', b.url);
      }).catch(function (err) { toast(err.message || 'Upload failed'); });
  }
  function saveSpot(i, action, photo) {
    var before = me().bingos || 0;
    var after = function () { closeSheet(); var m = me(), sc = scoreOf(m.spotted); toast(action === 'spot' ? (sc.bingos > before ? 'Line! +3' : 'Spotted. +1') : 'Unmarked'); renderPlay(); };
    if (SAMPLE) {
      var m = me(); if (S.game.players.indexOf(m) < 0) S.game.players.push(m);
      if (action === 'spot') m.spotted[i] = { photo: photo || '' }; else delete m.spotted[i];
      var sc = scoreOf(m.spotted); m.squares = sc.squares; m.bingos = sc.bingos; m.points = sc.points;
      S.game.players.sort(function (a, b) { return b.points - a.points; }); after(); return;
    }
    api('/api/game', { method: 'POST', body: JSON.stringify({ action: action, name: S.name, id: i, photo: photo || '' }) }).then(loadGame).then(after).catch(function (err) { toast(err.message); });
  }
  function tally(id, btn) {
    S.game.tallies[id] = (S.game.tallies[id] || 0) + 1;
    var b = btn.closest('.counter').querySelector('b'); b.textContent = S.game.tallies[id]; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    if (SAMPLE) return;
    api('/api/game', { method: 'POST', body: JSON.stringify({ action: 'tally', counter: id }) }).then(function (j) { var k = store.get('taps', {}); (k[id] = k[id] || []).push(j.key); store.set('taps', k); }).catch(function () { toast('Couldn’t save that one'); });
  }
  function untally(id) {
    var k = store.get('taps', {}), key = (k[id] || []).pop();
    if (!key && !SAMPLE) { toast('Nothing of yours to undo'); return; }
    S.game.tallies[id] = Math.max(0, (S.game.tallies[id] || 0) - 1); renderPlay();
    if (SAMPLE) return;
    store.set('taps', k);
    api('/api/game', { method: 'POST', body: JSON.stringify({ action: 'untally', counter: id, key: key }) }).catch(function () {});
  }


  // ---------- Split: the shared tab ----------
  // Every expense is split evenly between the people ticked. Paying someone back is saved as a small expense
  // from the payer to the person they paid, so the balances always add up. Nothing moves money; it's the record.
  var TAB = null, SPV = 'people', SIMPLE = store.get('simplify', true) !== false;
  function myFirst() { return String(S.name || '').trim().split(/\s+/)[0]; }
  // Expenses are in USD or CAD. Each currency settles on its own, so nobody has to agree on an exchange rate.
  var money = function (n, cur) { return (cur === 'CAD' ? 'CA$' : '$') + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, ''); };
  var curOf = function (it) { return it.currency === 'CAD' ? 'CAD' : 'USD'; };
  // Expense categories. A new expense gets one guessed from its name; you can change it on the form.
  var CATS = ['Stay', 'Food', 'Drinks & nights out', 'Art & activities', 'Getting around', 'Groceries & house', 'Shopping', 'Flights', 'Other'];
  var CAT_WORDS = [
    ['Flights', /flight|airline|baggage|luggage|airport/],
    ['Getting around', /uber|lyft|taxi|cab|ride|parking|gas|car|scooter|train|bus/],
    ['Drinks & nights out', /tequila|drink|bar\b|club|bottle|wine|champagne|soulection|everyday people|cover|liquor|shots?\b/],
    ['Art & activities', /basel|art|museum|pamm|p[eé]rez|prizm|ticket|fair|wynwood|faena|gallery|exhibit|tour|beach|chair/],
    ['Groceries & house', /grocer|supplies|target|walmart|publix|whole foods|water|ice|snack/],
    ['Stay', /airbnb|house|stay|hotel|rent|deposit|cleaning fee/],
    ['Food', /brunch|dinner|lunch|breakfast|restaurant|matcha|coffee|caf[eé]|miam|chimba|mangrove|libertino|casa neos|food|pizza|tacos|bakery|dessert/],
    ['Shopping', /shop|merch|store|boutique|souvenir/]
  ];
  function guessCat(what) { var w = String(what || '').toLowerCase(); for (var i = 0; i < CAT_WORDS.length; i++) if (CAT_WORDS[i][1].test(w)) return CAT_WORDS[i][0]; return 'Other'; }
  function catOf(it) { return CATS.indexOf(it.category) > -1 ? it.category : guessCat(it.what); }
  function curs() { var c = ['USD', 'CAD'].filter(function (k) { return (TAB || []).some(function (it) { return curOf(it) === k; }); }); return c.length ? c : ['USD']; }
  function people() {
    var set = {}, out = [];
    var add = function (n) { n = String(n || '').trim().split(/\s+/)[0]; if (n && !set[n.toLowerCase()]) { set[n.toLowerCase()] = 1; out.push(n); } };
    if (S.name) add(S.name);
    // the five of us, always
    ['Ilelosa', 'Sayo', 'Simi', 'Chiara', 'Nicole'].forEach(add);
    (TAB || []).forEach(function (it) { add(it.paidBy); (it.split || []).forEach(add); });
    return out;
  }
  function balances(items, everyone) {
    var b = {}; everyone.forEach(function (n) { b[n] = 0; });
    items.forEach(function (it) {
      var seen = {}, to = (it.split && it.split.length ? it.split : everyone).map(function (n) { return String(n).trim().split(/\s+/)[0]; }).filter(function (n) { var k = n.toLowerCase(); if (!n || seen[k]) return false; seen[k] = 1; return true; });
      if (!to.length) return;
      var payer = String(it.paidBy).split(/\s+/)[0], share = it.amount / to.length;
      b[payer] = (b[payer] || 0) + it.amount; to.forEach(function (n) { b[n] = (b[n] || 0) - share; });
    });
    return b;
  }
  // Without simplifying: everyone pays each person they owe directly (two-way debts netted).
  function pairwise(items, everyone) {
    var d = {};
    items.forEach(function (it) {
      var seen = {}, to = (it.split && it.split.length ? it.split : everyone).map(function (n) { return String(n).trim().split(/\s+/)[0]; }).filter(function (n) { var k = n.toLowerCase(); if (!n || seen[k]) return false; seen[k] = 1; return true; });
      if (!to.length) return;
      var payer = String(it.paidBy).split(/\s+/)[0], share = it.amount / to.length;
      to.forEach(function (n) { if (n === payer) return; d[n + '>' + payer] = (d[n + '>' + payer] || 0) + share; });
    });
    var out = [], done = {};
    Object.keys(d).forEach(function (k) {
      if (done[k]) return; var ab = k.split('>'), back = ab[1] + '>' + ab[0], v = d[k] - (d[back] || 0); done[k] = done[back] = 1;
      if (v > 0.009) out.push({ from: ab[0], to: ab[1], amount: Math.round(v * 100) / 100 });
      else if (v < -0.009) out.push({ from: ab[1], to: ab[0], amount: Math.round(-v * 100) / 100 });
    });
    return out;
  }
  function settle(b) {
    var cr = [], db = [];
    Object.keys(b).forEach(function (n) { var v = Math.round(b[n] * 100) / 100; if (v > 0.009) cr.push([n, v]); else if (v < -0.009) db.push([n, -v]); });
    cr.sort(function (a, c) { return c[1] - a[1]; }); db.sort(function (a, c) { return c[1] - a[1]; });
    var out = [], i = 0, j = 0;
    while (i < db.length && j < cr.length) { var x = Math.min(db[i][1], cr[j][1]); out.push({ from: db[i][0], to: cr[j][0], amount: Math.round(x * 100) / 100 }); db[i][1] -= x; cr[j][1] -= x; if (db[i][1] < 0.01) i++; if (cr[j][1] < 0.01) j++; }
    return out;
  }
  function loadTab() {
    // Preview shows no money at all; the demo tab is only for screen recordings (?shot).
    if (SAMPLE && !Q.has('shot')) { TAB = []; return Promise.resolve(); }
    if (SAMPLE) { if (!TAB) TAB = [{ id: 'd1', what: 'Groceries for the house', amount: 186.4, paidBy: 'Ilelosa', split: [], createdAt: '2026-12-04T15:00:00Z' }, { id: 'd2', what: 'Uber to Faena', amount: 38.2, paidBy: 'S.', split: ['S.', 'Ilelosa', 'N.'], createdAt: '2026-12-04T21:40:00Z' }, { id: 'd3', what: 'Mangrove', amount: 412, paidBy: 'N.', split: [], createdAt: '2026-12-05T04:10:00Z' }]; return Promise.resolve(); }
    return api('/api/tab').then(function (j) { TAB = j.items || []; }).catch(function () { TAB = TAB || []; });
  }
  function renderSplit() {
    var el = $('#main'); setDay(S.days[phase().i]);
    if (!TAB) { el.innerHTML = '<div class="page"><div class="stack"><p class="eyebrow">The tab</p><h1 class="h1">Split</h1></div><p class="small">Loading…</p></div>'; loadTab().then(function () { if (tab === 'split') renderSplit(); }); return; }
    if (SAMPLE && !Q.has('shot')) {
      el.innerHTML = '<div class="page"><div class="stack"><p class="eyebrow">The tab</p><h1 class="h1">Split</h1></div>' +
        '<section class="sp-me"><p class="eyebrow">Preview</p><p class="sp-big">Sign in to see the real tab</p><p class="sp-sub">You’re in preview mode, so nothing here is real. Sign in with the group password to see and add to our expenses.</p>' +
        '<a class="btn" href="/login?next=' + encodeURIComponent('/app/') + '">Sign in</a></section></div>';
      return;
    }
    var everyone = people(), me = myFirst(), mine = store.get('tab', {}), C = curs();
    var B = {}, plan = [], totals = [];
    C.forEach(function (c) {
      var its = TAB.filter(function (x) { return curOf(x) === c; });
      B[c] = balances(its, everyone);
      (SIMPLE ? settle(B[c]) : pairwise(its, everyone)).forEach(function (t) { t.cur = c; plan.push(t); });
      var tot = its.filter(function (x) { return !/^Paid back/.test(x.what); }).reduce(function (n, x) { return n + x.amount; }, 0);
      if (tot || C.length === 1) totals.push(money(tot, c));
    });
    var myLine = !me ? 'Add your name' : (function () {
      var parts = C.map(function (c) { var v = Math.round((B[c][me] || 0) * 100) / 100; return v > 0.009 ? 'You’re owed ' + money(v, c) : v < -0.009 ? 'You owe ' + money(-v, c) : ''; }).filter(Boolean);
      return parts.length ? parts.join(' · ') : 'All square';
    })();
    var amts = function (n, sign) { return C.map(function (c) { var v = Math.round((B[c][n] || 0) * 100) / 100; return sign * v > 0.009 ? money(sign * v, c) : ''; }).filter(Boolean); };
    var COL = ['#D8E2DC', '#E6C6D6', '#DCE2BE', '#F8ECEA', '#E8E3D9'];
    var pays = {}; plan.forEach(function (t, k) { t.k = k; (pays[t.from] = pays[t.from] || []).push(t); });
    var rows = everyone.map(function (n, k) { var up = amts(n, 1), dn = amts(n, -1); return { n: n, k: k, up: up, dn: dn, r: up.length ? 0 : dn.length ? 1 : 2 }; }).sort(function (a, b) { return a.r - b.r; });
    var spent = TAB.filter(function (x) { return !/^Paid back/.test(x.what); }).length;
    el.innerHTML = '<div class="page">' +
      '<div class="stack"><p class="eyebrow">The tab</p><h1 class="h1">Split</h1></div>' +
      '<section class="sp-me"><p class="eyebrow">Total spent</p><p class="sp-big">' + totals.map(esc).join('<i class="sp-plus"> + </i>') + '</p>' +
        '<p class="sp-sub">' + spent + (spent === 1 ? ' expense' : ' expenses') + ' · split between ' + everyone.length + (me ? ' · ' + esc(myLine) : '') + '</p>' +
        '<div class="sp-btns"><button class="btn" id="sp-add">Add an expense</button>' + (spent ? '<button class="btn ghost light" id="sp-dl">Download summary</button>' : '') + '</div></section>' +
      '<div class="sp-seg" role="tablist"><button role="tab" data-v="people"' + (SPV === 'people' ? ' class="on"' : '') + '>Balances</button><button role="tab" data-v="exp"' + (SPV === 'exp' ? ' class="on"' : '') + '>Expenses</button><button role="tab" data-v="cat"' + (SPV === 'cat' ? ' class="on"' : '') + '>Breakdown</button></div>' +
      (SPV === 'cat' ? breakdown(everyone) : SPV === 'people' ?
        '<label class="sp-sw"><span><b>Simplify debts</b><i>' + (SIMPLE ? 'Fewest payments: money can pass through someone.' : 'Everyone pays back the person who paid for them.') + '</i></span><input type="checkbox" id="sp-simple"' + (SIMPLE ? ' checked' : '') + '><em></em></label>' +
        '<div class="sp-list">' + rows.map(function (p) {
          var lab = p.up.length ? 'Gets back' : p.dn.length ? 'Owes' : 'All square';
          return '<div class="sp-p ' + (p.up.length ? 'up' : p.dn.length ? 'dn' : 'sq') + '"><span class="sp-av" style="background:' + COL[p.k % COL.length] + '">' + esc(p.n.charAt(0)) + '</span>' +
            '<div class="sp-pn"><b>' + esc(p.n) + (p.n === me ? ' <i>(you)</i>' : '') + '</b>' + (pays[p.n] || []).map(function (t) { return '<span>Pays ' + esc(t.to) + ' ' + money(t.amount, t.cur) + ' <button class="sp-paid" data-k="' + t.k + '">Mark paid</button></span>'; }).join('') + '</div>' +
            '<div class="sp-pa">' + (p.up.length ? '<span>Gets back</span>' + p.up.map(function (a) { return '<b class="g">' + a + '</b>'; }).join('') : '') + (p.dn.length ? '<span>Owes</span>' + p.dn.map(function (a) { return '<b class="o">' + a + '</b>'; }).join('') : '') + (!p.up.length && !p.dn.length ? '<span>' + lab + '</span>' : '') + '</div></div>';
        }).join('') + '</div><p class="small">Pay however you like, then tap Mark paid.</p>'
      : (TAB.length ? '<div class="sp-list">' + TAB.slice().reverse().map(function (it) {
          var seen = {}, to = (it.split && it.split.length ? it.split : everyone).map(function (n) { return String(n).trim().split(/\s+/)[0]; }).filter(function (n) { var k = n.toLowerCase(); if (!n || seen[k]) return false; seen[k] = 1; return true; }), back = /^Paid back/.test(it.what), payer = String(it.paidBy).trim().split(/\s+/)[0];
          return '<div class="sp-row"><div><b>' + esc(back ? 'Settled up' : it.what) + '</b><span>' + (back ? esc(payer) + ' paid ' + esc(to[0]) + ' back' : esc(payer) + ' paid · ' + (it.split && it.split.length ? esc(to.join(', ')) : 'everyone') + ' · ' + money(it.amount / to.length, curOf(it)) + ' each') + '</span></div>' +
            '<div class="sp-end"><span>' + money(it.amount, curOf(it)) + '</span>' + (mine[it.id] ? '<span class="sp-acts">' + (back ? '' : '<button class="sp-edit" data-id="' + esc(it.id) + '">Edit</button>') + '<button class="sp-del" data-id="' + esc(it.id) + '">Remove</button></span>' : '') + '</div></div>';
        }).join('') + '</div>' : '<p class="small">Nothing yet. Add the first one: groceries, an Uber, a dinner.</p>')) +
      '</div>';
    $$('.sp-edit', el).forEach(function (bt) { bt.onclick = function () { var it = TAB.filter(function (x) { return x.id === bt.getAttribute('data-id'); })[0]; if (it) addExpense(it); }; });
    if ($('#sp-copy')) $('#sp-copy').onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(TXT) : Promise.reject()).then(function () { toast('Copied'); }).catch(function () { toast('Couldn’t copy'); }); };
    if ($('#sp-simple')) $('#sp-simple').onchange = function () { SIMPLE = this.checked; store.set('simplify', SIMPLE); renderSplit(); };
    if ($('#sp-dl')) $('#sp-dl').onclick = function () {
      if (!window.OETabSummary) return; var bt = this; bt.textContent = 'Making it…';
      var its = TAB.filter(function (x) { return !/^Paid back/.test(x.what); }), by = {}, tot = {};
      its.forEach(function (it) { var k = catOf(it), c = curOf(it); by[k] = by[k] || {}; by[k][c] = (by[k][c] || 0) + it.amount; tot[c] = (tot[c] || 0) + it.amount; });
      var CC = C.filter(function (c) { return tot[c]; }), main = CC[0], fmt = function (o) { return CC.filter(function (c) { return o[c]; }).map(function (c) { return money(o[c], c); }).join(' + '); };
      window.OETabSummary.share({
        n: everyone.length,
        totals: CC.map(function (c) { return money(tot[c], c); }),
        per: CC.map(function (c) { return money(tot[c] / everyone.length, c); }),
        plan: plan.map(function (t) { return { from: t.from, to: t.to, amount: money(t.amount, t.cur) }; }),
        people: rows.map(function (p) { return { name: p.n, up: p.up, down: p.dn }; }),
        cats: CATS.filter(function (k) { return by[k]; }).sort(function (a, b) { return (by[b][main] || 0) - (by[a][main] || 0); }).map(function (k) { return { name: k, amount: fmt(by[k]), pct: Math.round(Math.max.apply(null, CC.map(function (c) { return (by[k][c] || 0) / tot[c]; })) * 100) }; })
      }).then(function () { bt.textContent = 'Download summary'; }).catch(function () { bt.textContent = 'Try again'; });
    };
    $$('.sp-seg button', el).forEach(function (bt) { bt.onclick = function () { SPV = bt.getAttribute('data-v'); renderSplit(); }; });
    $('#sp-add').onclick = addExpense;
    $$('.sp-paid', el).forEach(function (bt) { bt.onclick = function () { var t = plan[+bt.getAttribute('data-k')]; postTab({ what: 'Paid back', amount: t.amount, currency: t.cur, paidBy: t.from, split: [t.to] }, t.from + ' paid ' + t.to + ' ' + money(t.amount, t.cur)); }; });
    $$('.sp-del', el).forEach(function (bt) { bt.onclick = function () { var id = bt.getAttribute('data-id'), m = store.get('tab', {}); if (SAMPLE) { TAB = TAB.filter(function (x) { return x.id !== id; }); renderSplit(); return; } api('/api/tab', { method: 'DELETE', body: JSON.stringify({ id: id, token: m[id] }) }).then(function () { delete m[id]; store.set('tab', m); return loadTab(); }).then(function () { renderSplit(); toast('Removed'); }).catch(function (e) { toast(e.message); }); }; });
  }
  function postTab(body, msg) {
    if (SAMPLE) { var id = 's' + Date.now(); TAB.push(Object.assign({ id: id, createdAt: new Date().toISOString() }, body)); var m0 = store.get('tab', {}); m0[id] = 'x'; store.set('tab', m0); closeSheet(); renderSplit(); toast(msg); return; }
    api('/api/tab', { method: 'POST', body: JSON.stringify(body) }).then(function (j) { var m = store.get('tab', {}); m[j.id] = j.token; store.set('tab', m); return loadTab(); }).then(function () { closeSheet(); renderSplit(); toast(msg); }).catch(function (e) { toast(e.message); });
  }
  // The same form adds a new expense or edits one you added (tap Edit on it under Expenses).
  function addExpense(ed) {
    if (ed && ed.target) ed = null;
    var everyone = people(), me = myFirst() || everyone[0] || '';
    var first1 = function (n) { return String(n || '').trim().split(/\s+/)[0].toLowerCase(); };
    var edPayer = ed ? first1(ed.paidBy) : '', edWho = ed && ed.split && ed.split.length ? ed.split.map(first1) : null;
    sheet('<div class="stack"><p class="eyebrow">The tab</p><h2 class="h2">' + (ed ? 'Edit expense' : 'Add an expense') + '</h2></div>' +
      '<form id="sp-f" class="stack" autocomplete="off">' +
      '<label class="sp-f"><span class="eyebrow">What was it for</span><input name="what" placeholder="Groceries, Uber, dinner" maxlength="60" required></label>' +
      '<div class="sp-f"><span class="eyebrow">Category</span><div class="sp-chips" id="sp-cat">' + CATS.map(function (c) { return '<button type="button" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div></div>' +
      '<div class="sp-f"><span class="eyebrow">Currency</span><div class="sp-chips" id="sp-cur"><button type="button" data-c="USD">USD</button><button type="button" data-c="CAD">CAD</button></div></div>' +
      '<label class="sp-f"><span class="eyebrow">Amount</span><span class="sp-amt"><i id="sp-sym" style="font-style:normal">$</i><input name="amount" inputmode="decimal" placeholder="0.00" required></span></label>' +
      '<div class="sp-f"><span class="eyebrow">Who paid</span><div class="sp-chips" id="sp-payer">' + everyone.map(function (n) { return '<button type="button" data-n="' + esc(n) + '"' + ((ed ? n.toLowerCase() === edPayer : n === me) ? ' class="on"' : '') + '>' + esc(n) + '</button>'; }).join('') + '</div></div>' +
      '<div class="sp-f"><span class="eyebrow">Split between</span><div class="sp-chips multi" id="sp-who"><button type="button" class="all" data-all="1">Everyone</button>' + everyone.map(function (n) { var on = ed && (!edWho || edWho.indexOf(n.toLowerCase()) > -1); return '<button type="button" data-n="' + esc(n) + '"' + (on ? ' class="on"' : '') + '>' + esc(n) + '</button>'; }).join('') + '</div><p class="small" id="sp-each"></p></div>' +
      '<button class="btn" type="submit">' + (ed ? 'Save changes' : 'Add to the tab') + '</button></form>');
    var f = $('#sp-f');
    var cur = function () { var c = $('#sp-cur button.on'); return c ? c.getAttribute('data-c') : 'USD'; };
    var each = function () { var a = parseFloat(String(f.amount.value).replace(/[^0-9.]/g, '')) || 0, n = $$('#sp-who button.on[data-n]').length; $('#sp-each').textContent = a && n ? money(a / n, cur()) + ' each, ' + n + (n === 1 ? ' person' : ' people') : ''; };
    $$('#sp-payer button').forEach(function (bt) { bt.onclick = function () { $$('#sp-payer button').forEach(function (x) { x.classList.toggle('on', x === bt); }); }; });
    $$('#sp-cur button').forEach(function (bt) { bt.onclick = function () { $$('#sp-cur button').forEach(function (x) { x.classList.toggle('on', x === bt); }); $('#sp-sym').textContent = cur() === 'CAD' ? 'CA$' : '$'; each(); }; });
    var syncAll = function () { var b = $$('#sp-who button[data-n]'); $('#sp-who [data-all]').classList.toggle('on', b.every(function (x) { return x.classList.contains('on'); })); };
    $$('#sp-who button').forEach(function (bt) { bt.onclick = function () {
      if (bt.hasAttribute('data-all')) { var on = !bt.classList.contains('on'); $$('#sp-who button').forEach(function (x) { x.classList.toggle('on', on); }); }
      else { bt.classList.toggle('on'); syncAll(); }
      each(); }; });
    $$('#sp-cur button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-c') === (ed && ed.currency === 'CAD' ? 'CAD' : 'USD')); });
    $('#sp-sym').textContent = cur() === 'CAD' ? 'CA$' : '$';
    var catTouched = !!ed, setCat = function (c) { $$('#sp-cat button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-c') === c); }); };
    setCat(ed ? catOf(ed) : 'Other');
    $$('#sp-cat button').forEach(function (bt) { bt.onclick = function () { catTouched = true; setCat(bt.getAttribute('data-c')); }; });
    f.what.addEventListener('input', function () { if (!catTouched) setCat(guessCat(f.what.value)); });
    if (ed) { f.what.value = ed.what; f.amount.value = ed.amount; syncAll(); each(); }
    f.amount.addEventListener('input', each);
    f.onsubmit = function (e) {
      e.preventDefault();
      var payer = $('#sp-payer button.on'), who = $$('#sp-who button.on[data-n]').map(function (x) { return x.getAttribute('data-n'); }), a = parseFloat(String(f.amount.value).replace(/[^0-9.]/g, ''));
      if (!payer) return toast('Pick who paid'); if (!who.length) return toast('Pick who it’s split between'); if (!(a > 0)) return toast('Add the amount');
      var cb = $('#sp-cat button.on'), body = { what: f.what.value.trim(), category: cb ? cb.getAttribute('data-c') : guessCat(f.what.value), amount: a, currency: cur(), paidBy: payer.getAttribute('data-n'), split: who.length === everyone.length ? [] : who };
      if (ed) return putTab(ed, body);
      postTab(body, 'Added ' + money(a, cur()));
    };
    if (!ed) setTimeout(function () { f.what.focus(); }, 250);
  }
  // What we spent on, by category: for the recap video.
  var TXT = '';
  function breakdown(everyone) {
    var its = TAB.filter(function (x) { return !/^Paid back/.test(x.what); });
    if (!its.length) return '<p class="small">Nothing yet.</p>';
    var C = curs(), by = {}, tot = {};
    its.forEach(function (it) { var k = catOf(it), c = curOf(it); (by[k] = by[k] || { items: [], sum: {} }).items.push(it); by[k].sum[c] = (by[k].sum[c] || 0) + it.amount; tot[c] = (tot[c] || 0) + it.amount; });
    var fmt = function (o) { return C.filter(function (c) { return o[c]; }).map(function (c) { return money(o[c], c); }).join(' + '); };
    var n = everyone.length, per = {}; C.forEach(function (c) { if (tot[c]) per[c] = tot[c] / n; });
    var main = C.filter(function (c) { return tot[c]; })[0];
    var keys = CATS.filter(function (k) { return by[k]; }).sort(function (a, b) { return (by[b].sum[main] || 0) - (by[a].sum[main] || 0); });
    TXT = 'Open Edition · Miami Art Week\nTotal: ' + fmt(tot) + ' · ' + fmt(per) + ' each (' + n + ' of us)\n\n' + keys.map(function (k) { return k + ': ' + fmt(by[k].sum) + '\n' + by[k].items.map(function (it) { return '  ' + it.what + ' · ' + money(it.amount, curOf(it)); }).join('\n'); }).join('\n\n');
    return '<div class="sp-bd"><div class="sp-bdh"><span>Per person, ' + n + ' of us</span><b>' + fmt(per) + '</b></div>' + keys.map(function (k) {
      var pct = main && tot[main] ? Math.round((by[k].sum[main] || 0) / tot[main] * 100) : 0;
      return '<div class="sp-cat"><div class="sp-cath"><b>' + esc(k) + '</b><span>' + fmt(by[k].sum) + '</span></div><i class="sp-bar"><i style="width:' + Math.max(2, pct) + '%"></i></i>' +
        by[k].items.map(function (it) { return '<div class="sp-ci"><span>' + esc(it.what) + '</span><span>' + money(it.amount, curOf(it)) + '</span></div>'; }).join('') + '</div>';
    }).join('') + '<button class="btn ghost" id="sp-copy">Copy the list</button></div>';
  }
  function putTab(ed, body) {
    if (SAMPLE) { Object.assign(ed, body); closeSheet(); renderSplit(); toast('Saved'); return; }
    var m = store.get('tab', {});
    api('/api/tab', { method: 'PUT', body: JSON.stringify(Object.assign({ id: ed.id, token: m[ed.id] }, body)) }).then(function () { return loadTab(); }).then(function () { closeSheet(); renderSplit(); toast('Saved'); }).catch(function (e) { toast(e.message); });
  }

  // ---------- People ----------
  function renderPeople() {
    var el = $('#main'); setDay(S.days[phase().i]);
    var g = (S.guests || []).filter(function (x) { return x && x.name; }).sort(function (a, b) { return (a.status === 'Probably') - (b.status === 'Probably') || String(a.name).localeCompare(String(b.name)); });
    el.innerHTML = '<div class="page">' +
      '<div class="stack"><p class="eyebrow">' + (g.length ? g.length + ' coming' : 'Who’s coming') + '</p><h1 class="h1">People</h1></div>' +
      (g.length ? '<div class="people">' + g.map(function (x) {
        var ig = x.ig ? String(x.ig).trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '') : '';
        var first = String(x.name).trim().split(/\s+/)[0];
        var inner = '<span class="ph">' + (x.photo ? '<img src="' + esc(x.photo) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '<i>' + esc(first.charAt(0).toUpperCase()) + '</i></span>' +
          '<span class="meta"><span class="nm">' + esc(x.name) + '</span>' + (x.status === 'Probably' ? '<span class="st">Probably</span>' : '') +
          (x.line ? '<span class="ln">' + esc(x.line) + '</span>' : '') +
          ((x.from || ig) ? '<span class="sm">' + [x.from ? esc(x.from) : '', ig ? '@' + esc(ig) : ''].filter(Boolean).join(' · ') + '</span>' : '') + '</span>';
        return ig ? '<a class="person" href="https://instagram.com/' + encodeURIComponent(ig) + '" target="_blank" rel="noopener">' + inner + '</a>' : '<div class="person">' + inner + '</div>';
      }).join('') + '</div>' : '<div class="empty stack"><p class="h3">' + (SAMPLE ? 'Everyone shows here once you’re signed in' : 'No profiles yet') + '</p><p class="small">Add yours on the site under Who’s coming.</p></div>') +
      '<a class="btn sec" href="/#guests">Add or edit your profile on the site</a>' +
      '</div>';
  }

  // ---------- sheets ----------
  function sheet(html) { $('#sheet-body').innerHTML = html; $('#sheet').classList.add('on'); }
  function closeSheet() { $('#sheet').classList.remove('on'); $('#sheet').classList.remove('dark'); }
  $$('[data-close]').forEach(function (b) { b.onclick = closeSheet; });
  function askName(then) {
    sheet('<p class="eyebrow">Your name</p><h2 class="h2">What should we call you?</h2><p class="small">It goes on the photos you add.</p>' +
      '<input class="field" id="nm" maxlength="40" autocomplete="given-name" placeholder="First name" value="' + esc(S.name) + '"><button class="btn" id="nm-ok">Save</button>');
    var i = $('#nm'); setTimeout(function () { i.focus(); }, 50);
    $('#nm-ok').onclick = function () { var v = i.value.trim(); if (!v) { toast('Add your name first'); return; } S.name = v; store.set('name', v); who(); closeSheet(); if (typeof then === 'function') then(); };
  }
  function houseSheet() {
    if (!S.house) { sheet('<p class="eyebrow">The house</p><h2 class="h2">Sign in to see the address</h2><p class="small">The address is only shown to signed-in guests.</p><a class="btn" href="/login?next=/app/">Sign in</a>'); return; }
    sheet('<p class="eyebrow">The house</p><h2 class="h2">' + esc(SAFE ? 'Little River, Miami' : S.house.address) + '</h2>' +
      '<a class="btn" href="' + esc(S.house.maps) + '" target="_blank" rel="noopener">Directions</a><button class="btn sec" id="cp">Copy address</button>');
    $('#cp').onclick = function () { (navigator.clipboard && !SAFE ? navigator.clipboard.writeText(S.house.address) : Promise.reject()).then(function () { toast('Copied'); }).catch(function () { toast('Couldn’t copy'); }); };
  }
  function wire(el) {
    $$('[data-q]', el).forEach(function (b) { b.onclick = function () { var q = b.getAttribute('data-q'); if (q === 'house') houseSheet(); if (q === 'photo') pickPhotos(); if (q === 'bar') barSheet(); }; });
    $$('[data-go]', el).forEach(function (b) { b.onclick = function () { go(b.getAttribute('data-go')); }; });
  }

  var ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 10.5L12 3.5l8.5 7"/><path d="M5.5 9v11h13V9"/><path d="M10 20v-6h4v6"/></svg>',
    cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="12" cy="12.5" r="3.5"/><path d="M8 5l1.5-2h5L16 5"/></svg>',
    music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>',
    site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z"/></svg>',
    glass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14l-7 8z"/><path d="M12 12v8M8 20h8"/><path d="M15.5 4l2-2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    vid: '<svg class="vid" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>'
  };

  // ---------- start ----------
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(function () {});
  who();
  var first = Q.get('tab');
  load().then(function () { tickClock(); setInterval(tickClock, 30000); go(['today', 'plan', 'photos', 'split', 'play', 'people'].indexOf(first) >= 0 ? first : 'today'); });
  // Keep the album fresh while the app is open.
  setInterval(function () { if (SAMPLE || document.hidden) return; loadPhotos().then(function () { if (tab === 'photos' && !$('#viewer').classList.contains('on') && !$('#up').textContent) renderPhotos(); }); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && tab === 'today') renderToday(); });
})();
