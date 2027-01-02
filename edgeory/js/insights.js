// Analytics › Insights (Edgeory Pro). Classic script, loaded after pro.js.
// The calc functions are pure and tested in tests/insights-tests.mjs.
var _anTab = 'overview';
function setAnalyticsTab(tab) { _anTab = tab === 'insights' ? 'insights' : 'overview'; renderMain(); }
function analyticsTabsHtml() {
  var b = function (id, label) { return '<button class="' + (_anTab === id ? 'on' : '') + '" role="tab" aria-selected="' + (_anTab === id) + '" onclick="setAnalyticsTab(\'' + id + '\')">' + label + '</button>'; };
  return '<div class="seg" role="tablist" style="grid-template-columns:repeat(2,minmax(0,1fr))">' + b('overview', 'Overview') + b('insights', 'Insights' + (isPro() ? '' : PRO_CHIP)) + '</div>';
}

// The biggest fall of closed profit from a high point. It is measured on trading profit, so a
// deposit never hides a loss and a withdrawal never looks like one. pct = the fall against the
// money at the high point, when Edgeory knows it: money was recorded by then, and no account
// behind the curve is without a balance (known === false). pts: equitySeries(), oldest first.
function calcLargestDrop(pts, known) {
  if (!pts || pts.length < 2) return null;
  var peak = pts[0], best = null;
  pts.forEach(function (p) {
    if (p.pnl > peak.pnl) peak = p;
    var fall = peak.pnl - p.pnl;
    if (fall > 0.005 && (!best || fall > best.drop + 0.005)) best = { drop: fall, high: peak, low: p };
  });
  if (!best) return null;
  best.pct = known !== false && Math.abs(best.high.bal - best.high.pnl) > 0.005 && best.high.bal > 0 && best.drop <= best.high.bal ? best.drop / best.high.bal * 100 : null;
  var back = pts.filter(function (p) { return p.t > best.low.t && p.pnl >= best.high.pnl - 0.005; })[0];
  best.recoverDays = back ? Math.round((back.t - best.low.t) / 86400000) : null;
  var top = pts.reduce(function (m, p) { return Math.max(m, p.pnl); }, -Infinity);
  best.belowHigh = Math.max(0, top - pts[pts.length - 1].pnl);
  return best;
}

var HOLD_GROUPS = [['Same day', 0, 0], ['1 to 7 days', 1, 7], ['1 to 4 weeks', 8, 28], ['1 to 3 months', 29, 91], ['Over 3 months', 92, Infinity]];
var HOLD_MIN = 5; // fewer closed trades than this say nothing yet
function _inHold(t, g) { var d = t.exit_date ? calcTradeDuration(t) : null; return d !== null && d >= g[1] && d <= g[2]; }
function calcHoldingGroups(closed) {
  return HOLD_GROUPS.map(function (g, i) {
    var list = closed.filter(function (t) { return _inHold(t, g); });
    var sum = list.reduce(function (s, t) { return s + calcPnl(t); }, 0);
    return { i: i, name: g[0], n: list.length, avg: list.length ? sum / list.length : 0, wins: list.length ? list.filter(isWin).length / list.length * 100 : 0 };
  }).filter(function (g) { return g.n; });
}

// Do all accounts behind these trades have a recorded balance?
function balanceKnown(trades, accounts) {
  return trades.every(function (t) { return accountTracksCash(accounts.filter(function (a) { return a.id === t.accountId; })[0]); });
}
// Open trades at what they cost, plus cash in the accounts that track it. own = the user's own
// money in it: borrowed money (margin) is taken out. null when an account has no balance.
function calcMoneySpread(trades, accounts) {
  var by = {}, cash = 0, margin = 0;
  trades.forEach(function (t) {
    if (t.status !== 'open') return;
    var cost = calcPositionState(t).cost;
    if (!(cost > 0)) return;
    var k = String(t.ticker || '').toUpperCase();
    by[k] = by[k] || { name: k, value: 0, allLong: true };
    by[k].value += cost;
    if (t.direction === 'Short') by[k].allLong = false;
  });
  accounts.forEach(function (a) {
    if (!accountTracksCash(a)) return;
    var c = calcAccountCash(a, state.trades);
    cash += Math.max(0, c);
    if (a.type === 'margin' && c < -0.005) margin -= c;
  });
  var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.value - a.value; });
  if (!list.length) return null;
  list.forEach(function (x) { x.names = [x.name]; });
  var total = list.reduce(function (s, x) { return s + x.value; }, 0) + cash, top = list[0], rows = list.slice(0, 5);
  if (list.length > 6) rows.push({ name: 'Other (' + (list.length - 5) + ')', value: list.slice(5).reduce(function (s, x) { return s + x.value; }, 0), names: list.slice(5).map(function (x) { return x.name; }) });
  else if (list.length === 6) rows.push(list[5]);
  if (cash > 0.005) rows.push({ name: 'Cash', value: cash, cash: true });
  rows.forEach(function (r) { r.pct = r.value / total * 100; });
  var known = balanceKnown(trades.filter(function (t) { return t.status === 'open'; }), accounts);
  return { total: total, top: top, rows: rows, margin: margin, own: known ? total - margin : null };
}

