// Loads the app's real scripts (no DOM) for the Pro, Insights and Drive tests.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = read('js/app.js');
export const fn = (name) => { const a = app.indexOf('function ' + name + '('); if (a < 0) throw new Error('no ' + name); return app.slice(a, app.indexOf('\n}\n', a) + 3); };

export function load({ store = {}, plugins = null, state = { accounts: [], trades: [] }, extra = {}, appFns = [] } = {}) {
  const log = [], on = {};
  const ctx = {
    addEventListener: (k, f) => { on[k] = f; },
    console, Promise, JSON, Math, Date, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isNaN, isFinite, Infinity,
    encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    document: { hidden: false, getElementById: () => null, addEventListener() {} },
    ...extra,
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  if (plugins) ctx.Capacitor = { isNativePlatform: () => true, Plugins: plugins };
  vm.createContext(ctx);
  for (const f of ['state', 'icons', 'storage', 'finance', 'sanitize']) vm.runInContext(read('js/' + f + '.js'), ctx);
  const theme = read('js/theme.js'), nf = theme.indexOf('function normalizeFontSize(');
  vm.runInContext(theme.slice(nf, theme.indexOf('\n}\n', nf) + 3), ctx);
  const needed = ['isNativeApp', 'moreItem', 'saveSheetRow', 'accountTracksCash', 'calcAccountCash', 'realizedEquityEvents', 'stripPhotos', 'buildBackup', 'getJournals', ...appFns];
  vm.runInContext(needed.filter((n) => app.includes('function ' + n + '(')).map(fn).join('\n'), ctx);
  Object.assign(ctx, { _modalStack: [], closeModal() {}, renderMain: () => log.push(['render']), setView: (v) => { ctx.currentView = v; log.push(['view', v]); },
    showToast: (m, t) => log.push(['toast', m, t]), showSaveSheet: (t, b) => log.push(['sheet', t, b]), confirmSheet: (o, cb) => { log.push(['confirm', o.title]); cb(); },
    applyBackupText: (t, quiet) => log.push(['restored', t, !!quiet]) }, extra);
  for (const f of ['equity', 'pro', 'insights', 'drive-backup']) vm.runInContext(read('js/' + f + '.js'), ctx);
  Object.assign(ctx.state, state);
  return { ctx, store, log, on };
}

export function checker(title) {
  let passed = 0, failed = 0;
  console.log(title + '\n');
  return {
    ok(name, cond) { if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name); } },
    done() { console.log(`\n${passed} passed, ${failed} failed`); if (failed) process.exit(1); },
  };
}
