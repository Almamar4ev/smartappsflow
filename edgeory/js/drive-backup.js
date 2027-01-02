// Automatic backup to the user's own Google Drive (Edgeory Pro, Android). Classic script,
// loaded after app.js. native-android/DriveAuthPlugin.java gets Google's permission; the
// files go straight from the phone to Google.
//
// - Files live in Drive's hidden app folder (drive.appdata): Edgeory cannot see other files.
// - One file per phone per day, the last 5 days kept. A phone never touches another phone's files.
// - Never backs up an empty journal, and a journal that lost more than half its trades goes to a
//   new file, so a mistake does not replace the good copy of the same day.
// - Automatic backup needs Pro. Restoring is open to everyone.

var DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
var DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
var DRIVE_KEEP_DAYS = 5;
var DRIVE_WAIT = 20000; // after the last change
var DRIVE_FIELDS = 'id,name,modifiedTime,size,appProperties';
var _drive = { who: '', token: '', timer: null, running: null, again: false, busy: '', files: [] };

function driveIcon(size) {
  return '<svg class="ic" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 19h10.5a4.5 4.5 0 0 0 .6-8.96A6.5 6.5 0 0 0 5.6 9.6 4.8 4.8 0 0 0 7 19z"/><path d="M12 16v-5M9.8 13l2.2-2.2L14.2 13"/></svg>';
}
function driveAuth() {
  var P = window.Capacitor && window.Capacitor.Plugins;
  return isNativeApp() && P ? P.DriveAuth || null : null;
}

// Settings stay on this phone and are never written into a backup.
function driveCfg() {
  var c = null;
  try { c = JSON.parse(_lsGet('tl_drive') || 'null'); } catch (e) {}
  return c && typeof c === 'object' && typeof c.email === 'string' && c.email ? c : null;
}
function driveSet(patch) {
  var c = Object.assign(driveCfg() || { auto: true, photos: false }, patch);
  _lsSet('tl_drive', JSON.stringify(c));
  return c;
}
function driveDevice() {
  var id = _lsGet('tl_drive_device');
  if (!/^[a-z0-9]{8,20}$/.test(id || '')) {
    id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    _lsSet('tl_drive_device', id);
  }
  return id;
}
function driveWhen(iso) {
  var d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  var time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), day = localDateStr(d);
  return (day === today() ? 'Today' : fmtDateLong(day)) + ', ' + time;
}
function driveCounts(trades, accounts) { return plural(trades, 'trade', 'trades') + ', ' + plural(accounts, 'account', 'accounts'); }

