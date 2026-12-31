// First page of the PDF report (real js/report-page.js). Invented trades.
import { load, checker, read, fn } from './pro-helper.mjs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const { ok, done } = checker('Edgeory — PDF report first page tests');
const near = (a, b) => Math.abs(a - b) < 0.01;
let n = 0;
const T = (o) => ({ id: 't' + ++n, accountId: 'a', ticker: 'AAA', direction: 'Long', status: 'closed', entry: 10, exit: 11, qty: 10, original_qty: 10, entry_date: '2026-01-05', exit_date: '2026-02-10', fees: 0, fees_mode: '$', add_buys: [], partial_closes: [], ...o });
const { ctx } = load({ store: { tl_early: '1' } });
const XLSX = createRequire(import.meta.url)('../xlsx.full.min.js'); ctx.XLSX = XLSX;
vm.runInContext(['reportData', 'reportPeriodLabel', 'reportFeeText'].map(fn).join('\n') + '\n' + read('js/report-page.js'), ctx);
const R = (trades, from = '', to = '') => { ctx.state.trades = trades; return ctx.reportData({ accId: 'all', from, to }); };
const sum = (a) => a.reduce((s, x) => s + x, 0);

const list = [T({ exit: 20, fees: 2 }), T({ exit: 5, exit_date: '2026-02-10', ticker: 'BBB' }), T({ exit: 30, exit_date: '2026-05-01', ticker: 'aaa' }), T({ exit: 10, exit_date: '2026-05-02', ticker: 'CCC' })];
let r = R(list), s = ctx.reportSummary(r);
ok('the line ends at the profit of the report', near(s.line.at(-1).v, r.pnl) && near(r.pnl, 98 - 50 + 200));
ok('it starts at zero and has one point per day', s.line[0].v === 0 && new Set(s.line.map((p) => p.t)).size === s.line.length && near(s.line[1].v, 48));
ok('the months add up to the profit, empty ones included', s.bars.map((b) => b.key).join() === '2026-02,2026-03,2026-04,2026-05' && near(sum(s.bars.map((b) => b.v)), r.pnl) && s.bars[1].v === 0);
ok('wins, losses and averages; break-even is neither', s.wins === 2 && s.losses === 1 && near(s.avgWin, 149) && near(s.avgLoss, -50));
ok('one symbol whatever its case, best first, losers only in worst', s.best.map((x) => x.name + x.n).join() === 'AAA2' && s.worst.map((x) => x.name).join() === 'BBB');

// Sold in two parts, in two periods, with a fee on each.
const part = T({ qty: 6, exit: 12, exit_date: '2026-03-20', fees: 3, partial_closes: [{ id: 'p', qty: 4, price: 15, date: '2026-01-20', fees: 1, fees_mode: '$', basis: 10 }] });
r = R([part], '2026-01-01', '2026-01-31'); s = ctx.reportSummary(r);
ok('a part sale counts only its own profit and fee', near(s.fees, 1) && near(s.line.at(-1).v, r.pnl) && near(r.pnl, 19) && s.wins + s.losses === 0);
ok('the line covers the period, not more', s.line[0].t === Date.parse('2026-01-01T12:00:00Z') && s.line.at(-1).t === Date.parse('2026-01-31T12:00:00Z'));
const march = ctx.reportSummary(R([part], '2026-03-01', '2026-03-31')).fees;
ok('the rest of the fees fall in the other period', near(march, 3) && near(march + 1, ctx.calcTradeFees(part)));
s = ctx.reportSummary(R([T({ exit_date: '2020-03-01' }), T({ exit_date: '2026-03-01', exit: 4 })]));
ok('several years become one bar a year', s.byYear && s.bars.length === 7 && s.bars[0].key === '2020' && near(s.bars[6].v, -60));
ok('scales hold zero and every value', [[0, 0], [-5, -1], [3, 9000], [-0.2, 0.3], [-1500, 800]].every(([a, b]) => { const [lo, hi, st] = ctx.reportAxis(a, b); return lo <= Math.min(0, a) && hi >= Math.max(0, b) && st > 0 && (hi - lo) / st <= 6.01; }));