// ── At a glance: the first answers on the page ──────────────────────────────
var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function _weekdayOf(d) { return parseLocalDate(d).getDay(); }
// The best of the holding groups, or null when none has enough trades and a profit.
function bestHolding(groups) {
  return groups.filter(function (x) { return x.n >= HOLD_MIN && x.avg > 0.005; }).sort(function (a, b) { return b.avg - a.avg; })[0] || null;
}
// The weekday that made the most, from the days with enough trades.
function bestWeekday(trades) {
  return WEEKDAYS.map(function (name, i) {
    var on = realizedTrades(trades, function (d) { return _weekdayOf(d) === i; });
    return { i: i, name: name, n: on.length, sum: on.reduce(function (s, x) { return s + x.pnl; }, 0) };
  }).filter(function (d) { return d.n >= HOLD_MIN && d.sum > 0.005; }).sort(function (a, b) { return b.sum - a.sum; })[0] || null;
}
function _insTimes(x) { return _fmtAbs(x, x < 10 ? 2 : 1, x < 10 ? 2 : 1).replace(/\.0+$/, '') + ' times'; }
function glancePanelHtml(trades, closed, accounts) {
  var title = 'At a glance', left = HOLD_MIN - closed.length;
  if (left > 0) return _insEmpty(title, 'Your best holding time, best day and profit factor.', '<b>' + closed.length + ' of ' + HOLD_MIN + ' closed trades.</b> Close ' + left + ' more and your summary appears here.');
  var row = function (label, sub, value, key) { return _insRow(label + '<small>' + sub + '</small>', value, '', key); };
  var h = bestHolding(calcHoldingGroups(closed)), d = bestWeekday(trades), m = calcMoneySpread(trades, accounts);
  // Part sales of open trades count too, so this equals Home and Profit by month.
  var sold = realizedTrades(trades, function () { return true; }), won = 0, lost = 0;
  sold.forEach(function (x) { var p = x.pnl; if (p > BE_EPS) won += p; else if (p < -BE_EPS) lost -= p; });
  return '<div class="panel">' + _insHead(title, 'From everything you sold, ' + sold.length + ' trades.') +
    '<div class="ins-hero"><span class="n" style="color:' + pnlColor(won - lost) + '">' + fmtPnl(won - lost) + '</span><small>total profit</small></div><div class="ins-rows">' +
    (won || lost ? row('Profit factor', 'Won ' + fmtMoney(won) + ', lost ' + fmtMoney(lost), lost ? _insTimes(won / lost) : 'No losses', '') : '') +
    (h ? row('Best holding time', h.n + ' trades, ' + Math.round(h.wins) + '% wins', h.name, 'hold:' + h.i) : '') +
    (d ? row('Best day to sell', d.n + ' trades, ' + fmtPnl(d.sum), d.name, 'wd:' + d.i) : '') +
    (m ? row('Most in one symbol', fmtMoney(m.top.value) + ' at cost', esc(m.top.name) + ' · ' + Math.round(m.top.value / m.total * 100) + '%', 'sym:0') : '') + '</div></div>';
}
function weekdayPanelHtml(trades) {
  var d = bestWeekday(trades);
  return '<div class="panel">' + _insHead('Profit by day of the week', 'Added up by the day you sold.') +
    '<div class="chart-wrap"><canvas id="dayChart" role="img" aria-label="Profit by day of the week"></canvas></div><div class="ins-hint">Tap a day to see its trades</div>' +
    (d ? '<div class="ins-note"><b>Your best day: ' + d.name + '.</b> ' + d.n + ' trades made ' + fmtMoney(d.sum) + ' in total.</div>' : '') + '</div>';
}

