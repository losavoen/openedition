// The final tab as one image for the group chat. Shared by the site and the app.
// OETabSummary.share({ totals, per, n, plan: [{ from, to, amount }], cats: [{ name, amount, pct }] })
(function () {
  var W = 1080, PAD = 84, INK = '#1C1C1A', MUTED = '#6E6A64', CREAM = '#F4F1EA', ROSE = '#E6C6D6', LINE = 'rgba(28,28,26,0.14)';
  var SANS = "'Aspekta', 'Helvetica Neue', Arial, sans-serif";

  function draw(d) {
    var rows = d.plan.length, cats = d.cats.length;
    var H = Math.max(1350, 760 + Math.max(rows, 1) * 74 + cats * 70 + 160);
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
    x.fillStyle = 'rgba(244,241,234,0.65)'; x.font = '400 28px ' + SANS; x.fillText(d.per.join(' + ') + ' each · split between ' + d.n, PAD + 40, y + 205);
    y += cardH + 80;

    // who pays who
    x.fillStyle = INK; x.font = '400 40px ' + SANS; x.fillText('Settle up', PAD, y); y += 24;
    if (!rows) { y += 50; x.fillStyle = MUTED; x.font = '400 30px ' + SANS; x.fillText('All square.', PAD, y); y += 30; }
    d.plan.forEach(function (p) {
      y += 74; rule(x, y - 52);
      x.fillStyle = INK; x.font = '400 32px ' + SANS; x.fillText(p.from + '  →  ' + p.to, PAD, y);
      x.textAlign = 'right'; x.fillText(p.amount, W - PAD, y); x.textAlign = 'left';
    });
    rule(x, y + 22); y += 110;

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
    x.fillStyle = MUTED; x.font = '400 24px ' + SANS; x.fillText('openedition.vercel.app', PAD, H - PAD + 20);
    return c;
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