// ── Google ──────────────────────────────────────────────────────────────────
function DriveError(kind, detail) { this.kind = kind; this.message = kind; this.detail = detail || ''; }
// The account the next requests go to. A token never carries over to another account.
function driveUse(email) { if (_drive.who !== email) { _drive.who = email; _drive.token = ''; } }
// Without internet Google's answer is the same as "ask the user again", so look before believing it.
function driveOnline() {
  return fetch(DRIVE_API + '?pageSize=1', { mode: 'no-cors', cache: 'no-store' }).then(function () { return true; }, function () { return false; });
}
function driveToken(email, interactive) {
  driveUse(email);
  return driveAuth().token({ email: email, interactive: !!interactive }).then(function (r) {
    if (r && r.token) { _drive.token = r.token; return r.token; }
    if (r && r.needsConsent) return driveOnline().then(function (on) { throw new DriveError(on ? 'consent' : 'offline'); });
    throw new DriveError(r && r.cancelled ? 'cancelled' : r && r.refused && interactive ? 'refused' : 'consent');
  }, function (e) {
    var code = String((e && e.code) || '');
    throw code === '7' ? new DriveError('offline') : new DriveError('google', code); // 7 = Google's NETWORK_ERROR
  });
}
// One request with a current token; a token Google refuses is replaced once.
function driveFetch(url, opts, retried) {
  opts = opts || {};
  var ready = _drive.token ? Promise.resolve(_drive.token) : driveToken(_drive.who, false);
  return ready.then(function (token) {
    return fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers) }))
      .catch(function () { throw new DriveError('offline'); });
  }).then(function (res) {
    if (res.ok) return res;
    if (res.status === 401 && !retried) {
      var old = _drive.token; _drive.token = '';
      return driveAuth().clearToken({ token: old }).catch(function () {}).then(function () { return driveFetch(url, opts, true); });
    }
    return res.text().catch(function () { return ''; }).then(function (t) {
      throw new DriveError(/storageQuotaExceeded/.test(t) ? 'full' : res.status === 401 ? 'consent' : 'server', String(res.status));
    });
  });
}
function driveErrorText(e) {
  var kind = e && e.kind;
  if (kind === 'offline') return 'No internet connection. Edgeory will try again.';
  if (kind === 'full') return 'Your Google Drive is full. Free some space to keep backing up.';
  if (kind === 'refused') return 'Google did not give Edgeory permission for Google Drive. Try again and tick the Drive box.';
  if (kind === 'consent') return 'Google needs you to connect your account again.';
  return 'Could not reach Google Drive' + (e && e.detail ? ' (' + e.detail + ')' : '') + '. Edgeory will try again.';
}
function driveList() {
  return driveFetch(DRIVE_API + '?spaces=appDataFolder&pageSize=100&orderBy=' + encodeURIComponent('modifiedTime desc') + '&fields=' + encodeURIComponent('files(' + DRIVE_FIELDS + ')'))
    .then(function (r) { return r.json(); })
    .then(function (j) {
      return ((j && j.files) || []).filter(function (f) { return f && /^edgeory-.*\.json$/.test(f.name || ''); }).map(function (f) {
        var p = f.appProperties || {};
        return { id: String(f.id), when: f.modifiedTime, day: String(p.day || ''), device: String(p.device || ''), trades: parseInt(p.trades, 10) || 0, accounts: parseInt(p.accounts, 10) || 0, photos: p.photos === '1', early: p.early === '1' };
      });
    });
}
// Someone who had Edgeory before Pro keeps it free on a new phone too. The mark is a property of
// the Drive file, in a folder only Edgeory can open; it is never in the backup text, which can be passed on.
function driveKeepEarly(files) {
  if (_lsGet('tl_early') !== '1' && files.some(function (f) { return f.early; })) _lsSet('tl_early', '1');
}
// Resumable upload in two steps: works for any size, and an interrupted one leaves the old file whole.
function driveUpload(body, meta, id) {
  var url = DRIVE_UPLOAD + (id ? '/' + encodeURIComponent(id) : '') + '?uploadType=resumable&fields=' + encodeURIComponent(DRIVE_FIELDS);
  return driveFetch(url, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' }, body: JSON.stringify(meta) })
    .then(function (r) {
      var to = r.headers.get('Location');
      if (!to || to.indexOf('https://www.googleapis.com/') !== 0) throw new DriveError('server', 'upload');
      return driveFetch(to, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: body });
    }).then(function (r) { return r.json(); })
    .then(function (f) { if (!f || !f.id) throw new DriveError('server', 'upload'); return f; });
}

// ── Backing up ──────────────────────────────────────────────────────────────
// Same content, same text: dates, counters and the selected account do not count as a change.
function driveFingerprint(backup) {
  var st = Object.assign({}, backup.state), copy = Object.assign({}, backup, { state: st });
  delete copy.date; delete st.updatedAt; delete st.rev; delete st.activeAccountId;
  var s = JSON.stringify(copy);
  var a = 5381, b = 52711;
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = (a * 33 ^ c) | 0; b = (b * 31 + c) | 0; }
  return s.length + '.' + (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
}
// The file of today to write over, or null for a new one.
function driveTarget(files, device, day, trades) {
  var mine = files.filter(function (f) { return f.device === device && f.day === day; })[0];
  return mine && trades * 2 >= mine.trades ? mine : null;
}
// This phone's files older than its last 5 days with a backup.
function driveOld(files, device, day) {
  var mine = files.filter(function (f) { return f.device === device && f.day; }), days = [day];
  mine.map(function (f) { return f.day; }).sort().reverse().forEach(function (d) { if (days.indexOf(d) < 0) days.push(d); });
  var keep = days.slice(0, DRIVE_KEEP_DAYS);
  return mine.filter(function (f) { return keep.indexOf(f.day) < 0; });
}
// Until IndexedDB is read the photos are not loaded yet (storage.js).
function driveStateReady() { return !window.indexedDB || !!window._dbReady; }