// ── Profit by trade type: on Home until 2 Jan 2027, now last in Insights (owner) ──
var NO_TYPE = 'No type', typeChart;
var _insTypes = []; // what each bar stands for, in order
// Everything sold, added up by the type of the trade, from best to worst.
function profitByType(trades) {
  var by = {};
  realizedTrades(trades, function () { return true; }).forEach(function (x) {
    var k = '$' + (x.t.type || NO_TYPE); // '$' keeps a name apart from the object's own ones
    by[k] = by[k] || { name: k.slice(1), sum: 0, list: [] };
    by[k].sum += x.pnl; by[k].list.push(x);
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.sum - a.sum; });
}
// One bar says nothing: shown only when the user has used two types or more.
function typePanelHtml(trades) {
  var types = profitByType(trades);
  _insTypes = types.filter(function (g) { return g.name !== NO_TYPE; }).length > 1 ? types : [];
  if (!_insTypes.length) return '';
  return '<div class="panel">' + _insHead('Profit by trade type', 'From best to worst.') +
    '<div class="chart-wrap"><canvas id="typeChart" role="img" aria-label="Profit by trade type"></canvas></div><div class="ins-hint">Tap a type to see its trades</div></div>';
}
function buildTypeChart() {
  var el = document.getElementById('typeChart'), names = _insTypes.map(function (x) { return x.name; });
  if (!el) return;
  if (typeChart) typeChart.destroy();
  typeChart = profitBars(el, names, names, _insTypes.map(function (x) { return x.sum; }), function (k) { openMonthTradesModal('ins:ty:' + k); }, 60);
}

function _insHead(title, sub) { return '<div class="ins-head"><b>' + title + '</b><small>' + sub + '</small></div>'; }
// key: what insightsList() opens when the row is tapped; '' = a plain row.
function _insTap(key) { return key ? '<button type="button" class="ins-tap ' : '<div class="'; }
function _insTapEnd(key) { return key ? '</button>' : '</div>'; }
function _insClick(key) { return key ? ' onclick="openMonthTradesModal(\'ins:' + key + '\')"' : ''; }
var INS_GO = '<em aria-hidden="true">›</em>';
function _insRow(label, value, color, key) { return _insTap(key) + 'ins-row"' + _insClick(key) + '><span>' + label + '</span><span class="n"' + (color ? ' style="color:' + color + '"' : '') + '>' + value + (key ? INS_GO : '') + '</span>' + _insTapEnd(key); }
function _insEmpty(title, sub, text) { return '<div class="panel">' + _insHead(title, sub) + '<div class="ins-note">' + text + '</div></div>'; }

// ── The trades behind a number ──────────────────────────────────────────────
var _insSyms = []; // the names behind each row of "Where your money is"
function _insTrades() { return filterAccountId === 'all' ? state.trades : state.trades.filter(function (t) { return t.accountId === filterAccountId; }); }
// Trades that made or lost money on a day, with what they made that day (a part sale counts).
function tradesOnDay(trades, day) {
  return realizedTrades(trades, function (d) { return d === day; });
}
// What showTradesList() needs to list realizedTrades() with the result of those days only.
function tradesListOf(label, list) {
  var by = {};
  list.forEach(function (x) { by[x.t.id] = x; });
  return { label: label, trades: list.map(function (x) { return x.t; }), pnl: function (t) { return by[t.id].pnl; }, cost: function (t) { return by[t.id].cost; }, soldOn: function (t) { return by[t.id].last; } };
}
// 'ins:hold:2', 'ins:day:2026-05-05', 'ins:wd:1' (Monday), 'ins:ty:0' (a trade type), 'ins:sym:0' -> { label, trades, pnl?, open? }
function insightsList(key) {
  var p = key.split(':'), all = _insTrades(), closed = all.filter(function (t) { return t.status === 'closed'; });
  if (p[1] === 'hold') return { label: 'Held: ' + HOLD_GROUPS[p[2]][0].toLowerCase(), trades: closed.filter(function (t) { return _inHold(t, HOLD_GROUPS[p[2]]); }) };
  if (p[1] === 'wd') return tradesListOf('Sold on ' + WEEKDAYS[p[2]] + 's', realizedTrades(all, function (d) { return _weekdayOf(d) === +p[2]; }));
  if (p[1] === 'day') return tradesListOf(fmtDateLong(p[2]), tradesOnDay(all, p[2]));
  if (p[1] === 'ty') { var g = _insTypes[p[2]]; return g ? tradesListOf('Sold: ' + g.name, g.list) : { label: '', trades: [] }; }
  var names = _insSyms[p[2]] || [];
  return { label: names.length === 1 ? 'Open: ' + names[0] : 'Other open trades', open: true,
    trades: all.filter(function (t) { return t.status === 'open' && names.indexOf(String(t.ticker || '').toUpperCase()) >= 0; }) };
}

