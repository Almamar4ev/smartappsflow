// Automatic backup (real js/drive-backup.js) against a small Drive kept in memory.
import { load, checker, read } from './pro-helper.mjs';
const { ok, done } = checker('Edgeory — Drive backup tests');
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const T = (i) => ({ id: 't' + i, accountId: 'a', ticker: 'AAA', direction: 'Long', status: 'open', entry: 10, qty: 1, original_qty: 1, entry_date: '2026-01-01', photos: ['data:p' + i], add_buys: [], partial_closes: [] });
const trades = (n) => Array.from({ length: n }, (_, i) => T(i));

function phone({ n = 3, files = [], cfg = { email: 'me@example.com', auto: true, photos: false }, pro = '1', auth = {}, http = {} } = {}) {
  const calls = [], fs = files.map((f) => ({ ...f })); let up = null, id = 0, tokens = 0;
  const res = (status, body, headers = {}) => Promise.resolve({ ok: status < 300, status, headers: { get: (k) => headers[k] ?? null }, json: () => Promise.resolve(body), text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body ?? '')) });
  const fetch = (url, o = {}) => {
    if (o.mode === 'no-cors') return http.down ? Promise.reject(new TypeError('net')) : res(0, '');
    const u = new URL(url), method = o.method || 'GET', key = u.pathname.split('/files/')[1];
    calls.push({ method, url, token: o.headers.Authorization, body: o.body });
    if (http.fail) { const r = http.fail(method, u, o); if (r === 'offline') return Promise.reject(new TypeError('net')); if (r) return res(r[0], r[1]); }
    if (method === 'GET' && !key) return res(200, { files: fs.slice().sort((a, b) => (a.modifiedTime < b.modifiedTime ? 1 : -1)) });
    if (method === 'GET') return res(200, fs.find((f) => f.id === key).body);
    if (method === 'DELETE') { fs.splice(fs.findIndex((f) => f.id === key), 1); return res(204); }
    if (method === 'PUT') { const m = up; up = null; if (m.id) Object.assign(fs.find((f) => f.id === m.id), m.meta, { body: o.body }); else fs.push({ id: 'n' + ++id, modifiedTime: new Date().toISOString(), ...m.meta, body: o.body }); return res(200, { id: m.id || 'n' + id }); }
    up = { id: key, meta: JSON.parse(o.body) };
    return res(200, null, { Location: 'https://www.googleapis.com/upload/session' });
  };
  const DriveAuth = { chooseAccount: () => Promise.resolve({ email: 'me@example.com' }), token: (o) => { calls.push({ auth: o }); return Promise.resolve({ token: 'k' + ++tokens }); }, clearToken: (o) => { calls.push({ clear: o.token }); return Promise.resolve(); }, ...auth };
  const store = { tl_early: '0', tl_drive_device: 'phone00001' }; if (pro) store.tl_pro = pro; if (cfg) store.tl_drive = JSON.stringify(cfg);
  const p = load({ store, plugins: { DriveAuth }, state: { accounts: [{ id: 'a', name: 'A', type: 'cash', startingCapital: 100, transactions: [] }], trades: trades(n) }, extra: { fetch } });
  return { ...p, calls, fs, cfg: () => JSON.parse(store.tl_drive || 'null'), web: () => calls.filter((c) => c.method) };
}
const today = load().ctx.today(), file = (id, day, device, n) => ({ id, name: 'edgeory-' + device + '-' + day + '.json', modifiedTime: day + 'T20:00:00Z', appProperties: { device, day, trades: String(n), accounts: '1' } });