// Called after every change (save) and when the app opens or closes.
function driveTouch() {
  var c = driveCfg();
  if (!c || !c.auto || !isPro() || !driveAuth()) return;
  if (_drive.timer) clearTimeout(_drive.timer);
  _drive.timer = setTimeout(function () { driveBackup(false).catch(function () {}); }, DRIVE_WAIT);
}
// The internet is back: send what could not go.
window.addEventListener('online', function () { var c = driveCfg(); if (c && c.error === 'offline') driveTouch(); });
function driveFlush() {
  if (_drive.timer) { clearTimeout(_drive.timer); _drive.timer = null; }
  var c = driveCfg();
  if (c && c.auto && isPro() && driveAuth()) driveBackup(false).catch(function () {});
}
// force: "Back up now". Resolves 'done', 'same' (nothing changed) or 'empty'; rejects with a DriveError.
function driveBackup(force) {
  if (_drive.running) { _drive.again = true; return _drive.running; }
  if (!driveCfg() || !isPro() || !driveAuth() || !driveStateReady()) return Promise.resolve('off');
  if (_drive.timer) { clearTimeout(_drive.timer); _drive.timer = null; }
  if (!state.trades.length) return Promise.resolve('empty');
  var cfg = driveCfg(), device = driveDevice(), day = today();
  var photos = !!cfg.photos && state.trades.some(function (t) { return t.photos && t.photos.length; });
  var backup = buildBackup(photos), print = driveFingerprint(backup);
  if (!force && cfg.print === print && !cfg.error) return Promise.resolve('same');
  var trades = state.trades.length, accounts = state.accounts.length, body = JSON.stringify(backup);
  driveUse(cfg.email);
  _drive.running = driveList().then(function (files) {
    var target = driveTarget(files, device, day, trades);
    var meta = { name: 'edgeory-' + device + '-' + day + '.json', mimeType: 'application/json',
      appProperties: { device: device, day: day, trades: String(trades), accounts: String(accounts), photos: photos ? '1' : '0' } };
    if (_lsGet('tl_early') === '1') meta.appProperties.early = '1';
    if (!target) meta.parents = ['appDataFolder'];
    return driveUpload(body, meta, target && target.id).then(function () {
      if (driveCfg()) driveSet({ last: new Date().toISOString(), trades: trades, accounts: accounts, print: print, error: '' });
      // Old files go only after the new one is safe; a failed clean-up is not a failed backup.
      return Promise.all(driveOld(files, device, day).map(function (f) {
        return driveFetch(DRIVE_API + '/' + encodeURIComponent(f.id), { method: 'DELETE' }).catch(function () {});
      }));
    });
  }).then(function () { driveDone(); return 'done'; }, function (e) {
    if (driveCfg()) driveSet({ error: (e && e.kind) || 'server', detail: (e && e.detail) || '' });
    driveDone();
    throw e;
  });
  drivePaint();
  return _drive.running;
}
function driveDone() {
  _drive.running = null;
  drivePaint();
  if (_drive.again) { _drive.again = false; driveTouch(); } // changed while it was uploading
}
function drivePaint() { if (currentView === 'drive' || currentView === 'more') renderMain(); }

// ── Connecting ──────────────────────────────────────────────────────────────
function driveSignIn(current) {
  return driveAuth().chooseAccount({ current: current || '' }).then(function (r) {
    if (!r || !r.email) throw new DriveError('cancelled');
    return driveToken(r.email, true).then(function () { return r.email; });
  });
}
function driveBusy(text) { _drive.busy = text; if (currentView === 'drive') renderMain(); }
function driveFail(e) {
  driveBusy('');
  if (e && e.kind === 'cancelled') return;
  showToast(driveErrorText(e).replace(' Edgeory will try again.', ' Try again.'), 'error');
}
function driveConnect() {
  if (!isPro()) { openPro(); return Promise.resolve(); }
  if (!driveAuth() || _drive.busy) return Promise.resolve();
  var old = driveCfg();
  driveBusy('Connecting…');
  return Promise.resolve(_drive.running).catch(function () {}).then(function () { return driveSignIn(old && old.email); }).then(function (email) {
    return driveList().then(function (files) {
      driveSet(old && old.email === email ? { email: email, error: '' } : { email: email, last: '', print: '', error: '', trades: 0, accounts: 0 });
      driveBusy('');
      if (!state.trades.length && files.length) { showDriveFound(files[0]); return; }
      return driveBackup(true).then(function () { showToast(state.trades.length ? 'Your trades are backed up' : 'Google Drive is connected', 'success'); });
    });
  }).catch(driveFail);
}
// Google asked to confirm the same account again.
function driveReconnect() {
  var c = driveCfg();
  if (!c || _drive.busy) return Promise.resolve();
  driveBusy('Connecting…');
  return driveToken(c.email, true).then(function () { driveSet({ error: '' }); driveBusy(''); driveBackupNow(); }).catch(function (e) {
    driveFail(e);
    if (e && e.kind === 'cancelled') showToast('Google Drive was not connected', 'info');
  });
}
function driveBackupNow() {
  if (!state.trades.length) { showToast('No trades to back up yet', 'info'); return; }
  driveBackup(true).then(function () { showToast('Your trades are backed up', 'success'); }).catch(function (e) {
    if (e && e.kind === 'consent') { driveReconnect(); return; }
    driveFail(e);
  });
}
function driveToggle(key) {
  var c = driveCfg(), patch = {};
  if (!c) return;
  patch[key] = !c[key];
  driveSet(patch);
  renderMain();
  driveTouch();
}
function driveOff() {
  confirmSheet({ title: 'Turn off Google Drive backup?', ok: 'Turn off', danger: true,
    body: 'New trades will not be backed up. The backups you already have stay in your Google Drive.' }, function () {
    if (_drive.timer) { clearTimeout(_drive.timer); _drive.timer = null; }
    _lsSet('tl_drive', null);
    driveUse('');
    renderMain();
  });
}

