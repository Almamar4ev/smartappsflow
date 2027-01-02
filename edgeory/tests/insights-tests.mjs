// Insights: largest drop, holding time, where the money is (real js/insights.js). Invented trades.
import { load, checker, read } from './pro-helper.mjs';
const { ok, done } = checker('Edgeory — Insights tests');
const day = 86400000, near = (a, b) => Math.abs(a - b) < 0.01;
const pts = (list) => list.map(([d, pnl, bal]) => ({ t: d * day, pnl, bal: bal ?? 1000 + pnl }));
let n = 0;
const trade = (o) => ({ id: 't' + ++n, accountId: 'a', ticker: 'AAA', direction: 'Long', status: 'closed', entry: 10, exit: 11, qty: 10, original_qty: 10, entry_date: '2026-01-01', exit_date: '2026-01-02', fees: 0, fees_mode: '$', add_buys: [], partial_closes: [], ...o });
const { ctx } = load({ store: { tl_early: '1' } });

let d = ctx.calcLargestDrop(pts([[1, 0], [2, 500], [3, 200], [4, 350], [5, 100], [9, 600], [10, 550]]));
ok('the drop runs from the high to the lowest point after it', near(d.drop, 400) && d.high.pnl === 500 && d.low.pnl === 100);
ok('as a share of the money at the high', near(d.pct, 400 / 1500 * 100));
ok('days to get back to the high', d.recoverDays === 4);
ok('and where it stands now', near(d.belowHigh, 50));
d = ctx.calcLargestDrop(pts([[1, 0, 1000], [2, 500, 1500], [3, 100, 5100], [4, 100, 600]]));
ok('a deposit or withdrawal does not change the drop', near(d.drop, 400) && near(d.pct, 400 / 1500 * 100));
ok('not recovered yet', d.recoverDays === null);
ok('no percent without a known balance', ctx.calcLargestDrop(pts([[1, 0, 0], [2, -50, -50]])).pct === null);
ok('losing from the start is a drop from zero', near(ctx.calcLargestDrop(pts([[1, 0], [2, -50]])).drop, 50));
ok('only profits: no drop', ctx.calcLargestDrop(pts([[1, 0], [2, 50], [3, 90]])) === null && /No drop yet/.test(ctx.dropPanelHtml(pts([[1, 0], [2, 50]]))));
ok('no trades: no drop', ctx.calcLargestDrop([]) === null);
const later = pts([[1, 0], [2, 300], [3, 0], [4, 400], [5, 100]]);
ok('of two equal drops the first is kept', ctx.calcLargestDrop(later).low.t === 3 * day);

