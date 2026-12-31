// First page of the PDF report: the numbers, two charts and the best and worst symbols.
// Classic script, loaded after app.js. exportPDF() draws it before the table of trades.
// reportSummary() is pure and tested in tests/report-page-tests.mjs.

// Fees of the sells made in the period only; a trade can be sold in parts over several periods.
function reportFees(R) {
  var inRange = function (d) { return !!d && (!R.sel.from || d >= R.sel.from) && (!R.sel.to || d <= R.sel.to); };
  return R.rows.reduce(function (sum, r) {
    var t = r.t, parts = 0;
    calcPositionState(t);
    (t.partial_closes || []).forEach(function (pc) {
      var basis = pc.basis != null ? pc.basis : (pc._ledgerBasis != null ? pc._ledgerBasis : calcAvgPrice(t));
      var fee = calcFeesAmt(pc.fees, pc.fees_mode, (pc.price - basis) * pc.qty * (t.direction === 'Short' ? -1 : 1));
      parts += fee;
      if (inRange(pc.date || t.exit_date || t.entry_date)) sum += fee;
    });
    return sum + (r.closedHere ? Math.max(0, calcTradeFees(t) - parts) : 0);
  }, 0);
}

function reportSummary(R) {
  var ev = [], from = R.sel.from, to = R.sel.to;
  R.rows.forEach(function (r) {
    tradeRealizedEvents(r.t).forEach(function (e) { if (e.d && (!from || e.d >= from) && (!to || e.d <= to)) ev.push(e); });
  });
  ev.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  var ms = function (d) { return Date.parse(d + 'T12:00:00Z'); }, DAY = 86400000;
  // One point per day. The line starts at 0 when the period starts, or the day before the first sell.
  var first = ev[0].d, last = ev[ev.length - 1].d, now = today(), run = 0, line = [];
  var end = to && to < now ? to : now; if (end < last) end = last;
  line.push({ t: from && from < first ? ms(from) : ms(first) - DAY, v: 0 });
  ev.forEach(function (e) {
    run += e.pnl;
    var p = line[line.length - 1];
    if (line.length > 1 && p.t === ms(e.d)) p.v = run; else line.push({ t: ms(e.d), v: run });
  });
  if (ms(end) > line[line.length - 1].t) line.push({ t: ms(end), v: run });

  // Months from the first sell to the last; whole years when that is more than two years of bars.
  var y = +first.slice(0, 4), m = +first.slice(5, 7), y1 = +last.slice(0, 4), m1 = +last.slice(5, 7), bars = [], byYear = (y1 - y) * 12 + m1 - m + 1 > 24, at = {};
  while (y < y1 || (y === y1 && (byYear || m <= m1))) {
    var key = byYear ? String(y) : y + '-' + (m < 10 ? '0' : '') + m;
    at[key] = bars.length; bars.push({ key: key, v: 0 });
    if (byYear || m === 12) { y++; m = 1; } else m++;
  }
  ev.forEach(function (e) { bars[at[e.d.slice(0, byYear ? 4 : 7)]].v += e.pnl; });

  var by = {}, order = [];
  R.rows.forEach(function (r) {
    var k = String(r.t.ticker || '').toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(by, k)) { by[k] = { name: k, n: 0, won: 0, pnl: 0 }; order.push(by[k]); }
    by[k].n++; by[k].pnl += r.pnl; if (r.pnl > 0.005) by[k].won++;
  });
  order.sort(function (a, b) { return b.pnl - a.pnl; });
  var closed = R.rows.filter(function (r) { return r.closedHere; }).map(function (r) { return calcPnl(r.t); });
  var wins = closed.filter(function (v) { return v > 0.005; }), losses = closed.filter(function (v) { return v < -0.005; });
  var avg = function (a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : null; };
  return { line: line, bars: bars, byYear: byYear, fees: reportFees(R), wins: wins.length, losses: losses.length, avgWin: avg(wins), avgLoss: avg(losses),
    best: order.filter(function (s) { return s.pnl > 0.005; }).slice(0, 4),
    worst: order.filter(function (s) { return s.pnl < -0.005; }).reverse().slice(0, 4) };
}
// Round numbers for the scale: [lowest, highest, step].
function reportAxis(lo, hi) {
  lo = Math.min(0, lo); hi = Math.max(0, hi);
  if (hi - lo < 1) hi = lo + 1;
  var st = _niceStep(hi - lo);
  return [Math.floor(lo / st + 1e-9) * st, Math.ceil(hi / st - 1e-9) * st, st];
}