// ── Restoring ───────────────────────────────────────────────────────────────
// Always ends with a list or a clear answer, never in silence. another: ask for the account again.
function driveRestore(another) {
  if (!driveAuth() || _drive.busy) return Promise.resolve();
  var cfg = another ? null : driveCfg();
  driveBusy('Looking for your backups…');
  showSaveSheet('Restore from Google Drive', '<div class="drive-found"><div class="drive-ico">' + driveIcon(28) + '</div><p role="status">Looking for your backups…</p></div>');
  if (cfg) driveUse(cfg.email);
  return (cfg ? Promise.resolve() : driveSignIn('')).then(driveList).catch(function (e) {
    if (cfg && e && e.kind === 'consent') return driveToken(cfg.email, true).then(driveList);
    throw e;
  }).then(function (files) {
    driveKeepEarly(files);
    driveBusy('');
    _drive.files = files;
    if (!files.length) {
      driveNotice('No backup found', 'There is no Edgeory backup in the Google Drive of <b>' + esc(_drive.who) + '</b>. Only backups made by Automatic backup are kept there.', 'Try another account', 'driveRestore(true)');
      return;
    }
    var me = driveDevice();
    showSaveSheet('Restore from Google Drive', '<div class="grp">' + files.slice(0, 10).map(function (f, i) {
      return moreItem('drivePick(' + i + ')', icon('folder', 20), esc(driveWhen(f.when)) + '<span class="it-cap">' + driveCounts(f.trades, f.accounts) + (f.photos ? ', with photos' : '') + ' · ' + (f.device === me ? 'This phone' : 'Another phone') + '</span>', '›', 'var(--blue)');
    }).join('') + '</div>');
  }).catch(function (e) {
    driveBusy('');
    if (e && e.kind === 'cancelled') driveNotice('Google Drive is not connected', 'Edgeory needs your permission to look for a backup. Nothing on this phone was changed.', 'Try again', 'driveRestore()');
    else driveNotice('Could not check Google Drive', esc(driveErrorText(e).replace(' Edgeory will try again.', '')) + ' Nothing on this phone was changed.', 'Try again', 'driveRestore()');
  });
}
function driveNotice(title, html, label, onclick) {
  showSaveSheet(title, '<div class="drive-found"><div class="drive-ico">' + driveIcon(28) + '</div><p role="status">' + html + '</p>' +
    '<button class="btn btn-primary pro-buy" onclick="' + onclick + '">' + label + '</button>' +
    '<button class="btn pro-restore" onclick="closeModal(\'saveSheet\');restoreFromFile()">Restore from a file</button></div>');
}
function driveDownload(id) {
  return driveFetch(DRIVE_API + '/' + encodeURIComponent(id) + '?alt=media').then(function (r) { return r.text(); });
}
function drivePick(i) {
  var f = _drive.files[i];
  if (!f || _drive.busy) return Promise.resolve();
  closeModal('saveSheet');
  driveBusy('Restoring…');
  return driveDownload(f.id).then(function (text) { driveBusy(''); applyBackupText(text); }).catch(driveFail);
}
// A new phone: nothing here to lose, so one tap brings everything back.
function showDriveFound(f) {
  _drive.files = [f];
  var row = function (a, b) { return '<div class="ins-row"><span>' + a + '</span><span class="n">' + b + '</span></div>'; };
  showSaveSheet('Backup found', '<div class="drive-found"><div class="drive-ico">' + driveIcon(28) + '</div>' +
    '<p>Bring your trades back to this phone from Google Drive.</p><div class="ins-rows">' +
    row('Last backup', esc(driveWhen(f.when))) + row('Trades', f.trades) + row('Accounts', f.accounts) + '</div>' +
    '<button class="btn btn-primary pro-buy" onclick="driveFoundRestore()">Restore</button>' +
    '<button class="btn pro-restore" onclick="closeModal(\'saveSheet\')">Start fresh</button></div>');
}
function driveFoundRestore() {
  var f = _drive.files[0];
  if (!f || _drive.busy) return Promise.resolve();
  closeModal('saveSheet');
  driveBusy('Restoring…');
  return driveDownload(f.id).then(function (text) { driveBusy(''); applyBackupText(text, !state.trades.length && !Object.keys(getJournals()).length); }).catch(driveFail);
}

