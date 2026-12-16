// The final tab as one image for the group chat. Shared by the site and the app.
// OETabSummary.share({ totals, per, n, plan: [{ from, to, amount }], people: [{ name, up: [..], down: [..] }], cats: [{ name, amount, pct }] })
(function () {
  var W = 1080, PAD = 84, INK = '#1C1C1A', MUTED = '#6E6A64', CREAM = '#F4F1EA', ROSE = '#E6C6D6', LINE = 'rgba(28,28,26,0.14)';
  var SANS = "'Aspekta', 'Helvetica Neue', Arial, sans-serif";

  function draw(d) {
    var cats = d.cats.length, ppl = d.people || [];
    var lines = d.plan.length + 2 * ppl.length + 2;
    var H = Math.max(1350, 760 + lines * 56 + ppl.length * 40 + cats * 70 + 200);
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.fillStyle = CREAM; x.fillRect(0, 0, W, H);
    x.textBaseline = 'alphabetic';
    var y = PAD + 70;

    x.fillStyle = INK; x.font = "88px 'Monsieur La Doulaise', cursive"; x.fillText('open edition', PAD - 4, y);
    x.fillStyle = MUTED; x.font = '400 26px ' + SANS; x.textAlign = 'right'; x.fillText('miami art week · december 4–7', W - PAD, y - 10); x.textAlign = 'left';
    y += 70;

    // total card
    var cardH = 250; round(x, PAD, y, W - PAD * 2, cardH, 28); x.fillStyle = INK; x.fill();
    x.fillStyle = 'rgba(244,241,234,0.65)'; x.font = '400 26px ' + SANS; x.fillText('The final tab', PAD + 40, y + 60);
    x.fillStyle = CREAM; x.font = '400 ' + fit(x, d.totals.join(' + '), 84, W - PAD * 2 - 80) + 'px ' + SANS; x.fillText(d.totals.join(' + '), PAD + 40, y + 150);
    x.fillStyle = 'rgba(244,241,234,0.65)'; x.font = '400 28px ' + SANS; x.fillText((d.per && d.per.length ? d.per.join(' + ') + ' each · ' : '') + 'split between ' + d.n, PAD + 40, y + 205);
    y += cardH + 80;

    // who sends how much to whom: the one thing everyone needs
    x.fillStyle = INK; x.font = '400 40px ' + SANS; x.fillText('Who sends what', PAD, y); y += 30;
    var names = ppl.map(function (p) { return p.name; });
    d.plan.forEach(function (t) { if (names.indexOf(t.from) < 0) names.push(t.from); if (names.indexOf(t.to) < 0) names.push(t.to); });
    var senders = names.filter(function (n) { return d.plan.some(function (t) { return t.from === n; }); }), idle = names.filter(function (n) { return senders.indexOf(n) < 0; });
    if (!senders.length) { y += 70; x.fillStyle = MUTED; x.font = '400 30px ' + SANS; x.fillText('Everyone’s square. Nothing to send.', PAD, y); }
    senders.forEach(function (n) {
      y += 40; rule(x, y - 6); y += 58;
      x.fillStyle = INK; x.font = '400 36px ' + SANS; x.fillText(n + ' sends', PAD, y);
      d.plan.forEach(function (t) {
        if (t.from !== n) return;
        y += 54; x.fillStyle = INK; x.font = '400 30px ' + SANS; x.fillText(t.to, PAD + 28, y);
        x.textAlign = 'right'; x.fillStyle = '#9E4C76'; x.font = '550 30px ' + SANS; x.fillText(t.amount, W - PAD, y); x.textAlign = 'left';
      });
    });
    if (senders.length && idle.length) { y += 40; rule(x, y - 6); y += 54; x.fillStyle = MUTED; x.font = '400 28px ' + SANS; x.fillText('Nothing to send: ' + idle.join(', '), PAD, y); }
    rule(x, y + 30); y += 120;

    // where it went
    if (cats) {
      x.fillStyle = INK; x.font = '400 40px ' + SANS; x.fillText('Where it went', PAD, y); y += 20;
      d.cats.forEach(function (k) {
        y += 70;
        x.fillStyle = INK; x.font = '400 30px ' + SANS; x.fillText(k.name, PAD, y);
        x.textAlign = 'right'; x.fillText(k.amount, W - PAD, y); x.textAlign = 'left';
        round(x, PAD, y + 16, W - PAD * 2, 8, 4); x.fillStyle = 'rgba(28,28,26,0.08)'; x.fill();
        round(x, PAD, y + 16, Math.max(10, (W - PAD * 2) * (k.pct || 0) / 100), 8, 4); x.fillStyle = ROSE; x.fill();
      });
      y += 60;
    }
    // footer, then trim the canvas to what was drawn
    y += 40; x.fillStyle = MUTED; x.font = '400 24px ' + SANS; x.fillText('openedition.vercel.app', PAD, y);
    var out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + PAD);
    out.getContext('2d').drawImage(c, 0, 0);
    return out;
  }
  function rule(x, y) { x.fillStyle = LINE; x.fillRect(PAD, y, W - PAD * 2, 2); }
  function round(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
  function fit(x, s, size, max) { while (size > 40) { x.font = '400 ' + size + 'px ' + SANS; if (x.measureText(s).width <= max) break; size -= 4; } return size; }

  function share(d) {
    var ready = document.fonts && document.fonts.load ? Promise.all([document.fonts.load("88px 'Monsieur La Doulaise'"), document.fonts.load("400 30px 'Aspekta'")]).catch(function () {}) : Promise.resolve();
    return ready.then(function () {
      var c = draw(d);
      return new Promise(function (res) { c.toBlob(res, 'image/png'); });
    }).then(function (blob) {
      var file = new File([blob], 'open-edition-final-tab.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: 'Open Edition · the final tab' }).catch(function () {});
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });
  }
  window.OETabSummary = { share: share, draw: draw };
})();
