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
  var tabNames = [], tabSplit = null;
  // USD or CAD per item; each currency settles on its own.
  var tabCur = 'USD';
  function money(n, cur) { return (cur === 'CAD' ? 'CA$' : '$') + (Math.round(n * 100) / 100).toFixed(2); }
  function curOf(it) { return it.currency === 'CAD' ? 'CAD' : 'USD'; }
  // Everyone is counted by first name, once, so "Sayo" and "Sayo Osonaike" are the same person.
  var GROUP = ['Ilelosa', 'Sayo', 'Simi', 'Chiara', 'Nicole'];
  function first(n) { n = String(n || '').trim().split(/\s+/)[0]; return n ? n.charAt(0).toUpperCase() + n.slice(1) : ''; }
  function uniq(a) { var seen = {}, out = []; a.forEach(function (n) { n = first(n); if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; out.push(n); } }); return out; }
  function tabTokens() { try { return JSON.parse(localStorage.getItem('oe-tab') || '{}'); } catch (e) { return {}; } }
  function saveToken(id, t) { try { var o = tabTokens(); o[id] = t; localStorage.setItem('oe-tab', JSON.stringify(o)); } catch (e) {} }
  function settle(items) {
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
    $('tab-names').innerHTML = tabNames.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
  }
  function loadTab() {
    if (!$('tab')) return;
    api('/api/tab').then(function (j) {
      var items = j.items || [], mine = tabTokens();
      var plan = [], totals = [];
      ['USD', 'CAD'].forEach(function (c) {
        var its = items.filter(function (it) { return curOf(it) === c; }); if (!its.length) return;
        settle(its).forEach(function (p) { p.cur = c; plan.push(p); });
        totals.push(money(its.reduce(function (a, it) { return a + it.amount; }, 0), c));
      });
      // each person's net position, per currency
      var net = {};
      ['USD', 'CAD'].forEach(function (c) {
        items.filter(function (it) { return curOf(it) === c; }).forEach(function (it) {
          var ppl = uniq(it.split && it.split.length ? it.split : tabNames); if (!ppl.length) return;
          var payer = first(it.paidBy), share = it.amount / ppl.length;
          net[payer] = net[payer] || {}; net[payer][c] = (net[payer][c] || 0) + it.amount;
          ppl.forEach(function (n) { net[n] = net[n] || {}; net[n][c] = (net[n][c] || 0) - share; });
        });
      });
      var fmt = function (o, sign) { return ['USD', 'CAD'].filter(function (c) { return sign * (o[c] || 0) > 0.009; }).map(function (c) { return money(sign * o[c], c); }).join(' + '); };
      var back = Object.keys(net).filter(function (n) { return fmt(net[n], 1); }), owe = Object.keys(net).filter(function (n) { return fmt(net[n], -1); });
      var row = function (l, r) { return '<p><span>' + l + '</span><span class="mono cap">' + r + '</span></p>'; };
      $('tab-balances').innerHTML = !items.length ? '<p class="mono cap">Nothing on the tab yet.</p>' :
        row('<b>Total on the tab</b>', totals.join(' + ')) +
        (back.length ? '<p class="mono cap tab-h">Gets back</p>' + back.map(function (n) { return row(esc(n), fmt(net[n], 1)); }).join('') : '') +
        (owe.length ? '<p class="mono cap tab-h">Owes</p>' + owe.map(function (n) { return row(esc(n), fmt(net[n], -1)); }).join('') : '') +
        (plan.length ? '<p class="mono cap tab-h">To settle up</p>' + plan.map(function (p) { return row(esc(p.from) + ' pays ' + esc(p.to), money(p.amount, p.cur)); }).join('') : '<p class="mono cap">All square.</p>');
      $('tab-list').innerHTML = items.length ? '<p class="mono cap" style="margin-bottom: 6px">' + items.length + ' items · ' + totals.join(' + ') + ' total</p>' + items.map(function (it) {
        return '<div class="tab-row"><span>' + esc(it.what) + '</span><span class="mono cap">' + money(it.amount, curOf(it)) + '</span><span class="cap">Paid by ' + esc(first(it.paidBy)) + '</span><span class="cap">Split: ' + esc(it.split && it.split.length ? uniq(it.split).join(', ') : 'everyone') + '</span>' + (mine[it.id] ? '<button type="button" data-del="' + esc(it.id) + '">Remove</button>' : '<span></span>') + '</div>';
      }).join('') : '';
    }).catch(function () {});
  }
  function tabSetup() {
    var f = $('tab-form'); if (!f) return;
    $('tab-cur').addEventListener('click', function (e) {
      var c = e.target.getAttribute && e.target.getAttribute('data-c'); if (!c) return; tabCur = c;
      Array.prototype.forEach.call($('tab-cur').children, function (b) { var on = b.getAttribute('data-c') === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    });
    $('tab-split').addEventListener('click', function (e) {
      if (e.target.getAttribute && e.target.getAttribute('data-all')) { tabSplit = tabSplit.length === tabNames.length ? [] : tabNames.slice(); renderSplit(); return; }
      var n = e.target.getAttribute && e.target.getAttribute('data-n'); if (!n) return;
      tabSplit = tabSplit.indexOf(n) > -1 ? tabSplit.filter(function (x) { return x !== n; }) : tabSplit.concat(n);
      renderSplit();
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var body = { what: f.what.value, amount: parseFloat(f.amount.value), currency: tabCur, paidBy: first(f.paidBy.value), split: tabSplit.length === tabNames.length ? [] : tabSplit.slice() };
      if (!tabSplit.length) { $('tab-msg').textContent = 'Pick at least one person.'; return; }
      fetch('/api/tab', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Try again'); return j; }); })
        .then(function (j) { saveToken(j.id, j.token); f.what.value = ''; f.amount.value = ''; $('tab-msg').textContent = 'Added.'; tabSplit = []; renderSplit(); loadTab(); })
        .catch(function (err) { $('tab-msg').textContent = err.message; });
    });
    $('tab-list').addEventListener('click', function (e) {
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