// ── Pages ───────────────────────────────────────────────────────────────────
function driveMoreRow() {
  var c = driveCfg(), native = !!driveAuth(), cap, warn = false, side = '›';
  if (!native) cap = 'In the Android app, to your Google Drive';
  else if (!c || !isPro()) { cap = 'To your Google Drive, after every change'; side = 'Off ›'; }
  else if (c.error && c.error !== 'offline') { cap = c.error === 'consent' ? 'Connect your Google account again' : 'Last backup did not finish'; warn = true; }
  else cap = c.last ? 'Last backup ' + esc(driveWhen(c.last)).replace('Today', 'today') : 'On, waiting for your first trade';
  if (native && c && isPro() && !c.auto) side = 'Off ›';
  return moreItem(!isPro() || !native ? 'openPro()' : "setView('drive')", driveIcon(18), 'Automatic backup' + (isPro() ? '' : PRO_CHIP) + '<span class="it-cap' + (warn ? ' warn' : '') + '">' + cap + '</span>', side, 'var(--green)');
}
function renderDrive() {
  var c = driveCfg(), busy = _drive.busy || (_drive.running ? 'Backing up…' : '');
  if (!isPro()) return renderPro(); // a refund while this page was open
  var foot = '<p class="pro-note" style="text-align:left">Backups are stored in your own Google Drive. We can’t see them, and Edgeory can’t open your other files.</p>';
  if (!c) {
    return '<div class="grp drive-head"><div class="drive-ico">' + driveIcon(28) + '</div><b>Never lose a trade</b><small>Every change is saved to your Google Drive. New phone? Get it all back.</small>' +
      '<button class="btn btn-primary pro-buy" onclick="driveConnect()"' + (busy ? ' disabled' : '') + '>' + (busy || 'Connect Google Drive') + '</button></div>' + foot;
  }
  var bad = c.error && !busy, safe = c.last && !bad;
  var line = c.last ? (bad ? 'Last backup: ' : '') + driveWhen(c.last) + ' · ' + driveCounts(c.trades || 0, c.accounts || 0) : state.trades.length ? 'No backup yet' : 'Your first trade starts the first backup';
  var sw = function (key, label, cap) {
    return '<button class="it" role="switch" aria-checked="' + !!c[key] + '" onclick="driveToggle(\'' + key + '\')"><span></span><span>' + label + '<span class="it-cap">' + cap + '</span></span><span class="sw' + (c[key] ? ' on' : '') + '"><i></i></span></button>';
  };
  return '<div class="grp drive-head' + (bad ? ' bad' : '') + '"><div class="drive-ico">' + driveIcon(28) + '</div><b>' + (safe ? 'Your trades are backed up' : bad ? (c.error === 'offline' ? 'Waiting for internet' : 'Backup did not finish') : 'Google Drive is connected') + '</b>' +
      '<small class="n">' + esc(line) + '</small>' + (bad ? '<small class="drive-err" role="status">' + esc(driveErrorText({ kind: c.error, detail: c.detail })) + '</small>' : '') +
      (c.error === 'consent' ? '<button class="btn btn-primary pro-buy" onclick="driveReconnect()"' : '<button class="btn btn-primary pro-buy" onclick="driveBackupNow()"') + (busy ? ' disabled' : '') + '>' + (busy || (c.error === 'consent' ? 'Connect again' : 'Back up now')) + '</button></div>' +
    '<div class="grp drive-rows">' + sw('auto', 'Automatic backup', 'After you add or change a trade') + sw('photos', 'Include photos', c.photos ? 'Uses more space in your Drive' : 'Off: photos are not in the backup') +
      moreItem('driveRestore()', icon('folder', 18), 'Restore from Google Drive<span class="it-cap">Choose one of your recent backups</span>', '›', 'var(--blue)') + '</div>' +
    '<div class="grp drive-rows">' + moreItem('driveConnect()', icon('user', 18), 'Google account<span class="it-cap">' + esc(c.email) + '</span>', 'Change ›', 'var(--blue)') +
      '<button class="it" onclick="driveOff()"><span></span><span style="color:var(--red)">Turn off Google Drive backup</span><span class="s"></span></button></div>' + foot;
}