let p = phone(); ok('a backup is made', (await p.ctx.driveBackup(false)) === 'done' && p.fs.length === 1);
const saved = JSON.parse(p.fs[0].body);
ok('the file is a normal Edgeory backup with every trade', saved.version === 'tl_v3' && saved.state.trades.length === 3 && saved.state.accounts.length === 1);
ok('it goes to the hidden app folder', p.fs[0].parents[0] === 'appDataFolder' && p.web()[0].url.includes('spaces=appDataFolder'));
ok('photos stay out unless chosen', saved.state.trades.every((t) => !t.photos.length) && p.ctx.state.trades[0].photos.length === 1);
ok('no account, token or Pro mark inside the file', !/example\.com|"k1"|tl_early|tl_pro/.test(p.fs[0].body));
ok('time and counts are remembered', p.cfg().trades === 3 && !!p.cfg().last && !p.cfg().error);
let before = p.web().length;
ok('nothing changed: nothing is sent', (await p.ctx.driveBackup(false)) === 'same' && p.web().length === before);
p.ctx.state.rev = 99; p.ctx.state.updatedAt = 'x'; p.ctx.state.activeAccountId = 'zz';
ok('counters and the chosen account are not a change', (await p.ctx.driveBackup(false)) === 'same');
p.ctx.state.trades.push(T(9)); await p.ctx.driveBackup(false);
ok('a second backup of the day replaces the first', p.fs.length === 1 && JSON.parse(p.fs[0].body).state.trades.length === 4);
p.store.tl_journals = JSON.stringify({ '2026-01-01': { date: '2026-01-01', notes: 'hello' } });
ok('a journal entry counts as a change', (await p.ctx.driveBackup(false)) === 'done' && /hello/.test(p.fs[0].body));
p.ctx.state.trades = trades(1); await p.ctx.driveBackup(false);
ok('losing most trades keeps the good copy of the day', p.fs.length === 2 && p.fs.some((f) => JSON.parse(f.body).state.trades.length === 4));
p.ctx.state.trades = []; before = p.web().length;
ok('an empty journal is never backed up', (await p.ctx.driveBackup(true)) === 'empty' && p.web().length === before);

p = phone({ cfg: { email: 'me@example.com', auto: true, photos: true } }); await p.ctx.driveBackup(false);
ok('photos go when chosen', JSON.parse(p.fs[0].body).state.trades[0].photos.length === 1 && p.fs[0].appProperties.photos === '1');

const old = ['01', '02', '03', '04', '05', '06'].map((d, i) => file('o' + i, '2026-01-' + d, 'phone00001', 3));
p = phone({ files: [...old, file('x', '2020-01-01', 'otherphone', 9)] }); await p.ctx.driveBackup(false);
ok('the last 5 days of this phone are kept', p.fs.filter((f) => f.appProperties.device === 'phone00001').map((f) => f.appProperties.day).join() === ['2026-01-03', '2026-01-04', '2026-01-05', '2026-01-06', today].join());
ok("another phone's file is left alone", p.fs.some((f) => f.id === 'x'));
p = phone({ files: old, http: { fail: (m) => (m === 'PUT' ? [500, ''] : null) } }); await p.ctx.driveBackup(false).catch(() => {});
ok('a failed upload deletes nothing and is remembered', p.fs.length === 6 && p.cfg().error === 'server' && !p.cfg().last);