// ── Largest drop: touch the chart to read any day ───────────────────────────
var _drop = null; // { pts, high: [highest so far], X, Y, trades }
var DROP_HINT = '<span class="read-hint">Touch the chart to see any day</span>';
function dropTouch(e) {
  var svg = document.getElementById('dropSvg'), r = svg && svg.getBoundingClientRect();
  if (!_drop || !r || !r.width) return;
  dropShow(dropNearest((e.clientX - r.left) / r.width * 326));
}
function dropNearest(x) {
  var best = 0;
  _drop.pts.forEach(function (p, i) { if (Math.abs(_drop.X(p.t) - x) < Math.abs(_drop.X(_drop.pts[best].t) - x)) best = i; });
  return best;
}
function dropShow(i) {
  var p = _drop.pts[i], x = _drop.X(p.t), g = document.getElementById('dropCross'), out = document.getElementById('dropRead');
  if (!g || !out) return;
  g.innerHTML = '<line x1="' + x + '" x2="' + x + '" y1="10" y2="148" stroke="var(--text3)"/><circle cx="' + x + '" cy="' + _drop.Y(p.pnl) + '" r="6" fill="var(--blue)" stroke="var(--surface)" stroke-width="2.5"/>';
  out.innerHTML = dropReadHtml(i);
}
function dropReadHtml(i) {
  var p = _drop.pts[i], day = _eqDay(p.t), on = tradesOnDay(_drop.trades, day), below = _drop.high[i] - p.pnl;
  var what = !on.length ? 'No trade closed' : on.length === 1 ? esc(on[0].t.ticker) + ' ' + fmtPnl(on[0].pnl)
    : on.length + ' trades ' + fmtPnl(on.reduce(function (s, o) { return s + o.pnl; }, 0));
  var key = on.length ? 'day:' + day : '';
  return _insTap(key) + 'read"' + _insClick(key) + '><span><b>' + fmtDateLong(day) + '</b><small>' + what + '</small></span><span class="n"><b>' + fmtPnl(p.pnl) + '</b><small>' +
    (below > 0.005 ? fmtMoney(below) + ' below your high' : 'At your high') + '</small></span>' + (key ? INS_GO : '') + _insTapEnd(key);
}