function drawReportSummary(doc, R, accName) {
  var S = reportSummary(R), cs = currSym();
  var GREEN = [0, 125, 85], RED = [196, 32, 62], INK = [20, 28, 48], MUTED = [95, 105, 125], LINE = [222, 227, 236], BLUE = [24, 95, 200];
  var num = function (v) { return Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: Math.abs(v) % 1 > 0.004 ? 2 : 0, maximumFractionDigits: 2 }); };
  var short = function (v) { var u = Math.abs(v); return u >= 1e9 ? num(u / 1e9) + 'B' : u >= 1e6 ? num(u / 1e6) + 'M' : num(u); };
  var signed = function (v) { return (v < -0.005 ? '-' : '+') + cs + num(v); };
  var tone = function (v) { return v < -0.005 ? RED : GREEN; };
  var text = function (s, x, y, size, color, bold, align, fit) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setTextColor(color[0], color[1], color[2]);
    doc.setFontSize(size);
    while (fit && size > 7 && doc.getTextWidth(String(s)) > fit) { size -= 0.5; doc.setFontSize(size); }
    doc.text(String(s), x, y, align ? { align: align } : undefined);
  };
  var sel = R.sel, period = sel.from && sel.to ? fmtDateLong(sel.from) + ' to ' + fmtDateLong(sel.to) : sel.from ? 'From ' + fmtDateLong(sel.from) : sel.to ? 'Up to ' + fmtDateLong(sel.to) : 'All time';
  text('Trading report', 14, 20, 20, INK, true);
  text(accName + '   |   ' + period + '   |   Made on ' + fmtDateLong(today()), 14, 27, 10, MUTED, false, '', 215);
  text(APP_NAME, 283, 20, 13, BLUE, true, 'right');

  [['Profit', signed(R.pnl), (R.pct === null ? '' : (R.pct >= 0 ? '+' : '') + R.pct.toFixed(1) + '% on shares sold'), tone(R.pnl)],
   ['Win rate', R.closed ? (R.wins / R.closed * 100).toFixed(1) + '%' : '-', R.closed ? plural(S.wins, 'win', 'wins') + ', ' + plural(S.losses, 'loss', 'losses') : 'No trade closed yet', INK],
   ['Average win', S.avgWin === null ? '-' : signed(S.avgWin), S.avgLoss === null ? 'No losing trade' : 'Average loss ' + signed(S.avgLoss), INK],
   ['Fees paid', cs + num(S.fees), 'Already taken out of the profit', INK]].forEach(function (c, i) {
    var w = 64.75, x = 14 + i * (w + 3.33);
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.setFillColor(248, 250, 253);
    doc.roundedRect(x, 34, w, 29, 2.5, 2.5, 'FD');
    text(c[0], x + 5, 41, 9, MUTED); text(c[1], x + 5, 51.5, 19, c[3], true, '', w - 10); text(c[2], x + 5, 58.5, 8.5, MUTED, false, '', w - 10);
  });

  // A titled chart area with its scale; returns value -> y.
  var frame = function (title, x, a) {
    var top = 80, h = 52, w = 130, lo = a[0], hi = a[1], Y = function (v) { return top + (hi - v) / (hi - lo) * h; };
    text(title, x, top - 5, 11.5, INK, true);
    for (var i = 0; i <= Math.round((hi - lo) / a[2]); i++) {
      var v = lo + i * a[2], zero = Math.abs(v) < a[2] / 1e6;
      doc.setLineWidth(0.2); if (zero) doc.setDrawColor(160, 170, 190); else doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
      doc.line(x + 15, Y(v), x + w, Y(v));
      text(zero ? '0' : (v < 0 ? '-' : '') + short(v), x + 13, Y(v) + 1.2, 7.5, MUTED, false, 'right', 13);
    }
    return Y;
  };
  var vals = S.line.map(function (p) { return p.v; }), Y1 = frame('Profit over time', 14, reportAxis(Math.min.apply(null, vals), Math.max.apply(null, vals)));
  var t0 = S.line[0].t, t1 = S.line[S.line.length - 1].t, X = function (t) { return 29 + (t - t0) / Math.max(t1 - t0, 1) * 115; };
  doc.setDrawColor(BLUE[0], BLUE[1], BLUE[2]); doc.setLineWidth(0.7);
  for (var i = 1; i < S.line.length; i++) doc.line(X(S.line[i - 1].t), Y1(S.line[i - 1].v), X(S.line[i].t), Y1(S.line[i].v));
  [0, 0.5, 1].forEach(function (f) {
    var t = t0 + (t1 - t0) * f; text(fmtDateLong(new Date(t).toISOString().slice(0, 10)), X(t), 137, 7.5, MUTED, false, f === 0 ? '' : f === 1 ? 'right' : 'center');
  });

  var bv = S.bars.map(function (b) { return b.v; }), Y2 = frame(S.byYear ? 'Profit by year' : 'Profit by month', 153, reportAxis(Math.min.apply(null, bv), Math.max.apply(null, bv)));
  var slot = 115 / S.bars.length, bw = Math.min(slot * 0.68, 12);
  S.bars.forEach(function (b, n) {
    var cx = 168 + slot * (n + 0.5), c = tone(b.v);
    if (Math.abs(b.v) > 0.005) { doc.setFillColor(c[0], c[1], c[2]); doc.rect(cx - bw / 2, Math.min(Y2(0), Y2(b.v)), bw, Math.abs(Y2(b.v) - Y2(0)), 'F'); }
    var mo = +b.key.slice(5, 7);
    text(S.byYear ? b.key : S.bars.length > 12 ? 'JFMAMJJASOND'.charAt(mo - 1) : fmtDateLong(b.key + '-01').slice(3, 6), cx, 137, S.byYear && S.bars.length > 12 ? 6 : 7.5, MUTED, false, 'center');
    if (!S.byYear && (n === 0 || mo === 1)) text(b.key.slice(0, 4), cx, 140.5, 7, MUTED, false, 'center');
  });

  var symbols = function (title, x, list, none) {
    text(title, x, 151, 11.5, INK, true);
    if (!list.length) { text(none, x, 158.5, 9, MUTED); return; }
    [['Symbol', x, ''], ['Trades', x + 60, 'right'], ['Won', x + 85, 'right'], ['Profit', x + 130, 'right']].forEach(function (h) { text(h[0], h[1], 157.5, 8, MUTED, false, h[2]); });
    list.forEach(function (s, n) {
      var y = 164.5 + n * 7.5;
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.line(x, y - 5, x + 130, y - 5);
      text(s.name, x, y, 9.5, INK, true, '', 45); text(s.n, x + 60, y, 9.5, INK, false, 'right'); text(s.won, x + 85, y, 9.5, INK, false, 'right'); text(signed(s.pnl), x + 130, y, 9.5, tone(s.pnl), true, 'right');
    });
  };
  symbols('Best symbols', 14, S.best, 'No symbol made a profit in this period.');
  symbols('Worst symbols', 153, S.worst, 'No symbol lost money in this period.');
  text('Every trade is on the next pages. Profit counts the sells made in this period, on the day they happened. Win rate and averages judge each closed trade by its whole result.', 14, 197, 7.5, MUTED);
}
