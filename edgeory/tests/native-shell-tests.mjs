// The Android shell around the web app: Capacitor 8, the system bars and the first-install date.
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
let passed = 0, failed = 0;
function assert(name, ok) { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name); } }
console.log('Edgeory — native shell tests\n');

const app = read('js/app.js'), pkg = JSON.parse(read('package.json')), config = JSON.parse(read('capacitor.config.json'));
const workflow = read('../.github/workflows/build-tradelogpro.yml');
const ciConfig = JSON.parse(workflow.split("<<'CFGEOF'\n")[1].split(/\n\s*CFGEOF/)[0]);

const caps = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies }).filter(([n]) => /capacitor/.test(n));
assert('every Capacitor package is on major 8', caps.length > 10 && caps.every(([, v]) => /^8\./.test(v)));
assert('the CI config matches capacitor.config.json', JSON.stringify(ciConfig) === JSON.stringify(config));

// The core plugin is disabled by name, so our plugin must not share that name.
const bars = /@CapacitorPlugin\(name = "([^"]+)"\)/.exec(read('native-android/SystemBarsPlugin.java'))[1];
assert("Capacitor's own SystemBars plugin is off", config.plugins.SystemBars.disabled === true);
assert('our system bar plugin has its own name', bars !== 'SystemBars');
assert('the theme code calls our plugin', read('js/theme.js').includes('P.' + bars + '.setStyle('));
const main = read('native-android/MainActivity.java');
assert('every native plugin is registered before super.onCreate',
  ['SystemBarsPlugin', 'InstallInfoPlugin', 'SaveFilePlugin', 'DriveAuthPlugin'].every((c) => { const i = main.indexOf('registerPlugin(' + c + '.class)'); return i > 0 && i < main.indexOf('super.onCreate(savedInstanceState)'); }));

const start = app.indexOf('function recordFirstInstall()');
const code = app.slice(start, app.indexOf('\n}\n', start) + 2);
async function run({ native = true, saved = null, result, reject = false }) {
  const store = saved === null ? {} : { tl_first_install: saved };
  const sandbox = {
    window: { Capacitor: { Plugins: { InstallInfo: { get: () => (reject ? Promise.reject(new Error('x')) : Promise.resolve(result)) } } } },
    isNativeApp: () => native,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
    Promise, Number, String, isFinite,
  };
  vm.runInNewContext(code + '\nthis.f = recordFirstInstall;', sandbox);
  await sandbox.f();
  return store.tl_first_install ?? null;
}
assert('first run stores the install date', (await run({ result: { firstInstallTime: 2000 } })) === '2000');
assert('a later reinstall keeps the earlier date', (await run({ saved: '1000', result: { firstInstallTime: 2000 } })) === '1000');
assert('an earlier date replaces a later one', (await run({ saved: '3000', result: { firstInstallTime: 2000 } })) === '2000');
assert('a damaged saved value is replaced', (await run({ saved: 'abc', result: { firstInstallTime: 2000 } })) === '2000');
assert('a missing or zero date stores nothing', (await run({ result: {} })) === null && (await run({ result: { firstInstallTime: 0 } })) === null);
assert('a plugin error stores nothing', (await run({ reject: true })) === null);
assert('the web app stores nothing', (await run({ native: false, result: { firstInstallTime: 2000 } })) === null);
assert('the date never goes into the backup file', app.split('tl_first_install').length === 3 && code.split('tl_first_install').length === 3);

// Every plugin the app calls must exist under exactly that name. A wrong name gives no error,
// only a missing plugin: screenshot import never worked on phones before 1.2.2 because of it.
const native = ['SystemBarsPlugin', 'InstallInfoPlugin', 'SaveFilePlugin', 'DriveAuthPlugin'].map((f) => /@CapacitorPlugin\(name = "([^"]+)"\)/.exec(read('native-android/' + f + '.java'))[1]);
const installed = Object.keys(pkg.dependencies).filter((n) => existsSync(new URL('../node_modules/' + n + '/dist/esm/index.js', import.meta.url)))
  .map((n) => (/registerPlugin\(['"]([^'"]+)/.exec(read('node_modules/' + n + '/dist/esm/index.js')) || [])[1]).filter(Boolean);
const called = [...new Set(['app', 'theme', 'state', 'storage', 'pro', 'drive-backup'].flatMap((f) => [...read('js/' + f + '.js').matchAll(/\b(?:Plugins|P)\.([A-Z]\w+)/g)].map((m) => m[1])))];
if (installed.length) {
  const wrong = called.filter((n) => !native.includes(n) && !installed.includes(n));
  assert('every plugin the app calls is installed under that name' + (wrong.length ? ' (unknown: ' + wrong + ')' : ''), wrong.length === 0 && called.length >= 8);
} else console.log('  - plugin names not checked: run npm ci first');
assert('the text reader is called by its real name', called.includes('CapacitorPluginMlKitTextRecognition'));

console.log(`\nPassed: ${passed}`);
console.log(`Failed: ${failed}`);
if (failed) process.exit(1);
