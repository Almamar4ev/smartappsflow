import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const html = readFileSync(join(root, 'index.html'), 'utf8');
const appJs = readFileSync(join(root, 'js', 'app.js'), 'utf8');
const shippedJs = [
  'state.js', 'icons.js', 'storage.js', 'theme.js', 'finance.js', 'sanitize.js', 'app.js'
].map(function (name) {
  return readFileSync(join(root, 'js', name), 'utf8');
}).join('\n');
const shipped = html + '\n' + shippedJs;
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const sw = readFileSync(join(root, 'sw.js'), 'utf8');

let passed = 0, failed = 0;
function assert(name, condition) {
  if (condition) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name); }
}

console.log('Edgeory — PWA / service-worker scope tests\n');

// 1. Service worker is registered with the relative path ./sw.js
assert("service worker is registered with relative path './sw.js'",
  shipped.includes("navigator.serviceWorker.register('./sw.js'"));

// 1b. The old absolute /tradelog-pro/sw.js path is gone
assert('legacy /tradelog-pro/sw.js registration is removed',
  !shipped.includes('/tradelog-pro/sw.js'));

// 1c. Shell loads extracted CSS/JS without ES modules
assert('index.html links css/app.css', html.includes('href="css/app.css"'));
assert('index.html loads classic js modules in order',
  /src="js\/state\.js"[\s\S]*src="js\/icons\.js"[\s\S]*src="js\/storage\.js"[\s\S]*src="js\/theme\.js"[\s\S]*src="js\/finance\.js"[\s\S]*src="js\/sanitize\.js"[\s\S]*src="js\/app\.js"/.test(html) &&
  !/type\s*=\s*["']module["']/.test(html));
assert('phase-B domains are split across js files',
  shippedJs.includes('function calcPnl') &&
  shippedJs.includes('function sanitizeState') &&
  appJs.includes('function initApp'));

// 2. manifest start_url and scope are exactly /edgeory/
assert("manifest start_url is '/edgeory/'", manifest.start_url === '/edgeory/');
assert("manifest scope is '/edgeory/'", manifest.scope === '/edgeory/');

// 2b. PWA icons exist on disk and are referenced by the manifest + apple-touch
assert('icon-192.png and icon-512.png exist',
  existsSync(join(root, 'icon-192.png')) && existsSync(join(root, 'icon-512.png')));
assert('manifest icons point at Edgeory icon files',
  Array.isArray(manifest.icons) &&
  manifest.icons.some(function (i) { return i.src === 'icon-192.png' && i.sizes === '192x192'; }) &&
  manifest.icons.some(function (i) { return i.src === 'icon-512.png' && i.sizes === '512x512'; }));
assert('index.html has apple-touch-icon for icon-192.png',
  html.includes('rel="apple-touch-icon"') && html.includes('href="icon-192.png"'));

// 3. Service worker must not claim the root scope '/'
assert('service worker does not use root scope /',
  !/setScope\(\s*['"]\/['"]\s*\)/.test(sw) &&
  !/registration\.scope\s*=\s*['"]\/['"]/.test(sw));

// 3b. Service worker restricts fetch handling to its own registration scope
assert('service worker limits fetch handling to registration.scope',
  sw.includes('self.registration.scope'));

// 3c. Service worker only clears its own caches (no cross-app cache deletion)
assert("service worker deletes 'edgeory-' caches (and legacy trademory-/tradelogpro-)",
  sw.includes("indexOf('edgeory-')") &&
  sw.includes("indexOf('trademory-')") &&
  sw.includes("indexOf('tradelogpro-')"));

// 4. Navigations serve the cached shell first, so the HTML always matches the
//    cached CSS/JS of the same release; the network is only a fallback.
const shellFirst =
  /req\.mode === 'navigate'/.test(sw) &&
  /if \(isNavigation\)[\s\S]*?caches\.match\([\s\S]*?fetch\(req\)/.test(sw);
assert('navigation serves the cached shell, network only as fallback', shellFirst);

// 5. A new release waits for the user: no unconditional skipWaiting on install,
//    SKIP_WAITING message handled, and the page shows an Update banner.
const installBlock = (sw.match(/addEventListener\('install'[\s\S]*?\n\}\);/) || [''])[0];
assert('install only skips waiting for legacy releases without the banner',
  /if \(legacy\) return self\.skipWaiting\(\)/.test(installBlock) &&
  !/^\s*self\.skipWaiting\(\);/m.test(installBlock));
assert("service worker handles the 'SKIP_WAITING' message",
  /event\.data === 'SKIP_WAITING'\) self\.skipWaiting\(\)/.test(sw));
assert('page shows an Update banner and reloads on controllerchange',
  appJs.includes('function showUpdateBanner') &&
  appJs.includes("postMessage('SKIP_WAITING')") &&
  appJs.includes("addEventListener('controllerchange'"));
assert('install bypasses the HTTP cache so a release never caches stale files',
  /cache: 'reload'/.test(installBlock));

const stateJs = readFileSync(join(root, 'js', 'state.js'), 'utf8');
const pick = (src, re) => ((src.match(re) || [])[1] || '');
const swCache = pick(sw, /const CACHE = '([^']+)'/);
assert('each web release announces itself once: WHATS_NEW_ID equals sw.js CACHE',
  swCache && pick(stateJs, /var WHATS_NEW_ID = '([^']+)'/) === swCache);
assert("the in-app 'Edgeory updated' text matches the update banner note",
  pick(stateJs, /var WHATS_NEW_TEXT = '([^']+)'/) === pick(sw, /const UPDATE_NOTE = '([^']+)'/));
const scripts = [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map((m) => m[1]);
assert('every app script is precached by the service worker (' + scripts.length + ' files)',
  scripts.length > 0 && scripts.every((s) => sw.includes("'./" + s + "'")));

// Web offline: the pinned chart / Excel / PDF libraries ship with the site and are
// cached once in their own cache that survives releases.
const vendorList = (sw.match(/const VENDOR = \[([^\]]+)\]/) || [, ''])[1];
const vendorFiles = ['chart.umd.min.js', 'xlsx.full.min.js', 'jspdf.umd.min.js'];
assert('the 3 libraries are in the repo, loaded by index.html, and listed in the worker',
  vendorFiles.every((f) => existsSync(join(root, f)) && html.includes('src="' + f + '"') && vendorList.includes("'./" + f + "'")));
assert('the library cache is kept when a release clears old caches',
  /key !== CACHE && key !== VENDOR_CACHE/.test(sw) && /cacheVendor\)/.test(sw));

// Share App: one short link (edgeory/get) that sends Android to Google Play and
// everyone else to the web app, so the message never shows com.tradelog.pro.
const shareFn = (appJs.match(/function shareAppText\(\) \{[\s\S]*?\n\}/) || [''])[0];
assert('the share message carries the one edgeory/get link and no package name',
  /var SHARE_URL = 'https:\/\/smartappsflow\.net\/edgeory\/get';/.test(appJs) &&
  shareFn.includes('SHARE_URL') && !/PLAY_STORE_URL|tradelog/i.test(shareFn));
const getPage = existsSync(join(root, 'get', 'index.html')) ? readFileSync(join(root, 'get', 'index.html'), 'utf8') : '';
assert('edgeory/get sends Android to Play and others to /edgeory/, with plain links as a fallback',
  /^<!DOCTYPE html>/.test(getPage) && /\/Android\/i\.test/.test(getPage) &&
  getPage.includes("'https://play.google.com/store/apps/details?id=com.tradelog.pro'") &&
  getPage.includes("location.replace(android ? play : '/edgeory/')") &&
  getPage.includes('href="/edgeory/"'));
assert('the service worker lets edgeory/get through instead of serving the app shell',
  sw.includes(String.raw`if (/\/edgeory\/get(\/|\/index\.html)?$/.test(new URL(req.url).pathname)) return;`));

console.log(`\nPassed: ${passed}`);
console.log(`Failed: ${failed}`);
if (failed) process.exit(1);