// The page itself, drawn with the app's real PDF library.
const { jsPDF } = createRequire(import.meta.url)('../jspdf.umd.min.js');
const draw = (rep, name = 'All Accounts') => { const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }); let off = 0; const real = doc.text.bind(doc);
  doc.text = (t, x, y, o) => { const w = doc.getTextWidth(String(t)), a = o && o.align, l = a === 'right' ? x - w : a === 'center' ? x - w / 2 : x; if (l < 9 || l + w > 288 || y > 200 || /NaN|undefined|Infinity/.test(String(t))) { off++; console.log('    ', t, l, l + w); } return real(t, x, y, o); };
  ctx.drawReportSummary(doc, rep, name); return { off, pages: doc.internal.getNumberOfPages() }; };
const cases = { usual: R(list), 'one trade': R([T({})]), 'part sale only': R([part], '2026-01-01', '2026-01-31'), 'only losses': R([T({ exit: 1 })]), 'huge numbers': R([T({ exit: 98765432.1, qty: 1000, original_qty: 1000 }), T({ entry: 98765432.1, exit: 1, ticker: 'LONGESTSYMBOLNAME.XYZ' })]), 'break-even': R([T({ exit: 10 })]), 'long history': R(Array.from({ length: 30 }, (_, i) => T({ exit_date: 1995 + i + '-03-01' }))), 'two years': R([T({ exit_date: '2025-01-03' }), T({ exit_date: '2026-12-03' })]) };
for (const [name, rep] of Object.entries(cases)) { const d = draw(rep, 'A very long account name, sixty characters at the most, really'); ok('drawn on one page with nothing cut off: ' + name, d.off === 0 && d.pages === 1); }
// The Excel file, written and read back.
const book = (rep) => { const wb = XLSX.utils.book_new(); ctx.reportSheets(rep, 'Main').forEach(([n2, ws]) => XLSX.utils.book_append_sheet(wb, ws, n2)); return XLSX.read(XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }), { type: 'base64', cellNF: true }); };
const openT = T({ status: 'open', exit: null, exit_date: null, ticker: 'OPN' });
r = R([...list, openT]); let wb = book(r); const rows = (name) => XLSX.utils.sheet_to_json(wb.Sheets[name]);
ok('a summary, then one table a sheet', wb.SheetNames.join() === 'Summary,Trades,By month,By symbol,Open positions');
ok('trades, months and symbols each add up to the profit', [['Trades'], ['By month'], ['By symbol']].every(([n2]) => near(sum(rows(n2).map((x) => x['Net P&L (USD)'])), r.pnl)) && rows('Trades').length === 4);
ok('fees are numbers that add up to the summary', rows('Trades').every((x) => typeof x['Fees (USD)'] === 'number') && near(sum(rows('Trades').map((x) => x['Fees (USD)'])), wb.Sheets.Summary.B13.v) && wb.Sheets.Summary.A13.v === 'Fees paid (USD)');
ok('dates are real dates', wb.Sheets.Trades.F2.t === 'n' && XLSX.SSF.format('yyyy-mm-dd', wb.Sheets.Trades.F2.v) === '2026-02-10' && /yyyy/.test(wb.Sheets.Trades.F2.z));
ok('nothing but trades under the trades, with filters on', wb.Sheets.Trades['!ref'] === 'A1:N5' && wb.Sheets.Trades['!autofilter'].ref === 'A1:N5');
ok('the summary has the numbers of the report', wb.Sheets.Summary.B6.v === r.pnl && wb.Sheets.Summary.B8.v === 4);
wb = book(R([T({ ticker: '=1+1', notes: '=HYPERLINK("http://x")' })]));
ok('text from the user is never a formula', !Object.values(wb.Sheets.Trades).some((c) => c && c.f) && wb.Sheets.Trades.A2.t === 's');
ok('only open positions: no empty sheets', book(R([openT])).SheetNames.join() === 'Summary,Open positions');
ok('the logo is a small image inside the app', /^data:image\/jpeg;base64,/.test(ctx.REPORT_LOGO) && ctx.REPORT_LOGO.length < 20000);
const app = read('js/app.js'), pdf = app.slice(app.indexOf('function exportPDF('), app.indexOf('function getBackupSizeKB'));
ok('the table of every trade still follows', pdf.indexOf('drawReportSummary(') > 0 && pdf.indexOf('drawReportSummary(') < pdf.indexOf("table('Realized in this period'"));
ok('the new file is loaded and works offline', /js\/report-page\.js/.test(read('index.html')) && /js\/report-page\.js/.test(read('sw.js')));
ok('free users see how many reports are left', /triesText\('report', 'report', 'reports'\)/.test(app.slice(app.indexOf('function openReportModal('), app.indexOf('function reportSelection('))));
done();