function dropPanelHtml(pts, trades, accounts) {
  var title = 'Largest drop', sub = 'The biggest fall of your closed profit from a high point. Also called max drawdown.';
  var d = calcLargestDrop(pts, !accounts || balanceKnown((trades || []).filter(function (t) { return tradeRealizedEvents(t).length; }), accounts));
  if (!d) return _insEmpty(title, sub, 'No drop yet. Your closed profit has only gone up.');
  var top = -Infinity;
  _drop = { pts: pts, trades: trades || [], high: pts.map(function (p) { return (top = Math.max(top, p.pnl)); }) };
  var dayKey = function (p) { var k = _eqDay(p.t); return tradesOnDay(_drop.trades, k).length ? 'day:' + k : ''; };
  return '<div class="panel">' + _insHead(title, sub) +
    '<div class="ins-hero"><span class="n" style="color:var(--red)">-' + fmtMoney(d.drop) + '</span>' + (d.pct !== null ? '<small class="n">' + d.pct.toFixed(1) + '% of your money</small>' : '') + '</div>' +
    '<div class="ins-chart" onpointerdown="dropTouch(event)" onpointermove="dropTouch(event)">' + dropChartSvg(pts, d) + '</div><div class="ins-read" id="dropRead" aria-live="polite">' + DROP_HINT + '</div><div class="ins-rows">' +
    _insRow('High point', fmtPnl(d.high.pnl) + ' · ' + fmtDateLong(_eqDay(d.high.t)), '', dayKey(d.high)) +
    _insRow('Low point', fmtPnl(d.low.pnl) + ' · ' + fmtDateLong(_eqDay(d.low.t)), '', dayKey(d.low)) +
    _insRow('Time to recover', d.recoverDays === null ? 'Not yet' : plural(d.recoverDays, 'day', 'days')) +
    _insRow('Now', d.belowHigh > 0.005 ? fmtMoney(d.belowHigh) + ' below your high' : 'At your highest', d.belowHigh > 0.005 ? 'var(--red)' : 'var(--green)') + '</div></div>';
}
function _niceStep(span) {
  var p = Math.pow(10, Math.floor(Math.log(span / 3) / Math.LN10)), m = span / 3 / p;
  return p * (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10);
}
function dropChartSvg(pts, d) {
  var W = 326, H = 170, L = 44, R = 8, T = 10, B = 22;
  var lo = Math.min.apply(null, pts.map(function (p) { return p.pnl; })), hi = Math.max.apply(null, pts.map(function (p) { return p.pnl; }));
  var step = _niceStep(Math.max(hi - lo, 1)); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  var t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  var X = function (t) { return L + (t - t0) / Math.max(t1 - t0, 1) * (W - L - R); }, Y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
  if (_drop) { _drop.X = X; _drop.Y = Y; }
  var line = function (a) { return a.map(function (p, i) { return (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.pnl).toFixed(1); }).join(''); };
  var lab = function (v) { var a = Math.abs(v), s = a >= 1e6 ? +(a / 1e6).toFixed(1) + 'M' : a >= 1e4 ? +(a / 1e3).toFixed(1) + 'K' : (+a.toFixed(2)).toLocaleString('en-US'); return (v < 0 ? '-' : '') + s; };
  var out = '';
  for (var v = lo; v <= hi + step / 2; v += step) out += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="var(--border)"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + lab(Math.abs(v) < step / 1e6 ? 0 : v) + '</text>';
  var md = function (t) { return new Date(t).toLocaleDateString('en-US', t1 - t0 > 300 * 864e5 ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' }); };
  out += '<text x="' + L + '" y="' + (H - 4) + '">' + md(t0) + '</text><text x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end">' + md(t1) + '</text>';
  var x0 = X(d.high.t), x1 = X(d.low.t), dot = function (p) { return '<circle cx="' + X(p.t) + '" cy="' + Y(p.pnl) + '" r="4.5" fill="var(--red)" stroke="var(--surface)" stroke-width="2"/>'; };
  out += '<rect x="' + x0 + '" y="' + T + '" width="' + Math.max(x1 - x0, 1) + '" height="' + (H - T - B) + '" fill="var(--red-bg)"/>' +
    '<path d="' + line(pts) + '" fill="none" stroke="var(--blue)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<path d="' + line(pts.filter(function (p) { return p.t >= d.high.t && p.t <= d.low.t; })) + '" fill="none" stroke="var(--red)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' + dot(d.high) + dot(d.low);
  return '<svg id="dropSvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Closed profit over time, with the largest drop marked">' + out + '<g id="dropCross"></g></svg>';
}

// Average, longest and shortest. Only trades with both dates; the symbol stays with its own days.
function holdingRangeHtml(closed) {
  var dated = closed.map(function (t) { return { t: t, d: t.exit_date ? calcTradeDuration(t) : null }; })
    .filter(function (x) { return x.d !== null; }).sort(function (a, b) { return a.d - b.d; });
  if (dated.length < 2) return '';
  var days = function (n) { return n ? plural(n, 'day', 'days') : 'Same day'; }, one = function (x) { return esc(x.t.ticker) + ' · ' + days(x.d); };
  return _insRow('Average', days(Math.round(dated.reduce(function (s, x) { return s + x.d; }, 0) / dated.length))) +
    _insRow('Longest', one(dated[dated.length - 1])) + _insRow('Shortest', one(dated[0]));
}
function holdingPanelHtml(closed) {
  var title = 'Holding time', sub = 'Average result per closed trade, by days held.';
  var g = calcHoldingGroups(closed);
  if (!g.length) return _insEmpty(title, sub, 'Add buy and sell dates to your closed trades to see this.');
  var pos = Math.max.apply(null, g.map(function (x) { return Math.max(0, x.avg); })), neg = Math.max.apply(null, g.map(function (x) { return Math.max(0, -x.avg); }));
  // One scale for both sides; the value is printed beside its bar, so 28% stays free for it.
  var zero = neg > 0 ? Math.max(2, Math.min(72, neg / (pos + neg) * 72)) : 0, unit = 72 / Math.max(pos + neg, 0.01);
  var rows = g.map(function (x) {
    var w = Math.min(72, Math.abs(x.avg) * unit), few = x.n < HOLD_MIN, minus = x.avg < 0;
    return _insTap('hold:' + x.i) + 'hold' + (few ? ' few' : '') + '"' + _insClick('hold:' + x.i) + '><div><b>' + x.name + '</b><small class="n">' + plural(x.n, 'trade', 'trades') + ' · ' + Math.round(x.wins) + '% wins' + INS_GO + '</small></div>' +
      '<div class="hold-bar"><i style="left:' + zero + '%"></i><u style="' + (minus ? 'left:' + Math.max(0, zero - w) + '%;border-radius:4px 0 0 4px;background:var(--red)' : 'left:' + zero + '%;border-radius:0 4px 4px 0;background:var(--green)') + ';width:' + w + '%"></u>' +
      '<span class="n" style="left:calc(' + (zero + (minus ? 0 : w)) + '% + 8px)">' + fmtPnl(x.avg) + '</span></div>' + (few ? '<small>Too few trades to judge yet</small>' : '') + '</button>';
  }).join('');
  var best = bestHolding(g);
  return '<div class="panel">' + _insHead(title, sub) + '<div class="ins-rows">' + rows + holdingRangeHtml(closed) + '</div><div class="ins-note">' +
    (best ? '<b>Your best results: ' + best.name + '.</b> These ' + best.n + ' trades made ' + fmtMoney(best.avg) + ' on average, and ' + Math.round(best.wins) + '% of them were wins.'
          : 'A group needs at least ' + HOLD_MIN + ' closed trades, and a profit, before it can be called your best.') + '</div></div>';
}

function moneyPanelHtml(trades, accounts) {
  var title = 'Where your money is', sub = 'Open trades at cost, plus cash.';
  var m = calcMoneySpread(trades, accounts);
  if (!m) return _insEmpty(title, sub, 'No open trades right now.');
  _insSyms = m.rows.map(function (r) { return r.names || null; });
  if (!m.rows.some(function (r) { return r.cash; })) sub = 'Open trades at cost.';
  var topPct = m.top.value / m.total * 100, loss = m.top.value * 0.1;
  // Without a recorded balance the share is of the open trades, never "your money".
  var share = m.own === null ? ', or ' + (topPct / 10).toFixed(1) + '% of your open trades' : m.own > 0.005 ? ', or ' + (loss / m.own * 100).toFixed(1) + '% of your money' : '';
  return '<div class="panel">' + _insHead(title, sub) +
    '<div class="ins-hero"><span class="n">' + Math.round(topPct) + '%</span><small>in one symbol, ' + esc(m.top.name) + '</small></div><div class="ins-rows">' +
    m.rows.map(function (r, i) {
      var key = r.names ? 'sym:' + i : '';
      return _insTap(key) + 'spread"' + _insClick(key) + '><div><b>' + esc(r.name) + '</b><span class="n"><small>' + fmtMoney(r.value) + '</small> ' + (r.pct < 1 ? '<1' : Math.round(r.pct)) + '%' + (key ? INS_GO : '') + '</span></div><div class="spread-bar"><i style="width:' + Math.max(r.pct, 0.5) + '%;background:' + (r.cash ? 'var(--text3)' : i === 0 ? 'var(--gold)' : 'var(--blue)') + '"></i></div>' + _insTapEnd(key);
    }).join('') + (m.margin ? _insRow('Margin used', fmtMoney(m.margin), 'var(--gold)') : '') + '</div><div class="ins-note"><b>If ' + esc(m.top.name) + (m.top.allLong ? ' falls 10%' : ' moves 10% against you') + ',</b> you lose about ' + fmtMoney(loss) + share + '.</div></div>';
}

function insightsLockedHtml(n) {
  var row = function (a, b) { return '<div class="pro-row"><span class="pro-ico"><svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span><span><b>' + a + '</b><small>' + b + '</small></span></div>'; };
  return '<div class="panel ins-lock"><h3>See what makes you money</h3><p>' + (n ? 'From the ' + plural(n, 'trade', 'trades') + ' you already closed.' : 'Ready as soon as you close a trade.') + '</p>' +
    row('Largest drop', 'How far you fell, and how long it took to recover') + row('Holding time', 'Which trades pay you more: short or long') +
    row('Where your money is', 'How much depends on one symbol') + row('Best months and days', 'Profit by month and by day of the week') + row('Profit factor', 'What you make for each ' + esc(currSym()) + '1 you lose') +
    '<button class="btn btn-primary pro-buy" onclick="openPro()">Get Pro</button></div>';
}
// The last 12 months with results as plain bars; the real chart needs a canvas.
function teaseMonths(trades) {
  var by = realizedBy(trades, _monthOf);
  var v = Object.keys(by).sort().slice(-12).map(function (m) { return by[m]; }), top = Math.max.apply(null, v.map(Math.abs)) || 1;
  return v.map(function (x) { return '<i style="height:' + Math.max(4, Math.abs(x) / top * 100).toFixed(0) + '%;background:var(' + (x < 0 ? '--red' : '--blue') + ')"></i>'; }).join('');
}
// Without Pro: the user's own results, blurred, each under the question it answers
// (owner, 31 Dec 2026: a new user must see what Pro adds before paying).
function insightsTeaserHtml(trades, closed, accounts) {
  var pts = equitySeries(trades, accounts), cards = '';
  // One big button: the ids, handlers and buttons of the real panel are taken out.
  var one = function (question, html) {
    cards += '<button type="button" class="panel ins-tease" onclick="openPro()"><b>' + question + '</b><div inert aria-hidden="true">' +
      html.replace(/ (?:id|on[a-z]+)="[^"]*"/g, '').replace(/<(\/?)button/g, '<$1div') + '</div></button>';
  };
  if (closed.some(function (t) { return t.exit_date; })) one('Which months and days pay you best?', '<div class="tease-bars">' + teaseMonths(trades) + '</div>');
  if (calcLargestDrop(pts)) one('How much did you lose in your worst stretch?', dropPanelHtml(pts, trades, accounts));
  if (calcHoldingGroups(closed).length) one('Which trades pay you more: short or long?', holdingPanelHtml(closed));
  if (calcMoneySpread(trades, accounts)) one('How much depends on one symbol?', moneyPanelHtml(trades, accounts));
  if (!cards) return insightsLockedHtml(closed.length);
  return '<div class="panel ins-lock"><h3>Your answers are ready</h3><p>Worked out from the ' + plural(closed.length, 'trade', 'trades') + ' you closed.</p>' +
    '<button class="btn btn-primary pro-buy" onclick="openPro()">Get Pro</button></div>' + cards;
}
function renderInsights(trades, closed) {
  var accounts = filterAccountId === 'all' ? state.accounts : state.accounts.filter(function (a) { return a.id === filterAccountId; });
  if (!isPro()) return closed.length ? insightsTeaserHtml(trades, closed, accounts) : insightsLockedHtml(0);
  var sold = trades.some(function (t) { return tradeRealizedEvents(t).length; });
  // Months and weekdays first: what the owner calls the most important (2 Jan 2027).
  return glancePanelHtml(trades, closed, accounts) + (sold ? monthlyPanelHtml() + weekdayPanelHtml(trades) : '') +
    dropPanelHtml(equitySeries(trades, accounts), trades, accounts) + holdingPanelHtml(closed) + moneyPanelHtml(trades, accounts) + (sold ? typePanelHtml(trades) : '');
}
