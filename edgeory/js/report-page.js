// First page of the PDF report: the numbers, two charts and the best and worst symbols.
// Classic script, loaded after app.js. exportPDF() draws it before the table of trades.
// reportSummary() is pure and tested in tests/report-page-tests.mjs.

// The app icon on white, 160 px (made from store-graphics/play-listing/icon-512.png). Kept here so
// the report needs no image to load, offline included.
var REPORT_LOGO = 'data:image/jpeg;base64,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';

// Fees of the sells made in the period only; a trade can be sold in parts over several periods.
function reportFees(R) { return R.rows.reduce(function (sum, r) { return sum + reportRowFees(R, r); }, 0); }
function reportRowFees(R, r) {
  var inRange = function (d) { return !!d && (!R.sel.from || d >= R.sel.from) && (!R.sel.to || d <= R.sel.to); };
  var t = r.t, parts = 0, sum = 0;
  calcPositionState(t);
  (t.partial_closes || []).forEach(function (pc) {
    var basis = pc.basis != null ? pc.basis : (pc._ledgerBasis != null ? pc._ledgerBasis : calcAvgPrice(t));
    var fee = calcFeesAmt(pc.fees, pc.fees_mode, (pc.price - basis) * pc.qty * (t.direction === 'Short' ? -1 : 1));
    parts += fee;
    if (inRange(pc.date || t.exit_date || t.entry_date)) sum += fee;
  });
  return sum + (r.closedHere ? Math.max(0, calcTradeFees(t) - parts) : 0);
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
  return { line: line, bars: bars, byYear: byYear, fees: reportFees(R), wins: wins.length, losses: losses.length, avgWin: avg(wins), avgLoss: avg(losses), symbols: order,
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
  text(APP_NAME, 283, 20, 15, BLUE, true, 'right');
  doc.addImage(REPORT_LOGO, 'JPEG', 283 - doc.getTextWidth(APP_NAME) - 14, 12.6, 11, 11);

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

// The Excel file: a summary first, then one table a sheet, so every column can be sorted, filtered
// and added up. Dates are real Excel dates. Returns [[sheet name, sheet], ...].
function reportSheets(R, accName) {
  var n2 = function (v) { return Math.round((v || 0) * 100) / 100; }, n4 = function (v) { return Math.round((v || 0) * 10000) / 10000; };
  var cur = currCode() === 'NONE' ? '' : ' (' + currCode() + ')', out = [];
  // rows: arrays, the first one the headings. money/dates: column numbers.
  var sheet = function (name, rows, widths, dates, money, filter) {
    rows = rows.map(function (row, r) {
      return row.map(function (v, c) {
        var m = r && dates.indexOf(c) >= 0 && /^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
        if (m) return { t: 'n', v: Date.UTC(+m[1], m[2] - 1, +m[3]) / 86400000 + 25569, z: 'yyyy-mm-dd' };
        if (r && typeof v === 'number' && money.indexOf(c) >= 0) return { t: 'n', v: v, z: '#,##0.00' };
        return v;
      });
    });
    var ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = widths.map(function (w) { return { wch: w }; });
    if (filter && rows.length > 1) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: rows[0].length - 1 } }) };
    out.push([name, ws]);
  };
  var S = R.rows.length ? reportSummary(R) : null, pct = function (v) { return v === null ? '' : n2(v); };
  sheet('Summary', [[APP_NAME + ' trading report', ''], ['Account', accName], ['Period', reportPeriodLabel(R.sel)], ['Made on', today()], ['', ''],
    ['Net P&L' + cur, n2(R.pnl)], ['P&L % on shares sold', pct(R.pct)], ['Trades closed', String(R.closed)], ['Partly sold', String(R.partly)],
    ['Win rate %', R.closed ? n2(R.wins / R.closed * 100) : ''], ['Average win' + cur, S && S.avgWin !== null ? n2(S.avgWin) : ''], ['Average loss' + cur, S && S.avgLoss !== null ? n2(S.avgLoss) : ''],
    ['Fees paid' + cur, S ? n2(S.fees) : 0], ['Open positions at cost' + cur, n2(R.openCost)], ['', ''],
    ['P&L counts the sells made in this period, on the day they happened. Win rate and averages judge each closed trade by its whole result.', '']]
    .map(function (r) { return r[0] === 'Trades closed' || r[0] === 'Partly sold' ? [r[0], { t: 'n', v: +r[1] }] : r; }), [30, 26], [], [1], false);
  if (S) {
    sheet('Trades', [['Symbol', 'Direction', 'Type', 'Status', 'Entry date', 'Sell date', 'Avg entry', 'Avg exit', 'Shares sold', 'Cost of shares sold', 'Fees' + cur, 'Net P&L' + cur, 'P&L %', 'Notes']]
      .concat(R.rows.map(function (r) {
        return [r.t.ticker, r.t.direction, r.t.type || '', r.statusLabel, r.t.entry_date || '', r.last, n4(calcAvgPrice(r.t)), n4(r.avgExit), r.qty, n2(r.cost), n2(reportRowFees(R, r)), n2(r.pnl), r.cost > 0 ? n2(r.pnl / r.cost * 100) : 0, r.t.notes || ''];
      })), [12, 10, 12, 12, 12, 12, 11, 11, 12, 18, 14, 14, 10, 30], [4, 5], [9, 10, 11], true);
    sheet(S.byYear ? 'By year' : 'By month', [[S.byYear ? 'Year' : 'Month', 'Net P&L' + cur]].concat(S.bars.map(function (b) { return [b.key, n2(b.v)]; })), [12, 16], [], [1], true);
    sheet('By symbol', [['Symbol', 'Trades', 'Won', 'Net P&L' + cur]].concat(S.symbols.map(function (s) { return [s.name, s.n, s.won, n2(s.pnl)]; })), [14, 10, 10, 16], [], [3], true);
  }
  if (R.open.length) sheet('Open positions', [['Symbol', 'Direction', 'Entry date', 'Shares held', 'Avg cost', 'Cost', 'Notes']]
    .concat(R.open.map(function (o) { return [o.t.ticker, o.t.direction, o.t.entry_date || '', o.qty, n4(o.avg), n2(o.cost), o.t.notes || '']; })), [12, 10, 12, 12, 11, 14, 30], [2], [5], true);
  return out;
}