const closed = [trade({}), trade({ exit_date: '2026-01-01' }), trade({ exit_date: '2026-01-08' }), trade({ exit_date: '2026-01-09', exit: 5 }), trade({ exit_date: '2026-06-01' }), trade({ entry_date: '' }), trade({ exit_date: '' })];
const g = ctx.calcHoldingGroups(closed);
ok('trades go to the right group, empty groups are left out', g.map((x) => x.name + ':' + x.n).join() === 'Same day:1,1 to 7 days:2,1 to 4 weeks:1,Over 3 months:1');
ok('averages and wins', near(g[1].avg, 10) && g[1].wins === 100 && near(g[2].avg, -50) && g[2].wins === 0);
ok('a few trades never become "your best"', /Too few trades/.test(ctx.holdingPanelHtml(closed)) && !/Your best results/.test(ctx.holdingPanelHtml(closed)));
const many = Array.from({ length: 5 }, () => trade({}));
ok('five are enough', /Your best results: 1 to 7 days/.test(ctx.holdingPanelHtml(many)) && !/Too few/.test(ctx.holdingPanelHtml(many)));
ok('a losing group is never the best', !/Your best results/.test(ctx.holdingPanelHtml(many.map((t) => ({ ...t, exit: 9 })))));
ok('bars and values stay inside the row', [...ctx.holdingPanelHtml(closed).matchAll(/left:([\d.]+)%[^"]*;width:([\d.]+)%/g)].every((m) => +m[1] >= 0 && +m[1] + +m[2] <= 72.01));

const open = (ticker, qty, o) => trade({ ticker, qty, original_qty: qty, status: 'open', exit: null, exit_date: null, ...o });
const acc = { id: 'a', name: 'A', type: 'cash', startingCapital: 1000, transactions: [{ id: 'x', type: 'deposit', amount: 1000, date: '2026-01-01' }] };
let trades = [open('AAA', 40), open('aaa', 10), open('BBB', 20), trade({})];
ctx.state.trades = trades; ctx.state.accounts = [acc];
let m = ctx.calcMoneySpread(trades, [acc]), html0;
ok('one symbol in several trades is counted together', m.top.name === 'AAA' && near(m.top.value, 500));
ok('cash is what is left in the account', near(m.rows.find((r) => r.cash).value, 1000 - 700 + 10));
ok('shares add up to 100%', near(m.rows.reduce((s, r) => s + r.pct, 0), 100));
ok('a fall is worked out on the biggest symbol', /If AAA falls 10%,<\/b> you lose about \$50/.test(ctx.moneyPanelHtml(trades, [acc])));
ok('a short is worded as moving against you', /moves 10% against you/.test(ctx.moneyPanelHtml([open('SSS', 10, { direction: 'Short' })], [])));
trades = 'ABCDEFGH'.split('').map((x, i) => open(x, 10 + i));
m = ctx.calcMoneySpread(trades, []);
ok('many symbols: five and the rest', m.rows.length === 6 && m.rows[5].name === 'Other (3)' && near(m.rows.reduce((s, r) => s + r.pct, 0), 100));
const lev = { ...acc, type: 'margin', transactions: [] }, big = [open('NVDA', 360)];
ctx.state.trades = big;
m = ctx.calcMoneySpread(big, [lev]);
html0 = ctx.moneyPanelHtml(big, [lev]);
ok('on margin the loss is a share of your own money', near(m.own, 1000) && near(m.margin, 2600) && /lose about \$360, or 36\.0% of your money/.test(html0) && /Margin used<\/span><span class="n"[^>]*>\$2,600/.test(html0));
const noCash = { id: 'a', name: 'A', type: 'cash', startingCapital: 0, transactions: [] };
html0 = ctx.moneyPanelHtml(big, [noCash]);
ok('without a recorded balance it never says "your money"', /10\.0% of your open trades/.test(html0) && !/of your money/.test(html0) && !/plus cash/.test(html0));
const worst = [trade({ exit: 20, exit_date: '2026-02-01' }), trade({ exit: 5, exit_date: '2026-02-05' }), trade({ accountId: 'b' })];
const dropOf = (list, accs) => ctx.dropPanelHtml(ctx.equitySeries(list, accs), list, accs);
ok('the drop has a percent only when every balance is known', /% of your money/.test(dropOf(worst.slice(0, 2), [acc])) && !/of your money/.test(dropOf(worst.slice(0, 2), [noCash])) && !/of your money/.test(dropOf(worst, [acc, { ...noCash, id: 'b' }])));
ok('nothing open says so', /No open trades/.test(ctx.moneyPanelHtml([trade({})], [acc])));
ok('a symbol cannot inject markup', !/<img/.test(ctx.moneyPanelHtml([open('<IMG SRC=X>', 5)], []).toLowerCase().replace(/&lt;img/g, '')));

// The trades behind each number
const part = trade({ id: 'part', status: 'open', exit: null, exit_date: null, qty: 6, original_qty: 10, partial_closes: [{ id: 'p', qty: 4, price: 15, date: '2026-01-02', fees: 0, fees_mode: '$', basis: 10 }] });
ctx.filterAccountId = 'all'; ctx.state.trades = [...closed, part, open('BBB', 5), open('A&B', 9)];
ok('a holding group opens exactly its trades', g.every((x) => ctx.insightsList('ins:hold:' + x.i).trades.length === x.n));
let list = ctx.insightsList('ins:day:2026-01-02');
ok('a day opens the trades that paid that day, part sales too', list.trades.some((t) => t.id === 'part') && near(list.pnl(part), 20));
const fri = ctx.insightsList('ins:wd:5');
ok('a weekday opens the trades sold on it, part sales too', fri.trades.length > 1 && fri.trades.every((t) => t.id === 'part' || new Date(t.exit_date + 'T12:00').getDay() === 5) && near(fri.pnl(part), 20) && near(fri.cost(part), 40));
const sum = (o) => Object.values(o).reduce((s, v) => s + v, 0), dated = [...closed.slice(0, 5), part, trade({ partial_closes: [{ id: 'q', qty: 4, price: 15, date: '2025-12-30', fees: 0, fees_mode: '$', basis: 10 }] })];
const curve = ctx.equitySeries(dated, []), months = ctx.realizedBy(dated, ctx._monthOf);
ok('months and weekdays add up to the profit curve, part sales included', near(sum(months), curve[curve.length - 1].pnl) && near(sum(ctx.realizedBy(dated, (d) => ctx.parseLocalDate(d).getDay())), sum(months)));
ok('each part sale counts in its own month', near(months['2025-12'], 20) && near(ctx.realizedTrades(dated, (d) => d.startsWith('2025-12'))[0].pnl, 20));
let html = ctx.moneyPanelHtml(ctx.state.trades, [acc]);
const syms = [...html.matchAll(/ins:sym:(\d+)/g)].map((m) => ctx.insightsList('ins:sym:' + m[1]));
ok('a symbol opens its open trades, cash opens nothing', syms.length === 3 && syms.every((s) => s.open && s.trades.length === 1 && s.trades[0].status === 'open'));
ctx.filterAccountId = 'other';
ok('only the chosen account is listed', ctx.insightsList('ins:hold:0').trades.length === 0);
ctx.filterAccountId = 'all';
const one = trade({ ticker: '<b>X', exit: 48, exit_date: '1970-01-03' });
const chart = pts([[1, 0], [2, 380], [3, 100], [4, 100]]);
html = ctx.dropPanelHtml(chart, [one]);
ok('the high point opens its day, a day without trades does not', /ins:day:1970-01-03/.test(html) && !/ins:day:1970-01-04/.test(html));
const at = (i) => ctx.dropNearest(vm(ctx, i));
function vm(c, i) { return 44 + i / 3 * (326 - 44 - 8); }
ok('a touch finds the nearest day', at(0) === 0 && at(1.1) === 1 && at(1.9) === 2 && ctx.dropNearest(-50) === 0 && ctx.dropNearest(999) === 3);
ok('it reads the day, the profit and the trade, safely', /03 Jan 1970/.test(ctx.dropReadHtml(1)) && /At your high/.test(ctx.dropReadHtml(1)) && /&lt;b&gt;X/.test(ctx.dropReadHtml(1)) && !/<b>X/.test(ctx.dropReadHtml(1)));
ok('and how far below the high it was', /280(\.00)? below your high/.test(ctx.dropReadHtml(2)) && /No trade closed/.test(ctx.dropReadHtml(2)));

// Trades saved without a sell or buy date
const an = load({ store: { tl_early: '1' }, appFns: ['renderAnalytics', 'monthlyPanelHtml'], extra: { renderTradesTable: () => '', statCard: () => '', cicon: () => '', filterAccountId: 'all' } }).ctx;
an.filterAccountId = 'all';
const long = trade({ ticker: 'LONGEST', entry_date: '2025-10-01' });
let crashed = '';
for (const list of [[trade({ exit_date: null }), trade({ exit_date: null }), long], [long, trade({ exit_date: null }), trade({})]]) for (const tab of ['overview', 'insights']) {
  an.state.trades = list; an._anTab = tab;
  try { an.renderAnalytics(); } catch (e) { crashed += tab + ': ' + e.message + '; '; }
}
ok('a closed trade without a sell date never breaks Analytics ' + crashed, !crashed);
html = an.holdingRangeHtml([trade({ ticker: 'NODATE', entry_date: '' }), trade({ ticker: 'NOSELL', exit_date: null }), trade({ ticker: 'BRIEF' }), long]);
ok('the longest and shortest trade keep their own symbol', /Longest<\/span><span class="n">LONGEST · 93 days/.test(html) && /Shortest<\/span><span class="n">BRIEF · 1 day</.test(html) && !/NODATE|NOSELL/.test(html));
ok('one trade has no longest or shortest', an.holdingRangeHtml([trade({})]) === '' && /BRIEF|Same day/.test(an.holdingRangeHtml([trade({ exit_date: '2026-01-01' }), trade({})])));

// At a glance
const gl = (list, accs = [acc]) => ctx.glancePanelHtml(list, list.filter((t) => t.status === 'closed'), accs);
ctx.state.trades = [...many, trade({ exit: 7.5, exit_date: '2026-01-05' }), open('BBB', 50)];
html = gl(ctx.state.trades);
ok('the summary: total profit, won and lost, best time, best day, biggest symbol', /\+\$25<\/span><small>total profit/.test(html) && /Profit factor<small>Won \$50, lost \$25<\/small>/.test(html) && />2 times</.test(html) && /ins:hold:1/.test(html) && /1 to 7 days/.test(html) && /ins:wd:5/.test(html) && /Friday/.test(html) && /ins:sym:0/.test(html) && /BBB/.test(html));
const half = trade({ ticker: 'HALF', status: 'open', exit: null, exit_date: null, qty: 10, original_qty: 10, partial_closes: [{ id: 'p', date: '2026-01-06', price: 19, qty: 1, fees: 0, fees_mode: '$' }] });
const withPart = [...many, half], monthsSum = Object.values(ctx.realizedBy(withPart, ctx._monthOf)).reduce((s, x) => s + x, 0);
ok('a part sale of an open trade counts, so the total equals Profit by month', near(monthsSum, 59) && /\+\$59<\/span><small>total profit/.test(gl(withPart)) && /From everything you sold, 6 trades\./.test(gl(withPart)));
ok('the times are short', ctx._insTimes(58.797) === '58.8 times' && ctx._insTimes(2.98) === '2.98 times' && ctx._insTimes(0.4) === '0.40 times' && ctx._insTimes(10) === '10 times');
ok('fewer than five closed trades: how many are left', /<b>3 of 5 closed trades\.<\/b> Close 2 more/.test(gl(many.slice(0, 3))) && !/ins-hero/.test(gl(many.slice(0, 3))));
const flat = gl(many.map((t) => ({ ...t, exit: 10 }))), worse = gl(many.map((t) => ({ ...t, exit: 9 })));
ok('no losing trade, or only break-even, never shows infinity', /No losses/.test(gl(many)) && !/Profit factor|Infinity|NaN|∞/.test(flat) && /\$0<\/span><small>total profit/.test(flat));
ok('losing more than winning is red, with no best time or day', /--red\)">-\$50<\/span>/.test(worse) && /0 times/.test(worse) && !/Best/.test(worse));
ok('a weekday list knows the day each trade was sold, part sales too', fri.soldOn(part) === '2026-01-02' && fri.label === 'Sold on Fridays');
ok('four trades on a day are not called the best day', ctx.bestWeekday(many.slice(0, 4)) === null && ctx.bestWeekday(many).n === 5);
ok('the account list is on Analytics too', /currentView === 'analytics'\) \{\n    if \(!state\.accounts\.length\)/.test(read('js/app.js')));

ok('choosing an account there draws the page again', /currentView === 'analytics'\) \{\n    renderMain\(\);/.test(read('js/app.js').split('function setAccountFilter(')[1].split('\n}\n')[0]));

const free = load({ store: { tl_early: '0' } }).ctx;
free.filterAccountId = 'all';
ok('no closed trades, no Pro: only the description', /See what makes you money/.test(free.renderInsights([], [])) && !/At a glance|ins-chart|dayChart/.test(free.renderInsights([], [])));
const tease = free.renderInsights([...many, trade({ exit: 2, exit_date: '2026-02-02' }), open('BBB', 5)], [...many, trade({ exit: 2, exit_date: '2026-02-02' })]);
ok('without Pro the results are blurred under their questions', (tease.match(/ins-tease/g) || []).length === 4 && /Your answers are ready/.test(tease) && />Get Pro</.test(tease) && !/At a glance|dayChart/.test(tease));
ok('and a tap anywhere on them only opens Pro', !/openMonthTradesModal|dropTouch|id="/.test(tease) && (tease.match(/onclick="openPro\(\)"/g) || []).length === 5 && (tease.match(/<button/g) || []).length === 5);
ok('the months are in Insights, beside the days of the week', /monthlyPanelHtml\(\) \+ weekdayPanelHtml\(/.test(read('js/insights.js')) && /id="monthChart"/.test(read('js/app.js').split('function monthlyPanelHtml()')[1].split('\n}\n')[0]));
ok('a question without an answer is left out', !/worst stretch/.test(free.renderInsights(many, many)) && /short or long/.test(free.renderInsights(many, many)));
const over = read('js/app.js').split('function renderAnalytics()')[1].split('\n}\n')[0].split("_anTab === 'insights') {")[1].split('  }\n').slice(1).join('');
ok('the free overview keeps its cards and has none of the Pro ones', /Win Rate/.test(over) && /ROI/.test(over) && /Top Performers/.test(over) && !/Profit Factor|dayChart|holdingRange|monthlyPanel|monthChart/.test(over));
{
  const src = read('js/app.js');
  ok('one style of profit bars in the whole app, in the colors of the theme', (src.match(/type: ?'bar'/g) || []).length === 1 && /typeChart = profitBars\(/.test(read('js/insights.js')) && !/#00d68f|#ff4d6d/.test(src));
  ok('Home has no breakdown charts, and the symbol chart is gone', !/symbolChart|typeChart|P&L by/.test(src + read('js/state.js')) && !/symbolChart/.test(read('js/insights.js')));
}
{
  const t2 = (o) => trade({ type: 'Swing Trade', ...o }), half2 = { ...part, type: 'Position' };
  const mix = [t2({ exit: 20 }), t2({ exit: 15 }), t2({ exit: 4, type: '' }), t2({ exit: 9, type: 'constructor' }), half2, open('OPN', 5, { type: 'Scalp' })];
  const ty = ctx.profitByType(mix);
  ok('profit by type: best first, part sales in, open trades out', ty.map((x) => x.name).join() === 'Swing Trade,Position,constructor,No type' && near(ty[1].sum, 20) && ty[0].list.length === 2);
  ok('it adds up to Profit by month', near(ty.reduce((s, x) => s + x.sum, 0), sum(ctx.realizedBy(mix, ctx._monthOf))));
  html = ctx.typePanelHtml(mix);
  ok('a bar opens its own trades', /typeChart/.test(html) && ctx.insightsList('ins:ty:0').label === 'Sold: Swing Trade' && ctx.insightsList('ins:ty:0').trades.length === 2 && near(ctx.insightsList('ins:ty:1').pnl(half2), 20));
  ok('one chosen type draws no chart', ctx.typePanelHtml([t2({}), t2({ type: '' })]) === '');
  const page = load({ store: { tl_early: '1' }, appFns: ['monthlyPanelHtml'], extra: { filterAccountId: 'all' } }).ctx, order = (h) => [...h.matchAll(/<div class="ins-head"><b>([^<]*)/g)].map((m) => m[1]).join();
  page.state.trades = mix;
  ok('months and weekdays come right after the summary, types last', order(page.renderInsights(mix, mix.filter((x) => x.status === 'closed'))) === 'At a glance,Profit by month,Profit by day of the week,Largest drop,Holding time,Where your money is,Profit by trade type');
  ok('without Pro the months are the first question', /Your answers are ready[\s\S]*?ins-tease[^>]*><b>Which months and days/.test(free.renderInsights(mix, mix.filter((x) => x.status === 'closed'))));
}
done();
