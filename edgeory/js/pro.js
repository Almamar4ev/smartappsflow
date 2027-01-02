// Edgeory Pro: one payment, no subscription (owner, 31 Dec 2026).
// Classic script, loaded after app.js. isPro() is the one check every Pro feature uses.
//
// - Free: logging trades, accounts, journal, calculators, basic analytics, manual backup,
//   restore, Trading 212 file, 2 accounts. Pro: any number of accounts, automatic backup, full analytics, screenshot import
//   and PDF/Excel reports (the last two with a few free tries).
// - Whoever used Edgeory before Pro keeps everything free (decideEarlyUser).
// - The purchase belongs to the buyer's Google account. Google Play is asked on every
//   launch; the answer is cached so Pro works offline. It is never written to a backup.

// 'play' = real Google Play billing. Test builds made from a branch are switched to 'test' by CI:
// a pretend purchase, and seven taps on the version line to see the app as a new user.
var PRO_BILLING = 'play';
var PRO_PRODUCT_ID = 'edgeory_pro_lifetime';
var PRO_TEST_PRICE = '$4.99';
var PRO_PENDING = 'Payment is pending. Pro opens as soon as Google Play confirms it.';
var FREE_TRIES = 3;
var FREE_ACCOUNTS = 2;
var PRO_CHIP = '<span class="pro-chip">PRO</span>';
var _pro = { phase: 'idle', note: '', price: '', ready: null, lastSync: 0, taps: [] };

