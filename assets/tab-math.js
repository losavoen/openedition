// The tab's math, in one place for the site, the app and the summary image.
// Everyone is matched to one of the group by first name, ignoring case ("sayo", "Sayo Osonaike" -> "Sayo").
// An expense with no split is shared by the whole group. "Paid back" items are repayments: they move
// money between two people and count toward balances, but not toward spending.
(function (root) {
  var GROUP = ['Ilelosa', 'Sayo', 'Simi', 'Chiara', 'Nicole'];
  var CURS = ['USD', 'CAD'];
  // Fixed rate for settling everything in one currency: US$1 = CA$1.4469.
  var RATE = 1.4469;
  // Turn every item into one currency (opts.into) so people can pay in one go.
  function convert(items, into, rate) {
    if (!into) return items;
    rate = rate || RATE;
    return items.map(function (it) {
      var c = curOf(it); if (c === into) return it;
      var o = {}; for (var k in it) o[k] = it[k];
      o.amount = into === 'CAD' ? (Number(it.amount) || 0) * rate : (Number(it.amount) || 0) / rate;
      o.currency = into; return o;
    });
  }
  var cents = function (n) { return Math.round(n * 100) / 100; };

  function canon(name, group) {
    var f = String(name || '').trim().split(/\s+/)[0];
    if (!f) return '';
    var hit = (group || GROUP).filter(function (g) { return g.toLowerCase() === f.toLowerCase(); })[0];
    return hit || f.charAt(0).toUpperCase() + f.slice(1).toLowerCase();
  }
  function curOf(it) { return it.currency === 'CAD' ? 'CAD' : 'USD'; }
  function isRepay(it) { return /^Paid back/.test(it.what || ''); }
  function splitOf(it, group) {
    var seen = {}, out = [];
    (it.split && it.split.length ? it.split : group).forEach(function (n) { n = canon(n, group); if (n && !seen[n]) { seen[n] = 1; out.push(n); } });
    return out;
  }

  // Split an item into whole-cent shares that add up exactly to its amount (leftover cents go to the first names).
  function shares(it, group) {
    var to = splitOf(it, group), total = Math.round((Number(it.amount) || 0) * 100), n = to.length;
    if (!n) return [];
    var base = Math.floor(total / n), extra = total - base * n;
    return to.map(function (name, i) { return { n: name, c: base + (i < extra ? 1 : 0) }; });
  }
  function compute(items, opts) {
    opts = opts || {};
    items = convert(items || [], opts.into, opts.rate);
    var group = opts.group || GROUP;
    var people = group.slice();
    var add = function (n) { if (n && people.indexOf(n) < 0) people.push(n); };
    var R = { people: people, curs: [], total: {}, paid: {}, share: {}, sent: {}, got: {}, net: {}, plan: [], count: 0 };
    var bump = function (o, n, c, v) { o[n] = o[n] || {}; o[n][c] = (o[n][c] || 0) + v; };
    items.forEach(function (it) {
      var c = curOf(it), amt = Number(it.amount) || 0, payer = canon(it.paidBy, group), to = splitOf(it, group);
      if (!payer || !to.length || !(amt > 0)) return;
      add(payer); to.forEach(add);
      if (R.curs.indexOf(c) < 0) R.curs.push(c);
      amt = Math.round(amt * 100);
      if (isRepay(it)) { bump(R.sent, payer, c, amt); bump(R.got, to[0], c, amt); return; }
      R.count++;
      R.total[c] = (R.total[c] || 0) + amt;
      bump(R.paid, payer, c, amt);
      shares(it, group).forEach(function (x) { bump(R.share, x.n, c, x.c); });
    });
    R.curs.sort(function (a, b) { return CURS.indexOf(a) - CURS.indexOf(b); });
    var toD = function (o) { Object.keys(o).forEach(function (n) { if (typeof o[n] === 'number') o[n] = o[n] / 100; else Object.keys(o[n]).forEach(function (c) { o[n][c] = o[n][c] / 100; }); }); };
    [R.total, R.paid, R.share, R.sent, R.got].forEach(toD);
    // net > 0: gets money back; net < 0: owes
    people.forEach(function (n) {
      R.net[n] = {};
      R.curs.forEach(function (c) {
        var v = ((R.paid[n] || {})[c] || 0) - ((R.share[n] || {})[c] || 0) + ((R.sent[n] || {})[c] || 0) - ((R.got[n] || {})[c] || 0);
        R.net[n][c] = Math.abs(v) < 0.005 ? 0 : v;
      });
    });
    R.curs.forEach(function (c) {
      (opts.simplify === false ? direct(items, group, c) : fewest(R.net, people, c)).forEach(function (t) { t.cur = c; R.plan.push(t); });
    });
    return R;
  }

  // Fewest payments: biggest debtor pays biggest creditor, repeat.
  function fewest(net, people, c) {
    var cr = [], dr = [], out = [];
    people.forEach(function (n) { var v = cents(net[n][c] || 0); if (v > 0.005) cr.push({ n: n, v: v }); else if (v < -0.005) dr.push({ n: n, v: -v }); });
    cr.sort(function (a, b) { return b.v - a.v; }); dr.sort(function (a, b) { return b.v - a.v; });
    var i = 0, j = 0;
    while (i < dr.length && j < cr.length) {
      var m = cents(Math.min(dr[i].v, cr[j].v));
      if (m > 0.005) out.push({ from: dr[i].n, to: cr[j].n, amount: m });
      dr[i].v = cents(dr[i].v - m); cr[j].v = cents(cr[j].v - m);
      if (dr[i].v <= 0.005) i++;
      if (cr[j].v <= 0.005) j++;
    }
    return out;
  }
  // Direct: everyone pays back the person who paid for them; two-way debts between a pair cancel out.
  function direct(items, group, c) {
    var d = {}, out = [], done = {};
    items.forEach(function (it) {
      if (curOf(it) !== c) return;
      var amt = Number(it.amount) || 0, payer = canon(it.paidBy, group), to = splitOf(it, group);
      if (!payer || !to.length || !(amt > 0)) return;
      if (isRepay(it)) { d[payer + '>' + to[0]] = (d[payer + '>' + to[0]] || 0) - Math.round(amt * 100); return; }
      shares(it, group).forEach(function (x) { if (x.n !== payer) d[x.n + '>' + payer] = (d[x.n + '>' + payer] || 0) + x.c; });
    });
    Object.keys(d).forEach(function (k) {
      if (done[k]) return;
      var ab = k.split('>'), back = ab[1] + '>' + ab[0], v = (d[k] - (d[back] || 0)) / 100; done[k] = done[back] = 1;
      if (v > 0.005) out.push({ from: ab[0], to: ab[1], amount: v });
      else if (v < -0.005) out.push({ from: ab[1], to: ab[0], amount: -v });
    });
    return out;
  }

  // Who someone receives from in the plan, and the plain-words sum when they both pay and receive.
  function getsFor(plan, name) { return plan.filter(function (t) { return t.to === name; }); }
  function sumLine(plan, name, money) {
    var out = [];
    CURS.forEach(function (c) {
      var p = 0, g = 0, np = 0, ng = 0;
      plan.forEach(function (t) { if (t.cur !== c) return; if (t.from === name) { p += t.amount; np++; } if (t.to === name) { g += t.amount; ng++; } });
      if (!np || !ng) return;
      var n = cents(p - g);
      out.push('Pays ' + money(cents(p), c) + ' − gets ' + money(cents(g), c) + ' = ' + (n > 0.005 ? 'owes ' + money(n, c) : n < -0.005 ? 'gets back ' + money(-n, c) : 'all square'));
    });
    return out;
  }
  // "$12.73 each", or "$18.42–$18.43 each" when the cents don't divide evenly.
  function eachText(it, group, money) {
    var sh = shares(it, group || GROUP); if (!sh.length) return '';
    var lo = sh[sh.length - 1].c, hi = sh[0].c, c = curOf(it);
    if (sh.length === 1) return money(hi / 100, c) + ', all theirs';
    return (lo === hi ? money(lo / 100, c) : money(lo / 100, c) + '–' + money(hi / 100, c)) + ' each';
  }
  root.OETabMath = { eachText: eachText, shares: shares, RATE: RATE, getsFor: getsFor, sumLine: sumLine, convert: convert, GROUP: GROUP, canon: canon, compute: compute, splitOf: splitOf, curOf: curOf, isRepay: isRepay, cents: cents };
})(typeof window !== 'undefined' ? window : globalThis);