const kind = async (o) => { const q = phone(o); let e; await q.ctx.driveBackup(false).catch((x) => { e = x; }); return [e && e.kind, q]; };
ok('no internet', (await kind({ http: { fail: () => 'offline' } }))[0] === 'offline');
ok('a full Drive', (await kind({ http: { fail: (m) => (m === 'POST' ? [403, '{"reason":"storageQuotaExceeded"}'] : null) } }))[0] === 'full');
let [k, q] = await kind({ auth: { token: () => Promise.resolve({ needsConsent: true }) } });
ok('Google asks again: shown, never opened by itself', k === 'consent' && (q.ctx.currentView = 'drive', /Connect again/.test(q.ctx.renderDrive())));
[k, q] = await kind({ http: { down: true }, auth: { token: () => Promise.resolve({ needsConsent: true }) } });
ok('no internet is never shown as a lost account', k === 'offline' && q.cfg().error === 'offline' && (q.ctx.currentView = 'drive', /Waiting for internet/.test(q.ctx.renderDrive()) && /No internet connection/.test(q.ctx.renderDrive()) && !/Connect again/.test(q.ctx.renderDrive())));
ok("Google's own network error says the same", (await kind({ auth: { token: () => Promise.reject({ code: '7' }) } }))[0] === 'offline' && (await kind({ auth: { token: () => Promise.reject({ code: '8' }) } }))[0] === 'google');
q.ctx.clearTimeout(q.ctx._drive.timer); q.ctx._drive.timer = null; q.on.online();
ok('when the internet is back it tries again', q.ctx._drive.timer !== null); q.ctx.clearTimeout(q.ctx._drive.timer);
p = phone(); p.on.online(); ok('and plans nothing when nothing was waiting', p.ctx._drive.timer === null);
let first = true; p = phone({ http: { fail: () => { if (first) { first = false; return [401, '']; } } } });
ok('an expired token is replaced once', (await p.ctx.driveBackup(false)) === 'done' && p.calls.some((c) => c.clear === 'k1') && p.web().at(-1).token === 'Bearer k2');
[k, q] = await kind({ http: { fail: () => [401, ''] } });
ok('and not forever', k === 'consent' && q.web().length === 2);
ok('the token is never stored', !/k\d"/.test(JSON.stringify(q.store)));

// Free since before Pro: the right follows the user's Google Drive to a new phone.
p = phone(); await p.ctx.driveBackup(true); ok('a buyer is not marked as an early user', !('early' in p.fs[0].appProperties));
p.store.tl_early = '1'; await p.ctx.driveBackup(true);
ok('an early user is, outside the backup text', p.fs[0].appProperties.early === '1' && !/early/.test(p.fs[0].body));
const marked = p.fs;
p = phone({ n: 0, files: marked, cfg: null, pro: null }); ok('a new phone starts without Pro', !p.ctx.isPro());
await p.ctx.driveRestore(); ok('opening the backups in Drive gives it back', p.ctx.isPro() && p.store.tl_early === '1');
p = phone({ n: 0, files: [file('z', '2026-01-01', 'otherphone', 3)], cfg: null, pro: null }); await p.ctx.driveRestore();
ok("someone else's backups give nothing", !p.ctx.isPro() && p.store.tl_early === '0');
p = phone({ pro: null }); ok('no Pro: nothing is sent', (await p.ctx.driveBackup(true)) === 'off' && p.web().length === 0);
p.ctx.driveTouch(); ok('and nothing is planned', p.ctx._drive.timer === null);
p = phone({ cfg: { email: 'me@example.com', auto: false } }); p.ctx.driveTouch(); p.ctx.driveFlush(); await tick();
ok('switched off: only "Back up now" sends', p.web().length === 0 && (await p.ctx.driveBackup(true)) === 'done');
p = phone(); p.ctx.indexedDB = {}; p.ctx._dbReady = false;
ok('it waits until everything is loaded', (await p.ctx.driveBackup(true)) === 'off');
p = phone(); p.ctx.save(); ok('a change plans a backup', p.ctx._drive.timer !== null); p.ctx.driveFlush(); await tick(20);
ok('leaving the app sends it now', p.fs.length === 1 && p.ctx._drive.timer === null);
p = phone(); const one = p.ctx.driveBackup(false); p.ctx.driveBackup(false); await one;
ok('two at once make one file, then a later look', p.fs.length === 1 && p.ctx._drive.timer !== null); p.ctx.clearTimeout(p.ctx._drive.timer);

const there = { ...file('f1', '2026-02-02', 'otherphone', 7), body: '{"b":1}' };
p = phone({ n: 0, cfg: null, files: [there] }); await p.ctx.driveConnect();
ok('new phone: the backup is offered', p.log.some((l) => l[0] === 'sheet' && l[1] === 'Backup found' && />7</.test(l[2])) && p.fs.length === 1);
await p.ctx.driveFoundRestore(); ok('one tap restores it', p.log.some((l) => l[0] === 'restored' && l[1] === '{"b":1}' && l[2] === true));
p.ctx.state.trades = trades(1); await p.ctx.driveFoundRestore();
ok('with trades here it asks first', p.log.at(-1)[0] === 'restored' && p.log.at(-1)[2] === false);
p = phone({ cfg: null, files: [there] }); await p.ctx.driveConnect();
ok('a phone with trades backs up beside the other file', p.fs.length === 2 && !p.log.some((l) => l[0] === 'sheet') && p.cfg().email === 'me@example.com');
p = phone({ cfg: null, auth: { chooseAccount: () => Promise.resolve({ cancelled: true }) } }); await p.ctx.driveConnect();
ok('backing out of the account list changes nothing', !p.cfg() && !p.log.some((l) => l[0] === 'toast'));
p = phone({ pro: null, cfg: null, files: [there] }); await p.ctx.driveRestore();
ok('restoring works without Pro and connects nothing', p.log.some((l) => l[0] === 'sheet' && /7 trades/.test(l[2])) && !p.cfg());
const sheetOf = (x) => x.log.filter((l) => l[0] === 'sheet').at(-1);
p = phone({ pro: null, cfg: null, files: [] }); await p.ctx.driveRestore();
ok('restoring with no backup there says so, with the account', sheetOf(p)[1] === 'No backup found' && /me@example\.com/.test(sheetOf(p)[2]) && /driveRestore\(true\)/.test(sheetOf(p)[2]) && /restoreFromFile/.test(sheetOf(p)[2]) && !p.ctx._drive.busy);
p = phone({ pro: null, cfg: null, auth: { chooseAccount: () => Promise.resolve({ cancelled: true }) } }); await p.ctx.driveRestore();
ok('closing the account list while restoring is answered too', sheetOf(p)[1] === 'Google Drive is not connected' && !p.ctx._drive.busy);
for (const [name, answer, title, text] of [['closing the permission screen', { cancelled: true }, 'Google Drive is not connected', /permission/], ['no Drive permission', { refused: true }, 'Could not check Google Drive', /tick the Drive box/]]) {
  p = phone({ auth: { token: (o) => Promise.resolve(o.interactive ? answer : { needsConsent: true }) } }); await p.ctx.driveRestore();
  ok(name + ' is answered', sheetOf(p)[1] === title && text.test(sheetOf(p)[2]) && !p.ctx._drive.busy);
}
p = phone({ auth: { token: () => Promise.resolve({ refused: true }) } }); await p.ctx.driveBackup(true).catch(() => {});
ok('a backup without permission asks to connect again', p.cfg().error === 'consent');
p = phone({ cfg: { email: 'old@example.com', auto: true }, auth: { chooseAccount: () => Promise.resolve({ email: 'new@example.com' }) } });
await p.ctx.driveBackup(false); await p.ctx.driveConnect();
ok('another account gets its own token', p.calls.filter((c) => c.auth).map((c) => c.auth.email).join() === 'old@example.com,new@example.com' && p.cfg().email === 'new@example.com');
p.ctx.driveOff(); ok('turning off forgets the account and leaves the files', !p.cfg() && p.fs.length > 0);

const java = read('native-android/DriveAuthPlugin.java');
ok("the only permission is Edgeory's own folder", [...java.matchAll(/googleapis\.com\/auth\/[\w.]+/g)].map((m) => m[0]).join() === 'googleapis.com/auth/drive.appdata');
ok('only closing the Google screen counts as a cancel', /getStatusCode\(\) == CommonStatusCodes\.CANCELED/.test(java) && /"refused", true/.test(java));
ok('the build adds the Google library', /play-services-auth:21\.5\.1/.test(read('../.github/workflows/build-tradelogpro.yml')));
done();
