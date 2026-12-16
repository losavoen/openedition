// Countdown, live itinerary, arrivals board, song requests, kit reveal, rooms and contacts.
(function () {
  var CFG = window.OE_CONFIG || {};
  var TRIP = { start: '2026-12-04', end: '2026-12-07' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Today's date and time in Miami
  function miamiNow() {
    var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    var o = {}; parts.forEach(function (p) { o[p.type] = p.value; });
    return { date: o.year + '-' + o.month + '-' + o.day, minutes: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10) };
  }
  function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }

  function countdown() {
    var now = miamiNow(), d = daysBetween(now.date, TRIP.start), text;
    if (d > 1) text = d + ' days to Miami';
    else if (d === 1) text = 'Tomorrow, Miami';
    else if (daysBetween(now.date, TRIP.end) >= 0) text = 'We’re in Miami';
    else text = 'Thank you, Miami';
    Array.prototype.forEach.call(document.querySelectorAll('.ticker .cd'), function (el) { el.textContent = text; });
  }

  function liveItinerary() {
    var now = miamiNow();
    var ids = ['fri', 'sat', 'sun', 'mon'];
    var i = daysBetween(TRIP.start, now.date);
    if (i < 0 || i > 3) return;
    var card = document.querySelectorAll('.cards .card')[i];
    if (card) card.classList.add('today');
    var art = $(ids[i]);
    if (!art) return;
    art.classList.add('today');
    var rows = art.querySelectorAll('.ros'), current = null;
    Array.prototype.forEach.call(rows, function (r) {
      var t = (r.querySelector('.mono') || {}).textContent || '';
      var m = t.match(/^(\d{1,2}):(\d{2})/);
      if (m && parseInt(m[1], 10) * 60 + parseInt(m[2], 10) <= now.minutes) current = r;
    });
    if (current) current.classList.add('now');
  }

  function api(path) {
    return fetch(path, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  var DAY_ORDER = ['Thursday', 'Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday'];
  var LAND_ORDER = ['Morning', 'Afternoon', 'Evening', 'Late night'];
  function board(data) {
    var el = $('arrivals'); if (!el) return;
    var list = (data.arrivals || []).filter(function (a) { return a.arriveDay || a.airport; });
    if (!list.length) { el.innerHTML = '<p class="cap" style="padding: 18px 0">No arrivals yet. They show up here as people RSVP.</p>'; return; }
    var byDay = {};
    list.forEach(function (a) { var k = a.arriveDay || 'Day not set'; (byDay[k] = byDay[k] || []).push(a); });
    var days = Object.keys(byDay).sort(function (a, b) { return (DAY_ORDER.indexOf(a) + 1 || 99) - (DAY_ORDER.indexOf(b) + 1 || 99); });
    // Ride groups: same day + same airport + same landing window share one Uber.
    // The first person listed is the ride captain (they call the car).
    el.innerHTML = days.map(function (day) {
      var groups = {};
      byDay[day].forEach(function (a) { var k = (a.airport || 'Airport TBC') + ' · ' + (a.landing || 'Time TBC'); (groups[k] = groups[k] || []).push(a); });
      var keys = Object.keys(groups).sort(function (x, y) {
        var ax = x.split(' · '), ay = y.split(' · ');
        return ax[0].localeCompare(ay[0]) || (LAND_ORDER.indexOf(ax[1]) - LAND_ORDER.indexOf(ay[1]));
      });
      var rideNo = 0;
      return '<div class="arr-day"><p style="font-weight: 550">' + esc(day) + '</p><div>' + keys.map(function (k, gi) {
        var people = groups[k];
        var who = people.map(function (a, i) {
          var bits = [a.inTime, a.inFlight].filter(Boolean).join(', ');
          return '<span>' + esc(a.name) + (i === 0 && people.length > 1 ? ' <span class="mono cap">(calls the Uber)</span>' : '') + (bits ? ' <span class="mono cap">' + esc(bits) + '</span>' : '') + '</span>';
        }).join('<br>');
        var label = people.length > 1 ? 'Ride ' + (++rideNo) + ' · ' + people.length + ' people' : 'Solo for now';
        return '<div class="ride"><span class="mono cap">' + esc(k) + '<br>' + esc(label) + '</span><span>' + who + '</span></div>';
      }).join('') + '</div></div>';
    }).join('');
  }

  // Requested songs join the tracklist after the 12 picks: form requests first, then songs named in RSVPs.
  var rsvpSongs = [], formSongs = [];
  function songs(data) { if (data) rsvpSongs = data.songs || []; drawSongs(); }
  function loadSongReqs() { api('/api/songs').then(function (j) { formSongs = j.requests || []; drawSongs(); }).catch(function () {}); }
  function drawSongs() {
    var el = $('song-requests'); if (!el) return;
    var rows = formSongs.map(function (s) { return { song: s.song, by: (s.artist ? s.artist + ' · ' : '') + 'Requested by ' + s.name, tag: s.moment && s.moment !== 'Anytime' ? s.moment : 'Request' }; })
      .concat(rsvpSongs.map(function (s) { return { song: s.songs, by: 'Requested by ' + String(s.name || '').split(/\s+/)[0], tag: 'RSVP' }; }));
    el.innerHTML = rows.map(function (r, i) {
      return '<div class="trk-row"><span class="mono cap ip">' + (13 + i) + '</span><span style="font-weight: 550">' + esc(r.song) + '</span><span class="cap">' + esc(r.by) + '</span><span class="mono cap">' + esc(r.tag) + '</span></div>';
    }).join('');
  }

  function kit() {
    api('/api/kit').then(function (j) {
      if (!j.open || !j.items || !j.items.length) return;
      var el = $('kit-items'); if (!el) return;
      el.innerHTML = j.items.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
      el.hidden = false;
      var label = document.querySelector('#kit .sh span:last-child'); if (label) label.textContent = 'Opened';
    }).catch(function () {});
  }

  function config() {
    if (CFG.rooms && CFG.rooms.length && $('rooms')) {
      $('rooms').innerHTML = CFG.rooms.map(function (r) {
        return '<div><span class="mono cap">' + esc(r.room) + (r.beds ? ' · ' + esc(r.beds) : '') + '</span><span style="font-weight: 550">' + esc(r.people || 'Open') + '</span></div>';
      }).join('');
    }
    if (CFG.payMethods && $('pay-methods')) $('pay-methods').textContent = CFG.payMethods;
    var bits = [];
    if (CFG.hostPhone) bits.push((CFG.hostName || 'Me') + ': ' + CFG.hostPhone);
    if (CFG.backupContact) bits.push('Backup: ' + CFG.backupContact);
    if (bits.length && $('host-contact')) $('host-contact').textContent = ' ' + bits.join('. ') + '.';
  }

  function house() {
    api('/api/house').then(function (j) {
      if (j.pay) Array.prototype.forEach.call(document.querySelectorAll('[data-house="pay"]'), function (el) { el.textContent = j.pay; });
      if (!j.address) return;
    }).catch(function () {});
  }

  // Top bar: five chapters, the current one highlighted; "All sections" lists every section by chapter.
  function dock() {
    var nav = $('dock'); if (!nav) return;
    var hero = document.querySelector('.hero'), list = $('dk-list'), btn = $('dk-idx'), prog = $('dk-prog');
    var links = Array.prototype.slice.call(list.querySelectorAll('a[data-ch]'));
    var tabs = Array.prototype.slice.call($('dk-tabs').querySelectorAll('a[data-ch]'));
    var queued = false, last = null;
    function open(v) { list.hidden = !v; btn.setAttribute('aria-expanded', v ? 'true' : 'false'); }
    function update() {
      queued = false;
      var past = !hero || hero.getBoundingClientRect().bottom < window.innerHeight * 0.35;
      nav.classList.toggle('show', past || !list.hidden);
      var max = document.documentElement.scrollHeight - window.innerHeight;
      prog.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0).toFixed(4) + ')';
      var line = 90, on = links[0];
      links.forEach(function (a) { var el = document.querySelector(a.getAttribute('href')); if (el && el.getBoundingClientRect().top <= line) on = a; });
      links.forEach(function (a) { a.classList.toggle('on', a === on); });
      var ch = on.getAttribute('data-ch');
      tabs.forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-ch') === ch); });
      if (ch !== last) {
        last = ch;
        var t = tabs[+ch], box = $('dk-tabs');
        if (t && box.scrollWidth > box.clientWidth) box.scrollTo({ left: t.offsetLeft - 16, behavior: 'smooth' });
      }
    }
    window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update);
    btn.addEventListener('click', function () { open(list.hidden); update(); });
    list.addEventListener('click', function (e) { if (e.target.closest('a')) open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !list.hidden) { open(false); btn.focus(); } });
    document.addEventListener('click', function (e) { if (!list.hidden && !nav.contains(e.target)) open(false); });
    nav.addEventListener('focusin', function () { nav.classList.add('show'); });
    update();
  }

  // The tab: shared costs logged during the trip, settled into who-owes-who.
  var tabNames = ['Ilelosa', 'Sayo', 'Simi', 'Chiara', 'Nicole'], tabSplit = null, tabView = 'people', tabPlan = [], tabItems = [], tabEdit = null, tabPeople = [], tabR = null;
  // USD or CAD per item; each currency settles on its own.
  var tabCur = 'USD';
  function money(n, cur) { return (cur === 'CAD' ? 'CA$' : '$') + (Math.round(n * 100) / 100).toFixed(2); }
  function curOf(it) { return it.currency === 'CAD' ? 'CAD' : 'USD'; }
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
  // Everyone is counted by first name, once, so "Sayo" and "Sayo Osonaike" are the same person.
  var GROUP = ['Ilelosa', 'Sayo', 'Simi', 'Chiara', 'Nicole'];
  function first(n) { return window.OETabMath.canon(n, GROUP); }
  function uniq(a) { var seen = {}, out = []; a.forEach(function (n) { n = first(n); if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; out.push(n); } }); return out; }
  function tabTokens() { try { return JSON.parse(localStorage.getItem('oe-tab') || '{}'); } catch (e) { return {}; } }
  function saveToken(id, t) { try { var o = tabTokens(); o[id] = t; localStorage.setItem('oe-tab', JSON.stringify(o)); } catch (e) {} }
  var tabSimple = (function () { try { return localStorage.getItem('oe-simplify') !== '0'; } catch (e) { return true; } })(), tabCat = 'Other', tabCatTouched = false;
  var tabCad = (function () { try { return localStorage.getItem('oe-cad') === '1'; } catch (e) { return false; } })();
  // Without simplifying: everyone pays each person they owe directly (two-way debts netted).
  function pairwise(items) {
    var d = {};
    items.forEach(function (it) {
      var people = uniq(it.split && it.split.length ? it.split : tabNames); if (!people.length) return;
      var payer = first(it.paidBy), share = it.amount / people.length;
      people.forEach(function (n) { if (n === payer) return; d[n + '>' + payer] = (d[n + '>' + payer] || 0) + share; });
    });
    var out = [], done = {};
    Object.keys(d).forEach(function (k) {
      if (done[k]) return; var ab = k.split('>'), back = ab[1] + '>' + ab[0], v = d[k] - (d[back] || 0); done[k] = done[back] = 1;
      if (v > 0.009) out.push({ from: ab[0], to: ab[1], amount: Math.round(v * 100) / 100 });
      else if (v < -0.009) out.push({ from: ab[1], to: ab[0], amount: Math.round(-v * 100) / 100 });
    });
    return out;
  }
  function settle(items) {
    if (!tabSimple) return pairwise(items);
    var bal = {};
    items.forEach(function (it) {
      var people = uniq(it.split && it.split.length ? it.split : tabNames);
      if (!people.length) return;
      var share = it.amount / people.length, payer = first(it.paidBy);
      bal[payer] = (bal[payer] || 0) + it.amount;
      people.forEach(function (p) { bal[p] = (bal[p] || 0) - share; });
    });
    // greedy: biggest debtor pays biggest creditor
    var cred = [], debt = [];
    Object.keys(bal).forEach(function (k) { var v = Math.round(bal[k] * 100) / 100; if (v > 0.009) cred.push([k, v]); else if (v < -0.009) debt.push([k, -v]); });
    cred.sort(function (a, b) { return b[1] - a[1]; }); debt.sort(function (a, b) { return b[1] - a[1]; });
    var out = [], i = 0, j = 0;
    while (i < debt.length && j < cred.length) {
      var amt = Math.min(debt[i][1], cred[j][1]);
      out.push({ from: debt[i][0], to: cred[j][0], amount: amt });
      debt[i][1] -= amt; cred[j][1] -= amt;
      if (debt[i][1] < 0.01) i++; if (cred[j][1] < 0.01) j++;
    }
    return out;
  }
  function renderSplit() {
    var box = $('tab-split'); if (!box) return;
    if (!tabNames.length) { box.innerHTML = '<span class="mono cap">Everyone coming</span>'; return; }
    if (!tabSplit) tabSplit = [];
    var all = tabSplit.length === tabNames.length;
    box.innerHTML = '<button type="button" class="pill' + (all ? ' on' : '') + '" data-all="1" aria-pressed="' + all + '">Everyone</button>' + tabNames.map(function (n) { var on = tabSplit.indexOf(n) > -1; return '<button type="button" class="pill' + (on ? ' on' : '') + '" data-n="' + esc(n) + '" aria-pressed="' + on + '">' + esc(n) + '</button>'; }).join('');
    var f = $('tab-form'), pay = f && f.paidBy.value;
    $('tab-payer').innerHTML = tabNames.map(function (n) { var on = pay === n; return '<button type="button" class="pill' + (on ? ' on' : '') + '" data-p="' + esc(n) + '" aria-pressed="' + on + '">' + esc(n) + '</button>'; }).join('');
  }
  // What we spent on, by category: for the recap video.
  var tabTxt = '';
  // Totals, per person and category sums for the shareable summary image.
  function summaryData(items, plan) {
    if (tabCad) items = window.OETabMath.convert(items, 'CAD'); // same currency as the balances on the image
    var its = items.filter(function (it) { return !/^Paid back/.test(it.what); }), C = ['USD', 'CAD'], by = {}, tot = {};
    its.forEach(function (it) { var k = catOf(it), c = curOf(it); by[k] = by[k] || {}; by[k][c] = (by[k][c] || 0) + it.amount; tot[c] = (tot[c] || 0) + it.amount; });
    var fmt = function (o) { return C.filter(function (c) { return o[c]; }).map(function (c) { return money(o[c], c); }).join(' + '); };
    var n = tabNames.length, main = C.filter(function (c) { return tot[c]; })[0];
    return {
      n: n,
      totals: C.filter(function (c) { return tot[c]; }).map(function (c) { return money(tot[c], c); }),
      per: [],
      plan: plan.map(function (p) { return { from: p.from, to: p.to, amount: money(p.amount, p.cur) }; }),
      people: tabPeople,
      cats: CATS.filter(function (k) { return by[k]; }).sort(function (a, b) { return (by[b][main] || 0) - (by[a][main] || 0); }).map(function (k) { return { name: k, amount: fmt(by[k]), pct: Math.round(Math.max.apply(null, C.map(function (c) { return tot[c] ? (by[k][c] || 0) / tot[c] : 0; })) * 100) }; })
    };
  }
  function breakdown(items) {
    var its = items.filter(function (it) { return !/^Paid back/.test(it.what); });
    if (!its.length) return '<p class="mono cap">Nothing yet.</p>';
    var C = ['USD', 'CAD'], by = {}, tot = {};
    its.forEach(function (it) { var k = catOf(it), c = curOf(it); (by[k] = by[k] || { items: [], sum: {} }).items.push(it); by[k].sum[c] = (by[k].sum[c] || 0) + it.amount; tot[c] = (tot[c] || 0) + it.amount; });
    var fmt = function (o) { return C.filter(function (c) { return o[c]; }).map(function (c) { return money(o[c], c); }).join(' + '); };
    var main = C.filter(function (c) { return tot[c]; })[0];
    var keys = CATS.filter(function (k) { return by[k]; }).sort(function (a, b) { return (by[b].sum[main] || 0) - (by[a].sum[main] || 0); });
    var R = window.OETabMath.compute(items, { group: GROUP }); // original currencies, same as the categories below
    var shares = R.people.map(function (p) { return '<div class="tb-ci"><span>' + esc(p) + '</span><span>' + esc(fmt(R.share[p] || {}) || '$0') + '</span></div>'; }).join('');
    tabTxt = 'Open Edition · Miami Art Week\nTotal: ' + fmt(tot) + '\nEach person’s share: ' + R.people.map(function (p) { return p + ' ' + (fmt(R.share[p] || {}) || '$0'); }).join(', ') + '\n\n' + keys.map(function (k) { return k + ': ' + fmt(by[k].sum) + '\n' + by[k].items.map(function (it) { return '  ' + it.what + ' · ' + money(it.amount, curOf(it)) + ' (' + first(it.paidBy) + ')'; }).join('\n'); }).join('\n\n');
    return '<div class="tb-bd"><div class="tb-cat"><div class="tb-cath"><b>Each person’s share</b></div>' + shares + '</div>' + keys.map(function (k) {
      var pct = main && tot[main] ? Math.round((by[k].sum[main] || 0) / tot[main] * 100) : 0;
      return '<div class="tb-cat"><div class="tb-cath"><b>' + esc(k) + '</b><span>' + esc(fmt(by[k].sum)) + '</span></div><i class="tb-bar"><i style="width:' + Math.max(2, pct) + '%"></i></i>' +
        by[k].items.map(function (it) { return '<div class="tb-ci"><span>' + esc(it.what) + '</span><span>' + esc(money(it.amount, curOf(it))) + '</span></div>'; }).join('') + '</div>';
    }).join('') + '<button type="button" class="tb-copy" id="tab-copy">Copy the list</button></div>';
  }
  function setCatPills(c) { tabCat = c; var b = $('tab-cat'); if (b) Array.prototype.forEach.call(b.children, function (x) { var on = x.getAttribute('data-c') === c; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); }
  function loadTab() {
    if (!$('tab')) return;
    api('/api/tab').then(function (j) {
      var items = j.items || [], mine = tabTokens();
      tabItems = items;
      var back = function (it) { return /^Paid back/.test(it.what); };
      var hasUsd = items.some(function (it) { return it.currency !== 'CAD'; });
      var R = window.OETabMath.compute(items, { group: GROUP, simplify: tabSimple, into: tabCad && hasUsd ? 'CAD' : null });
      tabR = R;
      var plan = R.plan, totals = R.curs.filter(function (c) { return R.total[c]; }).map(function (c) { return money(R.total[c], c); });
      var amts = function (o, sign) { return R.curs.filter(function (c) { return sign * ((o || {})[c] || 0) > 0.004; }).map(function (c) { return money(sign * o[c], c); }); };
      var fmtO = function (o) { var a = R.curs.filter(function (c) { return (o || {})[c]; }).map(function (c) { return money(o[c], c); }); return a.length ? a.join(' + ') : '$0'; };
      var spentN = R.count;
      var COL = ['#D8E2DC', '#E6C6D6', '#DCE2BE', '#F8ECEA', '#E8E3D9'];
      var people = R.people.map(function (n, k) {
        var up = amts(R.net[n], 1), down = amts(R.net[n], -1);
        return { n: n, k: k, up: up, down: down, paid: fmtO(R.paid[n]), share: fmtO(R.share[n]), rank: up.length ? 0 : down.length ? 1 : 2 };
      }).sort(function (a, b) { return a.rank - b.rank; });
      tabPeople = people.map(function (p) { return { name: p.n, up: p.up, down: p.down, paid: p.paid, share: p.share }; });
      var plans = {}; plan.forEach(function (p, k) { p.k = k; (plans[p.from] = plans[p.from] || []).push(p); });
      tabPlan = plan;
      // The main thing everyone needs: who sends how much to whom.
      var order = GROUP.concat(R.people.filter(function (n) { return GROUP.indexOf(n) < 0; }));
      var senders = order.filter(function (n) { return plans[n]; }), idle = order.filter(function (n) { return !plans[n]; });
      var sendsHtml = '<div class="tb-send"><p class="mono cap">Who sends what</p>' + (plan.length ?
        senders.map(function (n) { return '<div class="tb-sr"><b class="tb-sn">' + esc(n) + ' sends</b>' + plans[n].map(function (t) { return '<div class="tb-sl"><span>' + esc(t.to) + '</span><b>' + esc(money(t.amount, t.cur)) + '</b><button type="button" data-paid="' + t.k + '">Mark paid</button></div>'; }).join('') + '</div>'; }).join('') +
        (idle.length ? '<p class="tb-none">Nothing to send: ' + esc(idle.join(', ')) + '.</p>' : '')
        : '<p class="tb-none">Everyone’s square. Nothing to send.</p>') + '</div>';
      $('tab-balances').innerHTML = !items.length ? '<p class="mono cap">Nothing on the tab yet.</p>' :
        '<div class="tb-sum"><span class="mono cap">Total spent</span><p class="tb-total">' + (totals.length ? totals.map(esc).join('<i> + </i>') : '$0') + '</p><span class="cap">' + spentN + (spentN === 1 ? ' expense' : ' expenses') + ' · split between ' + tabNames.length + '</span><button type="button" class="tb-dl" id="tab-dl">Download summary</button><a class="tb-dl" href="/report?cad=' + (tabCad ? 1 : 0) + '&simple=' + (tabSimple ? 1 : 0) + '">Full report</a></div>' +
        '<div class="tb-seg" role="tablist"><button type="button" role="tab" data-v="people"' + (tabView === 'people' ? ' class="on" aria-selected="true"' : '') + '>Balances</button><button type="button" role="tab" data-v="exp"' + (tabView === 'exp' ? ' class="on" aria-selected="true"' : '') + '>Expenses</button><button type="button" role="tab" data-v="cat"' + (tabView === 'cat' ? ' class="on" aria-selected="true"' : '') + '>Breakdown</button></div>' +
        (tabView === 'cat' ? breakdown(items) : '') +
        '<div class="tb-people"' + (tabView === 'people' ? '' : ' hidden') + '>' + sendsHtml +
        '<label class="tb-sw"><span><b>Simplify debts</b><i>' + (tabSimple ? 'Fewest payments: money can pass through someone.' : 'Everyone pays back the person who paid for them.') + '</i></span><input type="checkbox" id="tab-simple"' + (tabSimple ? ' checked' : '') + '><em></em></label>' +
        (hasUsd ? '<label class="tb-sw"><span><b>Settle everything in CAD</b><i>' + (tabCad ? 'USD converted at US$1 = CA$' + window.OETabMath.RATE + ', so it’s one payment.' : 'USD and CAD settle separately.') + '</i></span><input type="checkbox" id="tab-cad"' + (tabCad ? ' checked' : '') + '><em></em></label>' : '') + '<details class="tb-more"><summary>Show the math for each person</summary><p class="tb-note">The amount on the right is each person’s total for the trip: what they paid minus their share. Simplify debts only changes who sends money to whom, not these totals.</p>' + people.map(function (p) {
          var g = p.up.map(function (a) { return '<b class="g">' + esc(a) + '</b>'; }).join(''), o = p.down.map(function (a) { return '<b class="o">' + esc(a) + '</b>'; }).join('');
          var amounts = (g ? '<span class="mono cap">Gets back in total</span>' + g : '') + (o ? '<span class="mono cap">Owes in total</span>' + o : '') + (!g && !o ? '<span class="mono cap">All square</span>' : '');
          var pays = (plans[p.n] || []).map(function (t) { return '<span class="tb-pay">Pays ' + esc(t.to) + ' ' + esc(money(t.amount, t.cur)) + '</span>'; }).join('') +
            window.OETabMath.getsFor(plan, p.n).map(function (t) { return '<span class="tb-get">Gets ' + esc(money(t.amount, t.cur)) + ' from ' + esc(t.from) + '</span>'; }).join('') +
            window.OETabMath.sumLine(plan, p.n, money).map(function (l) { return '<span class="tb-net">' + esc(l) + '</span>'; }).join('');
          return '<div class="tb-p' + (p.up.length ? ' up' : p.down.length ? ' down' : ' sq') + '"><span class="tb-av" style="background:' + COL[p.k % COL.length] + '">' + esc(p.n.charAt(0)) + '</span>' +
            '<div class="tb-n"><b>' + esc(p.n) + '</b><span class="tb-ps">Paid ' + esc(p.paid) + ' · Their share ' + esc(p.share) + '</span>' + (pays || '') + '</div><div class="tb-a">' + amounts + '</div></div>';
        }).join('') + '</details></div>';
      $('tab-list').hidden = tabView !== 'exp';
      $('tab-list').innerHTML = items.length ? items.slice().reverse().map(function (it) {
        var ppl = window.OETabMath.splitOf(it, GROUP), c = curOf(it);
        var sub = back(it) ? first(it.paidBy) + ' paid ' + ppl[0] + ' back' : first(it.paidBy) + ' paid · ' + (it.split && it.split.length ? ppl.join(', ') : 'everyone') + ' · ' + window.OETabMath.eachText(it, GROUP, money);
        return '<div class="tb-e"><div><b>' + esc(back(it) ? 'Settled up' : it.what) + '</b><span class="cap">' + esc(sub) + '</span></div><div class="tb-ea"><b>' + esc(money(it.amount, c)) + '</b>' + ('<span class="tb-acts">' + (back(it) ? '' : '<button type="button" data-edit="' + esc(it.id) + '">Edit</button>') + '<button type="button" data-del="' + esc(it.id) + '">Remove</button></span>') + '</div></div>';
      }).join('') : '';
    }).catch(function () {});
  }
  function tabSetup() {
    var f = $('tab-form'); if (!f) return;
    $('tab-cur').addEventListener('click', function (e) {
      var c = e.target.getAttribute && e.target.getAttribute('data-c'); if (!c) return; tabCur = c;
      Array.prototype.forEach.call($('tab-cur').children, function (b) { var on = b.getAttribute('data-c') === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    });
    $('tab-payer').addEventListener('click', function (e) {
      var n = e.target.getAttribute && e.target.getAttribute('data-p'); if (!n) return; f.paidBy.value = n; renderSplit();
    });
    $('tab-split').addEventListener('click', function (e) {
      if (e.target.getAttribute && e.target.getAttribute('data-all')) { tabSplit = tabSplit.length === tabNames.length ? [] : tabNames.slice(); renderSplit(); return; }
      var n = e.target.getAttribute && e.target.getAttribute('data-n'); if (!n) return;
      tabSplit = tabSplit.indexOf(n) > -1 ? tabSplit.filter(function (x) { return x !== n; }) : tabSplit.concat(n);
      renderSplit();
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var body = { what: f.what.value, category: tabCat, amount: parseFloat(f.amount.value), currency: tabCur, paidBy: first(f.paidBy.value), split: tabSplit.length === tabNames.length ? [] : tabSplit.slice() };
      if (!body.paidBy) { $('tab-msg').textContent = 'Pick who paid.'; return; }
      if (!tabSplit.length) { $('tab-msg').textContent = 'Pick who it’s split between.'; return; }
      var editing = tabEdit;
      if (editing) { body.id = editing; body.token = tabTokens()[editing]; }
      fetch('/api/tab', { method: editing ? 'PUT' : 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Try again'); return j; }); })
        .then(function (j) { saveToken(j.id, j.token); resetForm(); $('tab-msg').textContent = editing ? 'Saved.' : 'Added.'; loadTab(); })
        .catch(function (err) { $('tab-msg').textContent = err.message; });
    });
    $('tab-cat').innerHTML = CATS.map(function (c) { return '<button type="button" class="pill" data-c="' + esc(c) + '" aria-pressed="false">' + esc(c) + '</button>'; }).join(''); setCatPills('Other');
    $('tab-cat').addEventListener('click', function (e) { var c = e.target.getAttribute && e.target.getAttribute('data-c'); if (!c) return; tabCatTouched = true; setCatPills(c); });
    f.what.addEventListener('input', function () { if (!tabCatTouched) setCatPills(guessCat(f.what.value)); });
    $('tab-balances').addEventListener('change', function (e) { if (e.target.id === 'tab-cad') { tabCad = e.target.checked; try { localStorage.setItem('oe-cad', tabCad ? '1' : '0'); } catch (x) {} loadTab(); return; } if (e.target.id !== 'tab-simple') return; tabSimple = e.target.checked; try { localStorage.setItem('oe-simplify', tabSimple ? '1' : '0'); } catch (x) {} loadTab(); });
    $('tab-balances').addEventListener('click', function (e) {
      if (e.target.id === 'tab-dl') {
        if (!window.OETabSummary) return; var bt = e.target; bt.textContent = 'Making it…';
        window.OETabSummary.share(summaryData(tabItems, tabPlan)).then(function () { bt.textContent = 'Download summary'; }).catch(function () { bt.textContent = 'Try again'; }); return;
      }
      if (e.target.id === 'tab-copy') { (navigator.clipboard ? navigator.clipboard.writeText(tabTxt) : Promise.reject()).then(function () { e.target.textContent = 'Copied'; }).catch(function () { e.target.textContent = 'Couldn’t copy'; }); return; }
      var v = e.target.getAttribute && e.target.getAttribute('data-v');
      if (v) { tabView = v; loadTab(); return; }
      var k = e.target.getAttribute && e.target.getAttribute('data-paid'); if (k == null) return;
      var t = tabPlan[+k]; if (!t) return;
      e.target.disabled = true; e.target.textContent = 'Saving…';
      fetch('/api/tab', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ what: 'Paid back', amount: Math.round(t.amount * 100) / 100, currency: t.cur, paidBy: t.from, split: [t.to] }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Try again'); return j; }); })
        .then(function (j) { saveToken(j.id, j.token); loadTab(); })
        .catch(function (err) { e.target.disabled = false; e.target.textContent = err.message; });
    });
    function setCur(c) { tabCur = c; Array.prototype.forEach.call($('tab-cur').children, function (b) { var on = b.getAttribute('data-c') === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
    function resetForm() {
      tabEdit = null; f.what.value = ''; f.amount.value = ''; f.paidBy.value = ''; tabSplit = []; setCur('USD'); tabCatTouched = false; setCatPills('Other'); renderSplit();
      f.querySelector('button[type=submit]').textContent = 'Add it'; var c = $('tab-cancel'); if (c) c.remove();
      f.querySelector('.lbl.ip').textContent = 'Add to the tab';
    }
    $('tab-list').addEventListener('click', function (e) {
      var eid = e.target.getAttribute && e.target.getAttribute('data-edit');
      if (eid) {
        var it = tabItems.filter(function (x) { return x.id === eid; })[0]; if (!it) return;
        tabEdit = eid; f.what.value = it.what; f.amount.value = it.amount; f.paidBy.value = first(it.paidBy); setCur(curOf(it)); tabCatTouched = true; setCatPills(catOf(it));
        tabSplit = it.split && it.split.length ? uniq(it.split) : tabNames.slice(); renderSplit();
        f.querySelector('.lbl.ip').textContent = 'Edit expense'; f.querySelector('button[type=submit]').textContent = 'Save changes';
        if (!$('tab-cancel')) { var c = document.createElement('button'); c.type = 'button'; c.id = 'tab-cancel'; c.className = 'tb-cancel'; c.textContent = 'Cancel'; c.onclick = function () { resetForm(); $('tab-msg').textContent = ''; }; f.querySelector('button[type=submit]').before(c); }
        $('tab-msg').textContent = ''; f.scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
      }
      var id = e.target.getAttribute && e.target.getAttribute('data-del'); if (!id) return;
      fetch('/api/tab', { method: 'DELETE', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, token: tabTokens()[id] }) }).then(loadTab);
    });
  }

  // Song requests: saved and emailed to the host by /api/songs.
  function songForm() {
    var f = document.getElementById('song-form'); if (!f) return;
    var msg = document.getElementById('sr-msg'), btn = document.getElementById('sr-send');
    try { var who = JSON.parse(localStorage.getItem('oe-app-name') || 'null'); if (who && !f.name.value) f.name.value = who; } catch (e) {}
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var body = { name: f.name.value.trim(), song: f.song.value.trim(), artist: f.artist.value.trim(), moment: f.moment.value, website: f.website.value };
      if (!body.name || !body.song) { msg.textContent = 'Add your name and the song.'; return; }
      btn.disabled = true; btn.textContent = 'Sending…'; msg.textContent = '';
      fetch('/api/songs', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Couldn’t send that. Try again.'); return j; }); })
        .then(function () { msg.textContent = 'Sent. “' + body.song + '” is on the list.'; loadSongReqs(); f.song.value = ''; f.artist.value = ''; f.moment.value = 'Anytime'; })
        .catch(function (err) { msg.textContent = err.message; })
        .then(function () { btn.disabled = false; btn.textContent = 'Send request'; });
    });
  }
  function rsvpData() { api('/api/rsvps').then(function (d) { board(d); songs(d); tabNames = GROUP.slice(); renderSplit(); }).catch(function () {}); }

  document.addEventListener('DOMContentLoaded', function () {
    countdown(); liveItinerary(); config(); kit(); house(); dock(); tabSetup(); rsvpData(); loadTab(); songForm(); loadSongReqs();
    document.addEventListener('oe-rsvp-saved', rsvpData);
    setInterval(function () { if (!document.hidden) { countdown(); rsvpData(); } }, 60000);
  });
})();