function _lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function _lsSet(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

// Decided once, the first time a version with Pro runs: did this device already hold data?
// Returns true on that first run.
function decideEarlyUser(hadData) {
  if (_lsGet('tl_early') !== null) return false;
  _lsSet('tl_early', hadData ? '1' : '0');
  return true;
}
function isEarlyUser() {
  if (PRO_BILLING === 'test' && _lsGet('tl_pro_as_new') === '1') return false;
  return _lsGet('tl_early') === '1';
}
function isPro() { return isEarlyUser() || _lsGet('tl_pro') === '1'; }
function setProOwned(on) {
  if ((_lsGet('tl_pro') === '1') === !!on) return;
  _lsSet('tl_pro', on ? '1' : null);
  if (currentView === 'more' || currentView === 'analytics' || currentView === 'pro' || currentView === 'drive') renderMain();
}

// ── Free tries ──────────────────────────────────────────────────────────────
function triesLeft(kind) {
  if (isPro()) return Infinity;
  var used = parseInt(_lsGet('tl_tries_' + kind), 10);
  return Math.max(0, FREE_TRIES - (used > 0 ? used : 0));
}
// Counted only when the report was saved or the trade was added, never on opening.
function countTry(kind) {
  if (isPro()) return;
  _lsSet('tl_tries_' + kind, String(FREE_TRIES - triesLeft(kind) + 1));
  if (currentView === 'more') renderMain();
}
function triesText(kind, one, many) {
  var n = triesLeft(kind);
  return n > 0 ? plural(n, 'free ' + one, 'free ' + many) + ' left' : 'Included in Pro';
}
// The PRO mark shows only after the free tries are used up (owner, 1 Jan 2027).
function triesChip(kind) { return triesLeft(kind) > 0 ? '' : PRO_CHIP; }
// true = go ahead; otherwise the Pro page opens.
function proAllows(kind) {
  if (triesLeft(kind) > 0) return true;
  openPro();
  return false;
}
// Only adding is limited (owner, 31 Dec 2026): accounts that exist, or come back from a
// backup, always keep working.
function canAddAccount() { return isPro() || state.accounts.length < FREE_ACCOUNTS; }
function proAllowsAccount() {
  if (canAddAccount()) return true;
  openPro('Free includes ' + FREE_ACCOUNTS + ' accounts. Pro has no limit.');
  return false;
}
// why: a line on top of the page when a limit brought the user here.
function openPro(why) {
  _modalStack.slice().forEach(closeModal);
  _pro.phase = 'idle'; _pro.note = ''; _pro.why = why || ''; _pro.from = currentView;
  setView('pro');
  initProBilling();
}

// ── Google Play (Android only) ──────────────────────────────────────────────
function proStore() {
  var P = window.Capacitor && window.Capacitor.Plugins;
  return isNativeApp() && P ? P.NativePurchases || null : null;
}
function _proPaid(p) { return String(p && p.purchaseState !== undefined ? p.purchaseState : '1') === '1'; } // "2" = pending
function syncProPurchases() {
  var api = proStore();
  if (!api) return Promise.resolve();
  return api.getPurchases({ productType: 'inapp' }).then(function (r) {
    var mine = ((r && r.purchases) || []).filter(function (p) { return p.productIdentifier === PRO_PRODUCT_ID && _proPaid(p); });
    // Google refunds a purchase nobody acknowledged within 3 days. The plugin does it right
    // after buying; this catches one left over (app closed, a pending payment that cleared).
    var acks = mine.filter(function (p) { return p.isAcknowledged === false && p.purchaseToken; }).map(function (p) {
      return api.acknowledgePurchase({ purchaseToken: p.purchaseToken }).catch(function () {});
    });
    return Promise.all(acks).then(function () { setProOwned(mine.length > 0); });
  });
}
function initProBilling() {
  if (PRO_BILLING !== 'play' || !proStore()) return Promise.resolve();
  if (!_pro.ready) {
    _pro.lastSync = Date.now();
    _pro.ready = syncProPurchases()
      .catch(function () { _pro.ready = null; }) // offline: keep the cached answer, ask again later
      .then(function () { return proStore().getProduct({ productIdentifier: PRO_PRODUCT_ID, productType: 'inapp' }); })
      .then(function (r) {
        _pro.price = (r && r.product && r.product.priceString) || '';
        if (currentView === 'pro') renderMain();
      }).catch(function () { _pro.ready = null; });
  }
  return _pro.ready;
}
// Back in the app (a pending payment that cleared, a refund): ask again, at most every 30 s.
function onProVisible() {
  if (PRO_BILLING !== 'play' || document.hidden || !proStore() || Date.now() - _pro.lastSync < 30000) return;
  _pro.lastSync = Date.now();
  syncProPurchases().catch(function () {});
}
function _proPaint(phase, note) {
  _pro.phase = phase; _pro.note = note || '';
  if (currentView === 'pro') renderMain();
}
function buyPro() {
  if (_pro.phase === 'busy') return Promise.resolve();
  if (PRO_BILLING === 'test') { setProOwned(true); _proPaint('idle'); return Promise.resolve(); }
  var api = proStore();
  if (!api) { window.open('https://play.google.com/store/apps/details?id=' + APP_PACKAGE_ID, '_blank', 'noopener'); return Promise.resolve(); }
  _proPaint('busy');
  return initProBilling().then(function () {
    return api.purchaseProduct({ productIdentifier: PRO_PRODUCT_ID, productType: 'inapp' });
  }).then(function (tx) {
    if (_proPaid(tx)) { setProOwned(true); _proPaint('idle'); }
    else _proPaint('idle', PRO_PENDING);
  }).catch(function (err) {
    var code = String((err && err.code) || '');
    if (code === 'USER_CANCELED') { _proPaint('idle'); return; } // closing Google Play is not an error
    if (code === 'PURCHASE_PENDING') { _proPaint('idle', PRO_PENDING); return; } // cash or bank payment: Pro opens later
    if (code === 'ITEM_ALREADY_OWNED') {
      return syncProPurchases().catch(function () {}).then(function () { _proPaint('idle', isPro() ? '' : 'Could not check your purchase. Try Restore purchase.'); });
    }
    _proPaint('idle', 'Google Play could not finish the purchase. You were not charged. Try again.');
  });
}
function restorePro() {
  var api = proStore();
  if (PRO_BILLING === 'test' || !api || _pro.phase === 'busy') { _proPaint('idle', PRO_BILLING === 'test' ? 'Test build: nothing to restore.' : ''); return Promise.resolve(); }
  _proPaint('busy');
  return api.restorePurchases().catch(function () {}).then(syncProPurchases).then(function () {
    _proPaint('idle', isPro() ? '' : 'No purchase found for this Google account.');
  }).catch(function () { _proPaint('idle', 'Could not reach Google Play. Check your connection and try again.'); });
}
// Test builds only: seven quick taps on the version line switch between an early and a new user.
function proVersionTap() {
  if (PRO_BILLING !== 'test') return;
  var now = Date.now();
  _pro.taps = _pro.taps.filter(function (t) { return now - t < 3000; }).concat(now);
  if (_pro.taps.length < 7) return;
  _pro.taps = [];
  var asNew = _lsGet('tl_pro_as_new') === '1';
  _lsSet('tl_pro_as_new', asNew ? null : '1');
  ['tl_pro', 'tl_tries_report', 'tl_tries_import'].forEach(function (k) { _lsSet(k, null); });
  showToast(asNew ? 'Test: early user, everything free' : 'Test: new user, Pro is locked', 'info');
  renderMain();
}

// ── Pages ───────────────────────────────────────────────────────────────────
function proCardHtml() {
  if (isEarlyUser()) {
    return '<button class="grp pro-card" onclick="openPro()"><span class="pro-ico">' + icon('trophy', 24) + '</span><span><b>Edgeory Pro is yours</b><small>Free, because you were here early</small></span><i>›</i></button>';
  }
  if (isPro()) return '<button class="grp pro-card" onclick="openPro()"><span class="pro-ico">' + icon('trophy', 24) + '</span><span><b>Edgeory Pro</b><small>Active. Thank you</small></span><i>›</i></button>';
  return '<button class="grp pro-card" onclick="openPro()"><span class="pro-ico">' + icon('trophy', 24) + '</span><span><b>Get Edgeory Pro</b><small>One payment. Yours for life.</small></span><i>›</i></button>';
}
function renderPro() {
  var row = function (ico, title, text) {
    return '<div class="pro-row"><span class="pro-ico">' + ico + '</span><span><b>' + title + '</b><small>' + text + '</small></span></div>';
  };
  var native = isNativeApp(), busy = _pro.phase === 'busy';
  var price = PRO_BILLING === 'test' ? PRO_TEST_PRICE : _pro.price;
  var foot;
  if (isPro()) {
    foot = '<div class="grp pro-owned">' + icon('trophy', 24) + '<b>' + (isEarlyUser() ? 'Edgeory Pro is yours, free' : 'You have Edgeory Pro') + '</b><small>' +
      (isEarlyUser() ? 'You used Edgeory before Pro existed. Thank you.' : 'It belongs to your Google account, so it comes back on a new phone.') + '</small></div>';
  } else if (!native && PRO_BILLING !== 'test') {
    foot = '<button class="btn btn-primary pro-buy" onclick="buyPro()">Get it on Google Play</button>' +
      '<p class="pro-note">Pro is sold in the Android app.</p>';
  } else {
    foot = '<button class="btn btn-primary pro-buy" onclick="buyPro()"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Opening Google Play…' : 'Get Pro' + (price ? ' · ' + esc(price) : '')) + '</button>' +
      '<p class="pro-note">One-time purchase. Lifetime access.</p>' +
      '<button class="btn pro-restore" onclick="restorePro()"' + (busy ? ' disabled' : '') + '>Restore purchase</button>' +
      (PRO_BILLING === 'test' ? '<p class="pro-note">Test build: nothing is charged.</p>' : '');
  }
  return (_pro.why && !isPro() ? '<p class="pro-why" role="status">' + esc(_pro.why) + '</p>' : '') + '<div class="pro-head"><h2>Know what works.<br>Never lose a trade.</h2>' + (isPro() ? '' : '<p>Pay once. No subscription.</p>') + '</div>' +
    '<div class="grp">' +
      row(driveIcon(20), 'Automatic backup', (native ? '' : 'In the Android app. ') + 'Every change is saved to your Google Drive. New phone? Get it all back.') +
      row(icon('trending', 20), 'Full analytics', 'Largest drop, holding time, best months and days, profit factor and where your money is.') +
      row(icon('camera', 20), 'Screenshot import', (native ? '' : 'In the Android app. ') + 'Add trades from broker screenshots, as many as you like.') +
      row(icon('doc', 20), 'PDF and Excel reports', 'Any period, ready to print or share.') +
      row(icon('bank', 20), 'Unlimited accounts', 'One for each broker or strategy. Free includes ' + FREE_ACCOUNTS + '.') +
    '</div>' + foot +
    (_pro.note ? '<p class="pro-note" role="status">' + esc(_pro.note) + '</p>' : '') +
    (isPro() ? '' : '<p class="pro-note">Logging trades, ' + FREE_ACCOUNTS + ' accounts, journal, calculators and saving a backup to your phone stay free.</p>');
}
