// Edgeory Pro: who has it, the free tries, and Google Play (real js/pro.js, stub store).
import { load, checker, read } from './pro-helper.mjs';
const { ok, done } = checker('Edgeory — Pro tests');
const T = () => new Promise((r) => setTimeout(r, 5));

ok('the source sells through Google Play, never the pretend store', /^var PRO_BILLING = 'play';$/m.test(read('js/pro.js')));
const yml = read('../.github/workflows/build-tradelogpro.yml');
ok('a test build gives no bundle for Play, and its APK is kept one day', /grep -q "\^var PRO_BILLING = 'test';" www\/js\/pro\.js\n\s+#[^\n]*\n\s+echo "TEST_BUILD=1" >> "\$GITHUB_ENV"/.test(yml) && /name: Upload AAB\n\s+if: github\.event_name != 'pull_request' && env\.TEST_BUILD != '1'/.test(yml) && /retention-days: \$\{\{ env\.TEST_BUILD == '1' && 1 \|\| 0 \}\}/.test(yml));
{
  const html = read('index.html'), pins = ['xlsx.full.min.js', 'jspdf.umd.min.js', 'chart.umd.min.js'].map((f) => [f, (html.match(new RegExp(f.replace(/\./g, '\\.') + '" integrity="sha384-([^"]+)')) || [])[1]]);
  const { createHash } = await import('node:crypto'), { readFileSync } = await import('node:fs');
  ok('the three libraries in the repository are the ones pinned in index.html', pins.every(([f, want]) => want && createHash('sha384').update(readFileSync(new URL('../' + f, import.meta.url))).digest('base64') === want));
  ok('and the build refuses any other file', /for f in xlsx\.full\.min\.js jspdf\.umd\.min\.js chart\.umd\.min\.js; do/.test(yml) && /is not the file pinned in index\.html"; exit 1/.test(yml));
}
ok('only a manual build of a branch switches to the pretend store', /workflow_dispatch \] && \[ "\$GITHUB_REF" != refs\/heads\/main \] && \[ "\$BILLING" != play \]; then/.test(yml) && /options: \[test, play\]\r?\n\s+default: test/.test(yml) && yml.split("PRO_BILLING = 'test'").length === 3);

let a = load();
ok('the first run reports itself once', a.ctx.decideEarlyUser(false) === true && a.ctx.decideEarlyUser(true) === false);
ok('a new user has no Pro, and later data does not change that', a.store.tl_early === '0' && !a.ctx.isPro());
a = load(); a.ctx.decideEarlyUser(true);
ok('someone with data before Pro keeps everything', a.ctx.isPro() && a.ctx.triesLeft('report') === Infinity);
const app = read('js/app.js');
ok('early status is decided before anything is saved', app.indexOf('decideEarlyUser(returningUser)') < app.indexOf('applyTheme(localStorage', app.indexOf('function initApp()')));
a.store.tl_pro = '1';
ok('neither status nor purchase goes into a backup', !/tl_early|tl_pro\b|tl_tries|tl_drive/.test(JSON.stringify(a.ctx.buildBackup(true))) && !/tl_early|tl_pro\b|tl_tries|tl_drive/.test(app.slice(app.indexOf('function buildBackup('), app.indexOf('function downloadBackup('))));

a = load({ store: { tl_early: '0' } });
ok('three free reports', a.ctx.triesLeft('report') === 3 && a.ctx.triesText('report', 'report', 'reports') === '3 free reports left');
a.ctx.countTry('report'); a.ctx.countTry('report');
ok('one left reads as one', a.ctx.triesText('report', 'report', 'reports') === '1 free report left' && a.ctx.proAllows('report'));
a.ctx.countTry('report');
ok('then the Pro page opens instead', a.ctx.proAllows('report') === false && a.ctx.currentView === 'pro');
ok('reports and imports are counted apart', a.ctx.triesLeft('import') === 3);
a.store.tl_tries_import = 'abc'; ok('a damaged counter is not a lockout', a.ctx.triesLeft('import') === 3);

function store(over = {}) {
  const calls = [];
  const P = { getPurchases: () => Promise.resolve({ purchases: over.purchases || [] }), getProduct: () => Promise.resolve({ product: { priceString: '€4.99' } }),
    purchaseProduct: () => { calls.push('buy'); return over.buy ? over.buy() : Promise.resolve({ purchaseState: '1' }); },
    acknowledgePurchase: (o) => { calls.push('ack:' + o.purchaseToken); return Promise.resolve(); }, restorePurchases: () => Promise.resolve(), ...over.api };
  return { ...load({ store: { tl_early: '0', ...over.store }, plugins: { NativePurchases: P } }), calls };
}
const mine = (o) => ({ productIdentifier: 'edgeory_pro_lifetime', purchaseState: '1', ...o });
let s = store(); await s.ctx.initProBilling(); s.ctx.openPro();
ok('the price comes from Google Play', /Get Pro · €4\.99/.test(s.ctx.renderPro()) && !/\$4\.99/.test(s.ctx.renderPro()));
ok('the card and the buy button say it is one payment for life', /One payment\. Yours for life\./.test(s.ctx.proCardHtml()) && /<\/button><p class="pro-note">One-time purchase\. Lifetime access\.<\/p><button class="btn pro-restore"/.test(s.ctx.renderPro()));
await s.ctx.buyPro();
ok('after buying, neither sales line is left', !/Lifetime access|Yours for life/.test(s.ctx.renderPro() + s.ctx.proCardHtml()));
ok('buying opens Pro', s.ctx.isPro() && s.store.tl_pro === '1' && /You have Edgeory Pro/.test(s.ctx.renderPro()));
s = store({ purchases: [mine({ isAcknowledged: false, purchaseToken: 'k' })] }); await s.ctx.initProBilling();
ok('a purchase on this account is found at launch and acknowledged', s.ctx.isPro() && s.calls.includes('ack:k'));
s = store({ store: { tl_pro: '1' } }); await s.ctx.initProBilling();
ok('a refund closes Pro', !s.ctx.isPro());
s = store({ store: { tl_pro: '1' }, api: { getPurchases: () => Promise.reject(new Error('offline')) } }); await s.ctx.initProBilling();
ok('offline keeps Pro', s.ctx.isPro());
s = store({ purchases: [mine({ purchaseState: '2' }), { productIdentifier: 'other', purchaseState: '1' }] }); await s.ctx.initProBilling();
ok('a pending payment or another product is not Pro', !s.ctx.isPro());
const err = (code) => () => Promise.reject(Object.assign(new Error('x'), { code }));
s = store({ buy: err('USER_CANCELED') }); s.ctx.openPro(); await s.ctx.buyPro();
ok('closing Google Play says nothing', !s.ctx.isPro() && !/role="status"/.test(s.ctx.renderPro()));
s = store({ buy: err('PURCHASE_PENDING') }); s.ctx.openPro(); await s.ctx.buyPro();
ok('a pending payment is explained', !s.ctx.isPro() && /Payment is pending/.test(s.ctx.renderPro()));
let owned = []; s = store({ buy: () => { owned = [mine()]; return err('ITEM_ALREADY_OWNED')(); }, api: { getPurchases: () => Promise.resolve({ purchases: owned }) } });
await s.ctx.buyPro();
ok('already bought opens Pro', s.ctx.isPro());
s = store({ buy: err('NETWORK_ERROR') }); s.ctx.openPro(); await s.ctx.buyPro();
ok('a failure says nothing was charged and can be tried again', /not charged/.test(s.ctx.renderPro()) && !/disabled/.test(s.ctx.renderPro()));
s = store(); s.ctx.openPro(); await s.ctx.restorePro();
ok('restore without a purchase says so', /No purchase found/.test(s.ctx.renderPro()));

a = load({ store: { tl_early: '0' } });
ok('the web points to the Android app and cannot sell', /Get it on Google Play/.test(a.ctx.renderPro()) && !/Restore purchase/.test(a.ctx.renderPro()));
for (let i = 0; i < 9; i++) a.ctx.proVersionTap();
ok('the test switch does nothing in the real app', !('tl_pro_as_new' in a.store));
a.store.tl_early = '1'; a.store.tl_pro_as_new = '1'; ok('and a leftover test mark takes nothing away', a.ctx.isPro());
{
  const n = load({ store: { tl_early: '0' }, state: { accounts: [{ id: 'a' }], trades: [] } });
  ok('a free user can add a second account', n.ctx.proAllowsAccount() && n.ctx.currentView !== 'pro');
  n.ctx.state.accounts.push({ id: 'b' });
  ok('the third opens Pro and says why', !n.ctx.proAllowsAccount() && n.ctx.currentView === 'pro' && /pro-why[^>]*>Free includes 2 accounts/.test(n.ctx.renderPro()) && n.ctx.state.accounts.length === 2);
  n.ctx.openPro(); ok('opened from elsewhere it says nothing about accounts on top', !/pro-why/.test(n.ctx.renderPro()));
  n.store.tl_pro = '1'; n.ctx.state.accounts = Array.from({ length: 30 }, (_, i) => ({ id: 'x' + i }));
  ok('Pro has no limit', n.ctx.proAllowsAccount());
  n.store.tl_pro = null; delete n.store.tl_pro; n.store.tl_early = '1';
  ok('nor do users from before Pro', n.ctx.proAllowsAccount());
  ok('both ways to a new account ask first', /function openNewAccountModal\(\) \{\s+if \(!proAllowsAccount\(\)\) return;/.test(app) && /if \(!proAllowsAccount\(\)\) return;\s+var newAcc/.test(app));
  ok('restoring never drops or locks accounts', !/canAddAccount|proAllowsAccount|FREE_ACCOUNTS/.test(app.slice(app.indexOf('function applyBackupText('), app.indexOf('function restoreFromFile('))));
}
ok('locked features check Pro', ['exportExcel', 'exportPDF', 'openReportModal', 'startScreenshotImport'].every((n) => new RegExp('function ' + n + '\\([^)]*\\) \\{[\\s\\S]{0,260}proAllows\\(').test(app)));
await T(); {
  const f = load({ store: { tl_early: '0' } }), c = f.ctx;
  const first = c.triesChip('report'); f.store.tl_tries_report = '3';
  ok('the PRO mark shows only after the free tries are used up', first === '' && /PRO/.test(c.triesChip('report')) && c.triesChip('import') === '');
}
done();
