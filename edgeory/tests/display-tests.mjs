import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(__dirname, '..', 'js', 'sanitize.js'), 'utf8');

function extractFunction(src, name) {
  const marker = 'function ' + name + '(';
  const start = src.indexOf(marker);
  if (start < 0) throw new Error('Function not found: ' + name);
  let i = src.indexOf('{', start), depth = 0, quote = null, prev = '';
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === quote && prev !== '\\') quote = null;
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) { i++; break; }
    prev = c;
  }
  return src.slice(start, i);
}

const sandbox = {};
vm.createContext(sandbox);
['fmtReportNum', 'fmtReportQty', 'closeEventLabel'].forEach(function (fn) {
  vm.runInContext(extractFunction(html, fn) + '\nthis.' + fn + '=' + fn + ';', sandbox);
});
const { fmtReportNum, fmtReportQty, closeEventLabel } = sandbox;

let passed = 0, failed = 0;
function assert(name, condition) {
  if (condition) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name); }
}

console.log('Edgeory — report display formatting tests\n');

// fmtReportNum: thousands separators + 2 decimals, keeps sign
assert('fmtReportNum(100000) => "100,000.00"', fmtReportNum(100000) === '100,000.00');
assert('fmtReportNum(-5778.01) => "-5,778.01"', fmtReportNum(-5778.01) === '-5,778.01');
assert('fmtReportNum(1234.5) => "1,234.50"', fmtReportNum(1234.5) === '1,234.50');
assert('fmtReportNum(0) => "0.00"', fmtReportNum(0) === '0.00');
assert('fmtReportNum(999.99) has no comma', fmtReportNum(999.99) === '999.99');

// fmtReportQty: separators, trims trailing zeros
assert('fmtReportQty(1500) => "1,500"', fmtReportQty(1500) === '1,500');
assert('fmtReportQty(12.5) => "12.5"', fmtReportQty(12.5) === '12.5');
assert('fmtReportQty(189.054) => "189.054"', fmtReportQty(189.054) === '189.054');

// closeEventLabel: final sell on a closed trade is CLOSE, others PARTIAL CLOSE
assert('full close on closed trade => CLOSE',
  closeEventLabel({ status: 'closed', partial_closes: [{}] }, 0) === 'CLOSE');
assert('sell on still-open trade => PARTIAL CLOSE',
  closeEventLabel({ status: 'open', partial_closes: [{}] }, 0) === 'PARTIAL CLOSE');
assert('earlier of two sells => PARTIAL CLOSE',
  closeEventLabel({ status: 'closed', partial_closes: [{}, {}] }, 0) === 'PARTIAL CLOSE');
assert('final of two sells on closed trade => CLOSE',
  closeEventLabel({ status: 'closed', partial_closes: [{}, {}] }, 1) === 'CLOSE');

// Buttons on green, and the symbol suggestions in the trade form (owner's phone test, 30 Dec 2026).
const css = readFileSync(join(__dirname, '..', 'css', 'app.css'), 'utf8');
const appSrc = readFileSync(join(__dirname, '..', 'js', 'app.js'), 'utf8');
const lum = (hex) => {
  const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
[':root', 'body.light', 'body.green'].forEach((theme) => {
  const block = css.slice(css.indexOf(theme + ' {'));
  const a = lum(/--green:(#[0-9a-f]+)/i.exec(block)[1]), b = lum(/--on-green:(#[0-9a-f]+)/i.exec(block)[1]);
  assert('text on green buttons is readable in ' + theme, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5);
});
assert('a form field cannot be widened by its suggestions', /\.form-grid>\.field\{min-width:0;?\}/.test(css));

const els = { tickerSuggest: { style: {} }, didYouMean: { style: {}, innerHTML: '' } };
const tick = { document: { getElementById: (id) => els[id] || null }, esc: String };
vm.createContext(tick);
vm.runInContext("var _tickerMatches = [], _tickerNames = ['ZS', 'MSTR', 'ARM', 'HIMS'];\n" +
  ['onTickerInput', 'hideTickerSuggest', 'tickerDistance'].map((n) => extractFunction(appSrc, n)).join('\n'), tick);
const hint = (v) => { els.didYouMean.innerHTML = ''; tick.onTickerInput({ value: v }); return els.didYouMean.innerHTML.replace(/<[^>]*>/g, ''); };
assert('MU is not taken for ZS', hint('MU') === '');
assert('one wrong letter still gets a suggestion', hint('HINS') === 'Did you mean HIMS?');
assert('two wrong letters get none', hint('HXXS') === '');
assert('a symbol already in the journal gets none', hint('ARM') === '');

// A trade closed in the edit form after a part sale keeps its last shares in qty.
assert('a closed trade never says there are shares left to sell', /if \(isOpen && remainingQty > 0 && evs\.length > 1\) \{\s+var feeVal/.test(extractFunction(readFileSync(join(__dirname, '..', 'js', 'app.js'), 'utf8'), 'openTradeDetail')));

// A restored backup brings its theme: the screen must change at once, not after a restart.
{
  const painted = [], kept = {};
  const noop = () => {};
  const box = { sanitizeState: (x) => x, applyLoadedState: () => true, sanitizePrefs: (x) => x, applyTheme: (t) => painted.push(t),
    applyFontSize: noop, save: noop, renderSidebar: noop, renderMain: () => painted.push('drawn'), showToast: noop,
    localStorage: { setItem: (k, v) => { kept[k] = v; }, removeItem: noop } };
  vm.createContext(box);
  vm.runInContext(extractFunction(readFileSync(join(__dirname, '..', 'js', 'app.js'), 'utf8'), 'applyBackupText'), box);
  box.applyBackupText(JSON.stringify({ state: { accounts: [], trades: [] }, prefs: { theme: 'light', currency: 'EUR' } }), true);
  assert('restoring a backup paints its theme before the page is drawn', painted.join() === 'light,drawn' && kept.tl_currency === 'EUR');
  painted.length = 0;
  box.applyBackupText(JSON.stringify({ state: { accounts: [], trades: [] } }), true);
  assert('an old backup without a theme leaves the theme alone', painted.join() === 'drawn');
}

console.log(`\nPassed: ${passed}`);
console.log(`Failed: ${failed}`);
if (failed) process.exit(1);
