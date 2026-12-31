// "Save to phone" and the backup sheet: the real functions from js/app.js with a stub phone.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
let passed = 0, failed = 0;
function assert(name, cond) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name); }
}
const part = (from, to) => app.slice(app.indexOf(from), app.indexOf(to, app.indexOf(from)));
const code = part('function canSaveToPhone()', 'function reportFeeText(') + part('function getBackupSizeKB(', 'function _readErrText(');

async function phone({ native = true, plugin = true, save = () => Promise.resolve({ saved: true }), photos = 0, pro = true } = {}) {
  const log = [], store = {}, els = {};
  const el = () => ({ set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; }, textContent: '' });
  const Plugins = { Filesystem: {
    writeFile: (o) => { log.push(['write', o.path, o.directory]); return Promise.resolve({ uri: 'x' }); },
    deleteFile: (o) => { log.push(['delete', o.path]); return Promise.resolve(); } } };
  if (plugin) Plugins.SaveFile = { save: (o) => { log.push(['save', o.name, o.mime]); return save(); } };
  const ctx = {
    window: { Capacitor: { Plugins } }, isNativeApp: () => native,
    state: { accounts: [{ id: 'a' }], trades: [{ id: 't', photos: Array(photos).fill('data:x') }] },
    document: { getElementById: (id) => (els[id] ??= el()), createElement: el, body: { appendChild() {} } },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    openModal: (id) => log.push(['open', id]), closeModal: () => {}, showToast: (m, t) => log.push(['toast', t]),
    saveFileSmart: (n) => { log.push(['share', n]); return Promise.resolve(true); },
    moreItem: (click, i, label) => '<b onclick="' + click + '">' + label + '</b>', icon: () => '',
    plural: (n, a, b) => n + ' ' + (n === 1 ? a : b), localDateStr: () => '2026-12-31', normalizeFontSize: (v) => v, currCode: () => 'USD',
    isPro: () => pro, countTry: (k) => log.push(['try', k]), currentView: 'x', renderMain() {}, btoa, unescape, encodeURIComponent, JSON, Math, Date, Promise,
  };
  vm.runInNewContext(code, ctx);
  const settle = () => new Promise((r) => setTimeout(r, 5));
  return { ctx, log, store, sheet: () => els.saveSheetBody.html, has: (k) => log.some((l) => l[0] === k), settle };
}

let p = await phone();
p.ctx.backupData();
assert('the backup sheet offers the phone and sharing', /startBackup\(true\)/.test(p.sheet()) && /startBackup\(false\)/.test(p.sheet()));
assert('no photo switch without photos', !/Include photos/.test(p.sheet()));
p.ctx.startBackup(true); await p.settle();
assert('the file is written, saved, then removed from the cache', p.log.filter((l) => ['write', 'save', 'delete'].includes(l[0])).map((l) => l[0]).join() === 'write,save,delete');
assert('it keeps its name and type', p.log.some((l) => l[0] === 'save' && l[1] === 'edgeory-backup-trades-2026-12-31.json' && l[2] === 'application/json'));
assert('a saved backup sets the last backup date', p.store.tl_last_backup === '2026-12-31');

p = await phone({ save: () => Promise.resolve({ saved: false }) });
p.ctx.backupData(); p.ctx.startBackup(true); await p.settle();
assert('cancelling is not a backup, shows no message and leaves no copy', !p.store.tl_last_backup && !p.has('toast') && p.has('delete'));

p = await phone({ save: () => Promise.reject(new Error('full')) });
p.ctx.backupData(); p.ctx.startBackup(true); await p.settle();
assert('a failed save is not a backup and says so', !p.store.tl_last_backup && p.log.some((l) => l[0] === 'toast' && l[1] === 'error') && p.has('delete'));

p = await phone({ photos: 2 });
p.ctx.backupData();
assert('photos are included at first', /aria-checked="true"/.test(p.sheet()) && /2 photos/.test(p.sheet()));
p.ctx.startBackup(false); await p.settle();
assert('sharing still works, with photos', p.log.some((l) => l[0] === 'share' && l[1] === 'edgeory-backup-full-2026-12-31.json'));
p.ctx.backupData(); vm.runInNewContext('_backupPhotos=!_backupPhotos;renderBackupSheet()', p.ctx);
p.ctx.startBackup(true); await p.settle();
assert('photos can be left out', p.log.some((l) => l[0] === 'save' && /-trades-/.test(l[1])));

p = await phone({ plugin: false }); p.ctx.backupData();
assert('without the plugin only sharing is offered', !/startBackup\(true\)/.test(p.sheet()) && /Share/.test(p.sheet()));
p = await phone({ native: false }); p.ctx.backupData();
assert('the web app offers a download', /Download/.test(p.sheet()) && !/Save to phone/.test(p.sheet()));
p.ctx.saveReport('r.pdf', 'x', 'application/pdf');
await p.settle();
assert('a web report downloads straight away and counts one try', p.has('share') && p.log.filter((l) => l[0] === 'try').length === 1);

p = await phone(); p.ctx.saveReport('r.pdf', 'x', 'application/pdf');
assert('a phone report asks first', /sendReport\(true\)/.test(p.sheet()) && !p.has('save') && !p.has('share'));
p.ctx.sendReport(true); await p.settle();
assert('then saves the report', p.log.some((l) => l[0] === 'save' && l[1] === 'r.pdf' && l[2] === 'application/pdf') && !p.store.tl_last_backup);

assert('a saved report counts one try', p.log.filter((l) => l[0] === 'try' && l[1] === 'report').length === 1);
p = await phone({ save: () => Promise.resolve({ saved: false }) }); p.ctx.saveReport('r.pdf', 'x', 'application/pdf'); p.ctx.sendReport(true); await p.settle();
assert('a cancelled report costs nothing', !p.has('try'));

p = await phone({ pro: false }); p.ctx.backupData();
assert('without Pro the backup is saved to the phone only', /startBackup\(true\)/.test(p.sheet()) && !/startBackup\(false\)/.test(p.sheet()));
p = await phone({ pro: false, plugin: false }); p.ctx.backupData();
assert('but never left with no way to save', /startBackup\(false\)/.test(p.sheet()));
p = await phone({ pro: false, native: false }); p.ctx.backupData();
assert('the web app still downloads without Pro', /Download/.test(p.sheet()));

console.log(`\nPassed: ${passed}`);
console.log(`Failed: ${failed}`);
if (failed) process.exit(1);
