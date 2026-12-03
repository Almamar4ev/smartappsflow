import { stockAverage, profitLoss, positionByPercent, positionByPrice, targetLadder, compoundGrowth, positionMark, targetAverage, whatIfSell, sellCompare, liveFormat, formatInputValue, tidyNumber, separators } from './calc.js';
import { translate } from './i18n.js';

const CURRENCIES = {
  NONE: { symbol: '', after: false, label: '123' },
  USD: { symbol: '$', after: false, label: 'USD' },
  EUR: { symbol: '€', after: false, label: 'EUR' },
  GBP: { symbol: '£', after: false, label: 'GBP' },
  AED: { symbol: 'د.إ', after: true, label: 'AED' },
  SAR: { symbol: 'ر.س', after: true, label: 'SAR' },
  QAR: { symbol: 'ر.ق', after: true, label: 'QAR' },
  KWD: { symbol: 'د.ك', after: true, label: 'KWD' },
};

const STORAGE_KEY = 'basis.v1';
const LANGS = new Set(['en', 'ar', 'es', 'pt']);
const LIBRARY_CAP = 30;
// Basis Pro (owner, 20 Nov 2026) = "Plan your next move" in Average cost, one payment of $2.99.
// isPro() is the one check every Pro feature uses; it reads the entitlement cached on this device.
// BILLING 'test' = a simulated Google Play purchase for the owner's preview (nothing is charged) and the
// seven-tap switch on the version line. 'play' = Google Play Billing directly (owner, 22 Nov 2026: no
// third-party billing service, no extra account). scripts/build-release.mjs sets 'play' in store builds.
const BILLING = 'test';
const PRO_PRICE_FALLBACK = '$2.99'; // test billing only; with Google Play the store's own price string shows
// The one-time (non-consumable) product created in Play Console → Monetize → One-time products.
const PRO_PRODUCT_ID = 'basis_pro_lifetime';
// The purchase cached on this device, so Pro works offline; Google Play is asked again on every launch.
const PRO_PREVIEW_KEY = 'basis.pro';
const PRO_TEST_BOUGHT_KEY = 'basis.proTestBought';
// Multiple take-profit targets are parked (owner, 19 Nov 2026): not part of Pro, never shown.
const TARGETS_ENABLED = false;
let proTaps = [];
function isPro() {
  try { return localStorage.getItem(PRO_PREVIEW_KEY) === '1'; } catch { return false; }
}
function setPro(on) {
  try {
    if (on) localStorage.setItem(PRO_PREVIEW_KEY, '1');
    else localStorage.removeItem(PRO_PREVIEW_KEY);
  } catch {}
}
function isNativeApp() {
  return Boolean(window.Capacitor?.isNativePlatform?.());
}
const PRO_CHIP = '<span class="pro-chip">PRO</span>';
const FEEDBACK_EMAIL = 'smartappsflow@gmail.com';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.smartapps.basis';
// The one link in "Share app" and in shared results: get/index.html sends Android to Google Play and
// everyone else to the web app, and its target can change on the site without a new package.
const SHARE_URL = 'https://smartappsflow.net/basis/get';
const APP_VERSION = (typeof self !== 'undefined' && self.BASIS_VERSION) ? self.BASIS_VERSION : '1.0';
const APP_BUILD = (typeof self !== 'undefined' && self.BASIS_BUILD) ? self.BASIS_BUILD : 0;
const LTR = '\u2066';
const PDF = '\u2069';
let toastTimer = 0;
// Average cost always shows at least two buys (owner): an average needs two, and the second line invites it.
// Declared up here because loadState() runs while the module is still being evaluated.
const MIN_ROWS = 2;
let pendingDeleteId = null;
// Last buy removed with ×, kept for the 3-second Undo toast (review of build 6; owner chose 3 s).
let removedBuy = null;
let pendingDeleteAt = 0;
let saveSuggestion = '';
let pendingWorker = null;
let pendingInfo = null;
let bannerDismissed = false;

function detectLang() {
  const loc = (navigator.language || '').toLowerCase();
  if (loc.startsWith('ar')) return 'ar';
  if (loc.startsWith('es')) return 'es';
  if (loc.startsWith('pt')) return 'pt';
  return 'en';
}

const state = loadState();

const $ = (sel) => document.querySelector(sel);
const t = (key) => translate(state.lang, key);
const fill = (key, map) => Object.entries(map).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), t(key));

function defaults() {
  const theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return {
    tab: 'avg',
    lang: detectLang(),
    theme,
    currency: 'USD',
    avg: {
      rows: [{ price: '', qty: '' }, { price: '', qty: '' }],
      current: '',
      whatIf: 'lower',
      planOpen: true,
      compareOpen: false,
      sellMode: 'pct',
      buyQty: '',
      buyAmount: '',
      buyPrice: '',
      target: '',
      sellPct: '25',
      sellQty: '',
      sellPrice: '',
    },
    pnl: { side: 'long', entry: '', exit: '', qty: '' },
    pos: {
      mode: 'percent', riskMode: 'percent', fractional: false,
      balance: '', risk: '', stopPct: '', targetPct: '',
      entry: '', stopPrice: '', targetPrice: '',
      maxLev: '1', customLev: '', fee: '',
      // Pro: 2–3 take-profit targets. Target 1 is targetPct / targetPrice; every target but the last
      // has a share to close (empty = the default split), the last closes the rest.
      tpCount: '1', tp2Pct: '', tp3Pct: '', tp2Price: '', tp3Price: '', tp1Share: '', tp2Share: '',
    },
    growth: {
      capital: '', rate: '', ratePeriod: 'annual', duration: '',
      durationUnit: 'years', deposit: '', frequency: '12',
    },
    library: { avg: [], growth: [] },
  };
}

function padRows(rows) {
  const out = (Array.isArray(rows) ? rows : []).slice(0, 30);
  while (out.length < MIN_ROWS) out.push({ price: '', qty: '' });
  return out;
}

function loadState() {
  const base = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return base;
    return {
      ...base,
      ...saved,
      avg: {
        ...base.avg,
        ...saved.avg,
        rows: padRows(saved.avg?.rows),
        whatIf: saved.avg?.whatIf === 'sell' ? 'sell' : 'lower',
        sellMode: saved.avg?.sellMode === 'qty' ? 'qty' : 'pct',
        planOpen: saved.avg?.planOpen !== false,
        compareOpen: Boolean(saved.avg?.compareOpen),
      },
      pnl: { ...base.pnl, ...saved.pnl },
      pos: migratePos({ ...base.pos, ...saved.pos, fractional: Boolean(saved.pos?.fractional) }),
      growth: { ...base.growth, ...saved.growth },
      library: {
        avg: Array.isArray(saved.library?.avg) ? saved.library.avg.slice(0, LIBRARY_CAP) : [],
        growth: Array.isArray(saved.library?.growth) ? saved.library.growth.slice(0, LIBRARY_CAP) : [],
      },
      currency: CURRENCIES[saved.currency] ? saved.currency : 'USD',
      lang: LANGS.has(saved.lang) ? saved.lang : detectLang(),
      theme: saved.theme === 'dark' ? 'dark' : 'light',
      tab: ['avg', 'pnl', 'pos', 'growth'].includes(saved.tab) ? saved.tab : 'avg',
    };
  } catch {
    return base;
  }
}

// Older saves had a Cash / Margin toggle; margin had no cap, the closest broker limit is 2x.
function migratePos(pos) {
  const next = { ...pos };
  const valid = ['1', '2', '4', '10', '30', 'custom'].includes(String(next.maxLev));
  // "account" only exists in saves from before max leverage; the default maxLev ('1') is already merged
  // in by then, so the old choice decides. Once saved again, "account" is gone and maxLev is the user's.
  if ('account' in next) next.maxLev = next.account === 'margin' ? '2' : '1';
  else if (!valid) next.maxLev = '1';
  delete next.account;
  return next;
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function localeTag() {
  if (state.lang === 'es') return 'es-ES';
  if (state.lang === 'pt') return 'pt-BR';
  return 'en-US';
}

function formatNumber(value, digits) {
  return Number(value).toLocaleString(localeTag(), {
    minimumFractionDigits: digits.min,
    maximumFractionDigits: digits.max,
  });
}

function shown(value) {
  return formatInputValue(value, state.lang);
}

function moneyCore(body) {
  const currency = CURRENCIES[state.currency];
  if (!currency?.symbol) return body;
  return currency.after ? `${body} ${currency.symbol}` : `${currency.symbol}${body}`;
}

// Display rules (owner's decision, 1.0). Every calculation keeps full precision.
//   money / prices >= 1 / averages / percents : whole → no decimals ($77, +50%); otherwise 2 ($79.60, +38.19%)
//   prices below 1                            : 4 significant digits ($0.4523, $0.00001234), at least 2 decimals
//   quantities                                : bare when whole, precise when fractional (qty)
//   Compound calculator                       : whole money everywhere (growthMoney) — long-range estimates
const TWO = { min: 2, max: 2 };

// Whole once rounded to cents → no decimals; otherwise exactly 2 ($364.80, never $364.8).
function cents(value) {
  return Number.isInteger(Math.round(Math.abs(Number(value)) * 100) / 100) ? { min: 0, max: 0 } : TWO;
}

function money(value) {
  const negative = value < 0;
  return `${negative ? '−' : ''}${moneyCore(formatNumber(Math.abs(value), cents(value)))}`;
}

function signedMoney(value) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${moneyCore(formatNumber(Math.abs(value), cents(value)))}`;
}

function growthMoney(value) {
  const rounded = Math.round(Number(value));
  return `${rounded < 0 ? '−' : ''}${moneyCore(formatNumber(Math.abs(rounded), { min: 0, max: 0 }))}`;
}

function signedGrowthMoney(value) {
  const rounded = Math.round(Number(value));
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  return `${sign}${moneyCore(formatNumber(Math.abs(rounded), { min: 0, max: 0 }))}`;
}

function price(value) {
  const n = Number(value);
  if (!(Math.abs(n) < 1) || n === 0) return formatNumber(n, cents(n));
  const sig = Number(n).toLocaleString(localeTag(), { maximumSignificantDigits: 4 });
  const decimals = (sig.split(/[.,]/)[1] || '').length;
  return decimals >= 2 ? sig : formatNumber(n, TWO);
}

// Count + unit with real plural forms (Intl.PluralRules). Arabic: سنة واحدة · سنتان · 3 سنوات · 11 سنة.
const UNIT_FORMS = {
  en: { years: { one: '{n} year', other: '{n} years' }, months: { one: '{n} month', other: '{n} months' } },
  es: { years: { one: '{n} año', other: '{n} años' }, months: { one: '{n} mes', other: '{n} meses' } },
  pt: { years: { one: '{n} ano', other: '{n} anos' }, months: { one: '{n} mês', other: '{n} meses' } },
  ar: {
    years: { one: 'سنة واحدة', two: 'سنتان', few: '{n} سنوات', many: '{n} سنة', other: '{n} سنة' },
    months: { one: 'شهر واحد', two: 'شهران', few: '{n} أشهر', many: '{n} شهرا', other: '{n} شهر' },
    shares: { one: 'سهم واحد', two: 'سهمان', few: '{n} أسهم', many: '{n} سهما', other: '{n} سهم' },
  },
};
UNIT_FORMS.en.shares = { one: '{n} share', other: '{n} shares' };
UNIT_FORMS.es.shares = { one: '{n} acción', other: '{n} acciones' };
UNIT_FORMS.pt.shares = { one: '{n} ação', other: '{n} ações' };

function countUnit(count, unit, wrap = (s) => s) {
  const n = Number(count);
  const table = UNIT_FORMS[state.lang] || UNIT_FORMS.en;
  const forms = table[unit] || table.years;
  let category = 'other';
  try { category = new Intl.PluralRules(state.lang).select(n); } catch {}
  const form = forms[category] || forms.other;
  return form.replace('{n}', wrap(formatInputValue(String(count), state.lang)));
}

function moneyPrice(value) {
  return moneyCore(price(value));
}

// Quantities: whole numbers bare (50), fractions up to 4 decimals (12.5); below 1 up to 8 (0.00125 BTC).
function qty(value) {
  return formatNumber(value, { min: 0, max: Math.abs(Number(value)) >= 1 ? 4 : 8 });
}

// The word after a big number (owner, 20 Nov 2026). Arabic: up to 10 "أسهم" (0.5 أسهم · 2 أسهم ·
// 6 أسهم · 10 أسهم), above 10 "سهم" (13 سهم · 33 سهم). Never the dual: "2 سهمان" reads "two two-shares".
const HERO_SHARE_WORDS = {
  en: { one: 'share', other: 'shares' },
  es: { one: 'acción', other: 'acciones' },
  pt: { one: 'ação', other: 'ações' },
};

function heroShareWord(count) {
  if (state.lang === 'ar') return Number(count) <= 10 ? 'أسهم' : 'سهم';
  const forms = HERO_SHARE_WORDS[state.lang] || HERO_SHARE_WORDS.en;
  let category = 'other';
  try { category = new Intl.PluralRules(state.lang).select(Number(count)); } catch {}
  return forms[category] || forms.other;
}

function heroCount(count) {
  return `${numSpan(qty(count))} <span class="count-word">${heroShareWord(count)}</span>`;
}

// The digits qty() would show (4 decimals from 1 up, 8 below), as a number for countUnit.
function roundQty(value) {
  const n = Number(value);
  const digits = Math.abs(n) >= 1 ? 4 : 8;
  return Math.round(n * 10 ** digits) / 10 ** digits;
}

function pct(value) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${formatNumber(Math.abs(value), cents(value))}%`;
}

function plainPct(value) {
  return `${formatNumber(value, cents(value))}%`;
}

function themeColor() {
  return state.theme === 'dark' ? '#12110f' : '#f4f0e7';
}

// Android draws the app under the status and navigation bars (target SDK 35+). Their icons follow the
// phone's theme by default, not the app's: dark paper with dark icons made the clock unreadable.
// DARK = light icons for a dark background, LIGHT = dark icons for paper.
function syncSystemBars() {
  const cap = window.Capacitor;
  const bars = cap?.isNativePlatform?.() && cap.Plugins?.SystemBars;
  if (!bars?.setStyle) return;
  bars.setStyle({ style: state.theme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
}

function applyChrome() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.dataset.theme = state.theme;
  const theme = document.querySelector('meta[name="theme-color"]');
  if (theme) theme.content = themeColor();
  syncSystemBars();
  document.title = `${t('appName')} — ${t('tagline')}`;
  $('#brand-name').textContent = t('appName');
  $('#brand-lead').textContent = t('tagline');
  $('#settings-open').setAttribute('aria-label', t('settings'));
  const shareOpen = $('#share-open');
  if (shareOpen) shareOpen.setAttribute('aria-label', t('shareApp'));
  $('#sheet-title').textContent = t('settings');
  $('#sheet-close').setAttribute('aria-label', t('close'));
  $('#lang-label').textContent = t('language');
  $('#currency-label').textContent = t('currency');
  $('#currency-none').textContent = t('noCurrency');
  $('#theme-label').textContent = t('appearance');
  $('#theme-light').textContent = t('light');
  $('#theme-dark').textContent = t('dark');
  $('#privacy-link').textContent = t('privacy');
  $('#rate-title').textContent = t('rateApp');
  $('#rate-hint').textContent = t('rateHint');
  $('#feedback-title').textContent = t('feedback');
  $('#feedback-hint').textContent = t('feedbackHint');
  $('#save-title').textContent = t('saveCalc');
  $('#save-close').setAttribute('aria-label', t('close'));
  $('#save-name-label').textContent = t('saveName');
  $('#save-name-hint').textContent = t('saveNameHint');
  $('#save-confirm').textContent = t('save');
  $('#library-title').textContent = t('savedCalcs');
  $('#library-close').setAttribute('aria-label', t('close'));
  $('#lang').value = state.lang;
  $('#currency').value = state.currency;
  paintVersion();
  paintProRow();
  syncThemeButtons();
  renderNav();
  paintUpdateUI();
}

function syncThemeButtons() {
  $('#theme-light').setAttribute('aria-pressed', String(state.theme === 'light'));
  $('#theme-dark').setAttribute('aria-pressed', String(state.theme === 'dark'));
}

function renderNav() {
  const items = [
    ['avg', 'navAvg', iconBars()],
    ['pnl', 'navPnl', iconPnl()],
    ['pos', 'navSize', iconSize()],
    ['growth', 'navGrowth', iconGrowth()],
  ];
  $('#nav').innerHTML = items.map(([id, key, icon]) => `
    <button type="button" data-tab="${id}" ${state.tab === id ? 'aria-current="page"' : ''}>
      ${icon}<span>${t(key)}</span>
    </button>`).join('');
}

function field(id, label, bind, unit, value, placeholder = '0', hintId = '') {
  return `<div class="field">
    <label for="${id}">${label}</label>
    <div class="control">
      <input id="${id}" data-bind="${bind}" data-numeric="1" type="text" inputmode="decimal" autocomplete="off" placeholder="${esc(placeholder)}" value="${esc(shown(value))}" data-shown="${esc(shown(value))}">
      ${unit ? `<span class="unit" data-unit="${unit}"></span>` : ''}
    </div>
    ${hintId ? `<p class="hint" id="${hintId}" hidden></p>` : ''}
  </div>`;
}

// "Take profit (optional)": the word in brackets, like "Fees (optional)".
function optionalLabel(key) {
  return `${t(key)} (${t('optional').toLocaleLowerCase()})`;
}

function segment(press, options) {
  const [group, key] = press.split('.');
  return `<div class="segment" role="group">${options.map((option) => `
    <button type="button" data-press="${press}" data-value="${option.value}" aria-pressed="${state[group][key] === option.value ? 'true' : 'false'}">${option.label}</button>
  `).join('')}</div>`;
}

function screenHead(title, lead) {
  return `<header class="screen"><h1>${title}</h1><p>${lead}</p></header>`;
}

function renderMain() {
  const views = { avg: viewAverage, pnl: viewPnl, pos: viewPosition, growth: viewGrowth };
  $('#main').innerHTML = views[state.tab]();
  $('#main').scrollTop = 0;
  paint();
}

function rerenderKeepingScroll() {
  const top = $('#main').scrollTop;
  renderMain();
  if (state.tab === 'avg') paintRows();
  $('#main').scrollTop = top;
}

// Test billing only: seven taps on the version line within three seconds switch Pro on or off, so the
// owner can see both states. Gone with real billing (a release must never unlock Pro this way).
function onVersionTap() {
  if (BILLING !== 'test') return;
  const now = Date.now();
  proTaps = [...proTaps.filter((at) => now - at < 3000), now];
  if (proTaps.length < 7) return;
  proTaps = [];
  const on = !isPro();
  setPro(on);
  refreshPro();
  if (state.tab !== 'avg') rerenderKeepingScroll();
  toast(t(on ? 'proOn' : 'proOff'));
}

function paintVersion() {
  const version = $('#version-label');
  if (!version) return;
  version.textContent = fill('versionName', { v: APP_BUILD ? `${APP_VERSION} (${fill('buildN', { n: APP_BUILD })})` : APP_VERSION })
    + (isPro() ? ' · PRO' : '');
}

// "Plan your next move" is Basis Pro. Without Pro the card shows its title and opens the paywall.
function lockedPlanSection() {
  return `<section class="plan locked" id="plan" hidden>
      <button type="button" class="plan-head" data-act="open-pro">
        <span><b>${t('planNext')} ${PRO_CHIP}</b><small>${t('planNextLead')}</small></span>
        <svg class="lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>
      </button>
    </section>`;
}

function planSection() {
  const planOpen = state.avg.planOpen !== false;
  const lower = state.avg.whatIf !== 'sell';
  const byPct = state.avg.sellMode !== 'qty';
  return `<section class="plan${planOpen ? ' open' : ''}" id="plan" hidden>
      <button type="button" class="plan-head" data-act="toggle-plan" aria-expanded="${planOpen ? 'true' : 'false'}">
        <span><b>${t('planNext')}</b><small>${t('planNextLead')}</small></span>
        <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
      </button>
      <div class="plan-body" id="plan-body" ${planOpen ? '' : 'hidden'}>
        ${segment('avg.whatIf', [{ value: 'lower', label: t('lowerAvg') }, { value: 'sell', label: t('sellPart') }])}
        <div class="plan-tool" id="lower-tool" ${lower ? '' : 'hidden'}>
          <div class="grid-2">
            ${field('target-avg', t('targetAvg'), 'avg.target', 'currency', state.avg.target)}
            ${field('buy-price', t('buyPrice'), 'avg.buyPrice', 'currency', state.avg.buyPrice)}
          </div>
          <div id="lower-out"></div>
        </div>
        <div class="plan-tool" id="sell-tool" ${lower ? 'hidden' : ''}>
          ${segment('avg.sellMode', [{ value: 'pct', label: t('sellByPct') }, { value: 'qty', label: t('sellByQty') }])}
          <div class="grid-2">
            <div id="sell-pct-wrap" ${byPct ? '' : 'hidden'}>${field('sell-pct', t('sellPct'), 'avg.sellPct', 'percent', state.avg.sellPct)}</div>
            <div id="sell-qty-wrap" ${byPct ? 'hidden' : ''}>${field('sell-qty', t('shares'), 'avg.sellQty', '', state.avg.sellQty, '0')}</div>
            ${field('sell-price', t('sellPrice'), 'avg.sellPrice', 'currency', state.avg.sellPrice)}
          </div>
          <div id="sell-out"></div>
          <button type="button" class="link-btn" id="compare-toggle" data-act="toggle-compare" aria-expanded="${state.avg.compareOpen ? 'true' : 'false'}">${state.avg.compareOpen ? t('hideCompare') : t('compareAmounts')}</button>
          <div id="compare-out" ${state.avg.compareOpen ? '' : 'hidden'}></div>
        </div>
        <p class="plan-note">${t('journalHint')}</p>
      </div>
    </section>`;
}

function viewAverage() {
  return `${screenHead(t('avgTitle'), t('avgLead'))}
    <div class="stack">
      <section class="answer" id="answer"></section>
      <div id="snapshot"></div>
      <div class="buys">
        <div class="buys-head" aria-hidden="true"><span>${t('price')}</span><span>${t('shares')}</span></div>
        <div id="rows"></div>
      </div>
      <button type="button" class="add-btn" data-act="add-row">${t('addBuy')}</button>
      ${field('current', optionalLabel('currentPrice'), 'avg.current', 'currency', state.avg.current)}
      ${isPro() ? planSection() : lockedPlanSection()}
      ${saveBar()}
    </div>`;
}

function viewPnl() {
  return `${screenHead(t('pnlTitle'), t('pnlLead'))}
    <div class="stack" id="fields">
      ${segment('pnl.side', [{ value: 'long', label: t('long') }, { value: 'short', label: t('short') }])}
      <div class="grid-2">
        ${field('entry', t('entry'), 'pnl.entry', 'currency', state.pnl.entry)}
        ${field('exit', t('exit'), 'pnl.exit', 'currency', state.pnl.exit)}
      </div>
      ${field('qty', t('qty'), 'pnl.qty', '', state.pnl.qty, '0')}
      <p class="hint">${t('feesNote')}</p>
      <section class="answer" id="answer"></section>
      <div id="detail"></div>
    </div>`;
}

// Max leverage at the broker (replaces Cash / Margin, in both modes) + optional fees.
const LEVERAGE_CHIPS = ['1', '2', '4', '10', '30', 'custom'];

function leverageBlock() {
  const custom = state.pos.maxLev === 'custom';
  const feeOpen = Number(state.pos.fee) > 0;
  return `<div class="lev-block">
      <span class="lev-label">${t('maxLev')}</span>
      ${segment('pos.maxLev', LEVERAGE_CHIPS.map((value) => ({
        value,
        label: value === 'custom' ? t('levCustom') : value === '1' ? `1x <small>${t('levCashChip')}</small>` : `${value}x`,
      })))}
      <div id="custom-lev-wrap" ${custom ? '' : 'hidden'}>${field('custom-lev', t('levCustom'), 'pos.customLev', 'lev', state.pos.customLev, '20')}</div>
      <p class="hint" id="lev-hint"></p>
      <div class="lev-notes" id="lev-notes" hidden></div>
    </div>
    <details class="fees" ${feeOpen ? 'open' : ''}>
      <summary><span id="fees-title">${t('feesToggle')}</span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary>
      ${field('fee', t('feesLabel'), 'pos.fee', 'percent', state.pos.fee, '0.1')}
    </details>`;
}

function maxLeverage() {
  return state.pos.maxLev === 'custom' ? state.pos.customLev : state.pos.maxLev;
}

// Risk with its % / currency switch inside the field, so the choice costs no extra row.
// The hint under it turns the value into the other unit ("= $30 of your balance").
function riskField() {
  const amount = state.pos.riskMode === 'amount';
  const currency = CURRENCIES[state.currency];
  const option = (value, label, on) => `<button type="button" data-press="pos.riskMode" data-value="${value}" aria-pressed="${on ? 'true' : 'false'}">${esc(label)}</button>`;
  return `<div class="field">
    <label for="risk">${t('risk')}</label>
    <div class="control has-switch">
      <input id="risk" data-bind="pos.risk" data-numeric="1" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(shown(state.pos.risk))}" data-shown="${esc(shown(state.pos.risk))}">
      <div class="unit-switch" role="group">${option('percent', '%', !amount)}${option('amount', currency.symbol || currency.label, amount)}</div>
    </div>
    <p class="hint" id="risk-hint"></p>
  </div>`;
}

// Pro: several take-profit targets. Same slim cards as the buy list: "Target 1" and × on one line,
// the target and the share to close under it. The last target closes the rest (read-only).
const TP_KEYS = { percent: ['targetPct', 'tp2Pct', 'tp3Pct'], price: ['targetPrice', 'tp2Price', 'tp3Price'] };
const TP_SHARE_KEYS = ['tp1Share', 'tp2Share'];
const TP_SHARE_DEFAULTS = { 2: ['50'], 3: ['50', '25'] };
const X_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function tpCount() {
  const n = Number(state.pos.tpCount);
  return TARGETS_ENABLED && isPro() && n >= 2 ? Math.min(3, n) : 1;
}

function tpShares(n) {
  return TP_SHARE_KEYS.slice(0, n - 1).map((key, i) => state.pos[key] || TP_SHARE_DEFAULTS[n][i]);
}

function tpRest(n) {
  return 100 - tpShares(n).reduce((sum, value) => sum + Number(value || 0), 0);
}

// The two modes keep their own targets (a move in %, or a price). When the user switches mode and the
// other side is empty, carry the targets over: 10% from an entry of 100 becomes 110 for a long, 90 for
// a short, and back. It needs the entry and the stop (the stop gives the direction), so it runs on a
// mode switch and when the entry or stop field is left, never while a number is still being typed.
function bridgeTargets() {
  const n = tpCount();
  const pctKeys = TP_KEYS.percent.slice(0, n);
  const priceKeys = TP_KEYS.price.slice(0, n);
  const E = Number(state.pos.entry);
  const S = Number(state.pos.stopPrice);
  if (!(E > 0) || !(S > 0) || S === E) return false;
  const long = S < E;
  const empty = (keys) => keys.every((key) => !String(state.pos[key] ?? '').trim());
  const round = (value, digits) => String(Math.round(value * 10 ** digits) / 10 ** digits);
  if (state.pos.mode === 'price' && empty(priceKeys) && !empty(pctKeys)) {
    priceKeys.forEach((key, i) => {
      const move = Number(state.pos[pctKeys[i]]);
      if (!(move > 0) || (!long && move >= 100)) return;
      const value = E * (1 + (long ? move : -move) / 100);
      state.pos[key] = value >= 1 ? round(value, 2) : String(Number(value.toPrecision(4)));
    });
  } else if (state.pos.mode === 'percent' && empty(pctKeys) && !empty(priceKeys)) {
    pctKeys.forEach((key, i) => {
      const T = Number(state.pos[priceKeys[i]]);
      if (T > 0 && (long ? T > E : T < E)) state.pos[key] = round((Math.abs(T - E) / E) * 100, 2);
    });
  } else {
    return false;
  }
  return true;
}

function showBridgedTargets() {
  const n = tpCount();
  TP_KEYS[state.pos.mode === 'price' ? 'price' : 'percent'].slice(0, n).forEach((key, i) => {
    const input = document.getElementById(n > 1 ? `tp-${i}` : 'target');
    if (!input) return;
    input.value = shown(state.pos[key]);
    input.dataset.shown = input.value;
  });
}

function numberInput(id, bind, value, label, placeholder = '0') {
  return `<input id="${id}" data-bind="${bind}" data-numeric="1" type="text" inputmode="decimal" autocomplete="off" aria-label="${esc(label)}" placeholder="${esc(placeholder)}" value="${esc(shown(value))}" data-shown="${esc(shown(value))}">`;
}

function addTargetButton() {
  const key = state.pos.mode === 'price' ? 'targetPrice' : 'targetPct';
  return TARGETS_ENABLED && isPro() ? `<button type="button" class="add-btn tp-add" data-act="add-tp" ${Number(state.pos[key]) > 0 ? '' : 'hidden'}>${t('addSecondTarget')} ${PRO_CHIP}</button>` : '';
}

// Each target reads like a sentence, the way the owner understood it from a table: "When the price moves
// your way by [10%]", "Sell of the position [50%]", "Gain +$50". The last target sells the rest (text,
// not a field), and the gain is live inside the card.
function targetsBlock(mode) {
  const n = tpCount();
  const unit = mode === 'percent' ? 'percent' : 'currency';
  const atLabel = t(mode === 'percent' ? 'tpAt' : 'tpAtPrice');
  // The split shows as real numbers (50, 25), never as faint placeholders that look empty.
  TP_SHARE_KEYS.slice(0, n - 1).forEach((key, i) => { if (!state.pos[key]) state.pos[key] = TP_SHARE_DEFAULTS[n][i]; });
  const rows = TP_KEYS[mode].slice(0, n).map((key, i) => {
    const name = fill('tpN', { n: i + 1 });
    const last = i === n - 1;
    const sell = last
      ? `<b class="tp-rest" id="tp-rest">${fill('tpRestIs', { pct: numSpan(plainPct(Math.max(0, tpRest(n)))) })}</b>`
      : `<div class="control">${numberInput(`tp-share-${i}`, `pos.${TP_SHARE_KEYS[i]}`, state.pos[TP_SHARE_KEYS[i]], `${t('tpSell')} · ${name}`)}<span class="unit" data-unit="percent"></span></div>`;
    return `<div class="tp-card">
      <div class="tp-top"><span class="tp-name">${name}</span><button type="button" class="buy-remove" data-act="remove-tp" data-index="${i}" aria-label="${esc(`${t('remove')} · ${name}`)}">${X_ICON}</button></div>
      <div class="tp-line"><label for="tp-${i}">${atLabel}</label><div class="control">${numberInput(`tp-${i}`, `pos.${key}`, state.pos[key], `${atLabel} · ${name}`)}<span class="unit" data-unit="${unit}"></span></div></div>
      ${mode === 'price' ? `<p class="hint tp-hint" id="tp-pct-${i}" hidden></p>` : ''}
      <div class="tp-line"><span>${t('tpSell')}</span>${sell}</div>
      <div class="tp-line tp-gain"><span id="tp-gain-label-${i}">${t('tpGain')}</span><b class="num" id="tp-gain-${i}">—</b></div>
    </div>`;
  }).join('');
  return `<div class="tps">
    <div class="tps-title"><span>${t(mode === 'percent' ? 'targetPct' : 'targetPrice')}</span>${PRO_CHIP}</div>
    <p class="hint">${t('tpIntro')}</p>
    ${rows}
    ${n < 3 ? `<button type="button" class="add-btn" data-act="add-tp">${t('addTarget')}</button>` : ''}
  </div>`;
}

function viewPosition() {
  if (bridgeTargets()) save();
  const byPercent = state.pos.mode === 'percent';
  const ladder = tpCount() > 1;
  const fields = byPercent ? `
    ${field('balance', t('balance'), 'pos.balance', 'currency', state.pos.balance)}
    ${riskField()}
    ${field('stop', t('stopPct'), 'pos.stopPct', 'percent', state.pos.stopPct)}
    ${ladder ? targetsBlock('percent') : `${field('target', optionalLabel('targetPct'), 'pos.targetPct', 'percent', state.pos.targetPct)}${addTargetButton()}`}
    ${leverageBlock()}` : `
    ${field('balance', t('balance'), 'pos.balance', 'currency', state.pos.balance)}
    ${field('entry', t('entry'), 'pos.entry', 'currency', state.pos.entry)}
    ${riskField()}
    <div class="field-group">
      ${ladder ? field('stop', t('stopPrice'), 'pos.stopPrice', 'currency', state.pos.stopPrice, '0', 'stop-pct-hint') : `<div class="grid-2">
        ${field('stop', t('stopPrice'), 'pos.stopPrice', 'currency', state.pos.stopPrice, '0', 'stop-pct-hint')}
        ${field('target', optionalLabel('targetPrice'), 'pos.targetPrice', 'currency', state.pos.targetPrice, '0', 'target-pct-hint')}
      </div>`}
    </div>
    ${ladder ? targetsBlock('price') : addTargetButton()}
    <button type="button" class="toggle-row" data-act="toggle-fractional" aria-pressed="${state.pos.fractional ? 'true' : 'false'}">
      <span>${t('fractionalShares')}</span><i></i>
    </button>
    ${leverageBlock()}`;
  return `${screenHead(t('sizeTitle'), t('sizeLead'))}
    <div class="stack" id="fields">
      ${segment('pos.mode', [{ value: 'percent', label: t('byPercent') }, { value: 'price', label: t('byPrice') }])}
      ${fields}
      <section class="answer" id="answer"></section>
      <div id="detail"></div>
    </div>`;
}

function viewGrowth() {
  return `${screenHead(t('growthTitle'), t('growthLead'))}
    <div class="stack">
      ${field('capital', t('capital'), 'growth.capital', 'currency', state.growth.capital)}
      <div class="grid-2">
        ${field('rate', t('rate'), 'growth.rate', 'percent', state.growth.rate)}
        <div class="field">
          <label for="rate-period">${t('period')}</label>
          <select id="rate-period" data-bind="growth.ratePeriod">
            <option value="annual" ${state.growth.ratePeriod === 'annual' ? 'selected' : ''}>${t('perYear')}</option>
            <option value="monthly" ${state.growth.ratePeriod === 'monthly' ? 'selected' : ''}>${t('perMonth')}</option>
            <option value="weekly" ${state.growth.ratePeriod === 'weekly' ? 'selected' : ''}>${t('perWeek')}</option>
          </select>
        </div>
      </div>
      <div class="grid-2">
        ${field('duration', t('duration'), 'growth.duration', '', state.growth.duration)}
        <div class="field">
          <label for="duration-unit">${t('unit')}</label>
          <select id="duration-unit" data-bind="growth.durationUnit">
            <option value="years" ${state.growth.durationUnit === 'years' ? 'selected' : ''}>${t('years')}</option>
            <option value="months" ${state.growth.durationUnit === 'months' ? 'selected' : ''}>${t('months')}</option>
          </select>
        </div>
      </div>
      ${field('deposit', optionalLabel('deposit'), 'growth.deposit', 'currency', state.growth.deposit)}
      <div class="field">
        <label for="frequency">${t('compounding')}</label>
        <select id="frequency" data-bind="growth.frequency">
          ${[['365', 'daily'], ['52', 'weekly'], ['12', 'monthly'], ['4', 'quarterly'], ['1', 'annually']].map(([value, key]) =>
            `<option value="${value}" ${state.growth.frequency === value ? 'selected' : ''}>${t(key)}</option>`).join('')}
        </select>
      </div>
      <section class="answer" id="answer"></section>
      <div id="detail"></div>
      ${saveBar()}
    </div>`;
}

function saveBar() {
  const count = libraryFor(state.tab).length;
  return `<div class="keep">
    <button type="button" class="keep-pin" data-act="open-save">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M7 4.5h10v15.2l-5-3.1-5 3.1V4.5z"/></svg>
      ${t('saveCalc')}
    </button>
    <button type="button" class="keep-shelf" data-act="open-library">
      ${t('savedCalcs')}${count ? `<i>${count}</i>` : ''}
    </button>
  </div>`;
}

function paintKeep() {
  const host = document.querySelector('.keep');
  if (host) host.outerHTML = saveBar();
}

function namedSummary(tab, data) {
  if (tab === 'avg') {
    const summary = stockAverage(data?.rows || []);
    return summary.ok ? moneyPrice(summary.average) : '—';
  }
  const result = compoundGrowth(data || {});
  return result.ok ? money(result.finalBalance) : '—';
}

function keepPreview(tab = state.saveTab || state.tab) {
  if (tab === 'avg') {
    const summary = stockAverage(state.avg.rows);
    return summary.ok ? `${t('avgPrice')} · ${moneyPrice(summary.average)}` : t('needBuy');
  }
  const result = compoundGrowth(state.growth);
  return result.ok ? `${t('finalBalance')} · ${growthMoney(result.finalBalance)}` : t('waiting');
}

// One slim card per buy: "Buy 1" and × on one line, price and shares under it. The column titles sit
// once above the list (.buys-head), so each buy no longer repeats its own labels (owner's pick, build 6).
function buyInput(kind, index, value) {
  const label = `${t(kind === 'price' ? 'price' : 'shares')} · ${fill('buyN', { n: index + 1 })}`;
  return `<div class="control">
      <input id="${kind}-${index}" data-bind="avg.row.${index}.${kind}" data-numeric="1" type="text" inputmode="decimal" autocomplete="off" aria-label="${esc(label)}" placeholder="0" value="${esc(shown(value))}" data-shown="${esc(shown(value))}">
      ${kind === 'price' ? '<span class="unit" data-unit="currency"></span>' : ''}
    </div>`;
}

function removeButton(index) {
  return `<button type="button" class="buy-remove" data-act="remove-row" data-index="${index}" aria-label="${esc(`${t('remove')} · ${fill('buyN', { n: index + 1 })}`)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
}

function buyRowHtml(row, index) {
  const canRemove = state.avg.rows.length > MIN_ROWS;
  return `
    <div class="buy">
      <span class="buy-n">${fill('buyN', { n: index + 1 })}</span>
      ${buyInput('price', index, row.price)}
      ${buyInput('qty', index, row.qty)}
      <span class="buy-x">${canRemove ? removeButton(index) : ''}</span>
    </div>`;
}

function paintRows() {
  const host = $('#rows');
  if (!host) return;
  host.innerHTML = state.avg.rows.map((row, index) => buyRowHtml(row, index)).join('');
  syncUnits();
}

function appendBuyRow() {
  const host = $('#rows');
  if (!host) return;
  const index = state.avg.rows.length - 1;
  host.insertAdjacentHTML('beforeend', buyRowHtml(state.avg.rows[index], index));
  reindexBuyRows();
  syncUnits();
}

function reindexBuyRows() {
  const host = $('#rows');
  if (!host) return;
  const canRemove = state.avg.rows.length > MIN_ROWS;
  [...host.children].forEach((buy, index) => {
    const number = buy.querySelector('.buy-n');
    if (number) number.textContent = fill('buyN', { n: index + 1 });
    const slot = buy.querySelector('.buy-x');
    if (slot) slot.innerHTML = canRemove ? removeButton(index) : '';
    buy.querySelectorAll('[data-bind]').forEach((input) => {
      const key = input.dataset.bind.split('.').pop();
      input.dataset.bind = `avg.row.${index}.${key}`;
      input.id = `${key}-${index}`;
      input.setAttribute('aria-label', `${t(key === 'price' ? 'price' : 'shares')} · ${fill('buyN', { n: index + 1 })}`);
    });
  });
}

function syncUnits() {
  const symbol = CURRENCIES[state.currency].symbol;
  document.querySelectorAll('[data-unit]').forEach((el) => {
    if (el.dataset.unit === 'currency') {
      el.textContent = symbol;
      el.hidden = !symbol;
    } else if (el.dataset.unit === 'percent') {
      el.textContent = '%';
      el.hidden = false;
    } else if (el.dataset.unit === 'lev') {
      el.textContent = 'x';
      el.hidden = false;
    } else if (el.dataset.unit === 'risk') {
      const amount = state.pos.riskMode === 'amount';
      el.textContent = amount ? symbol : '%';
      el.hidden = amount && !symbol;
    }
  });
  paintRiskHint();
}

function paintRiskHint() {
  const hint = $('#risk-hint');
  if (!hint) return;
  const amount = state.pos.riskMode === 'amount';
  const balance = Number(state.pos.balance);
  const risk = Number(state.pos.risk);
  if (balance > 0 && risk > 0) {
    hint.innerHTML = amount
      ? fill('riskIsPct', { pct: numSpan(plainPct((risk / balance) * 100)) })
      : fill('riskIsAmount', { money: numSpan(money((balance * risk) / 100)) });
  } else {
    hint.textContent = amount ? t('riskHintAmount') : t('riskHintPercent');
  }
}

// Switching % <-> currency keeps the same money at risk: 3% of $1,000 becomes $30, and back.
function convertRisk(to) {
  const balance = Number(state.pos.balance);
  const risk = Number(state.pos.risk);
  if (!(balance > 0 && risk > 0) || to === state.pos.riskMode) return;
  const next = to === 'amount' ? (balance * risk) / 100 : (risk / balance) * 100;
  state.pos.risk = String(Math.round(next * 100) / 100);
  const input = $('#risk');
  if (input) {
    input.value = shown(state.pos.risk);
    input.dataset.shown = input.value;
  }
}

// text: true when the value mixes a number and words ("6 shares"); only the number inside is LTR then.
function answer(host, { ready, tone, kicker, value, prompt, sub, text }) {
  host.className = `answer${ready ? ` ready ${tone || ''}${text ? ' count' : ''}` : ''}`;
  host.innerHTML = ready
    ? `<span class="result-label">${t('result')}</span><span class="kicker">${kicker}</span><span class="value ${text ? 'text' : 'num'}">${value}</span>${sub ? `<span class="sub">${sub}</span>` : ''}`
    : `<span class="result-label">${t('result')}</span><span class="prompt">${prompt}</span>`;
}

function stats(items, variant = '') {
  const three = variant === 'three';
  return `<div class="stats${variant ? ` ${variant}` : ''}">${items.map((item, index) => `
    <div class="stat${!three && items.length % 2 && index === items.length - 1 ? ' wide' : ''}"><span>${item.label}</span><strong class="${item.text ? 'text' : 'num'} ${item.tone || ''}">${item.value}</strong></div>
  `).join('')}</div>`;
}

function paint() {
  syncUnits();
  const answerHost = $('#answer');
  const detail = $('#detail') || $('#snapshot');
  if (!answerHost || !detail) return;
  if (state.tab === 'avg') paintAverage(answerHost, detail);
  else if (state.tab === 'pnl') paintPnl(answerHost, detail);
  else if (state.tab === 'pos') paintPosition(answerHost, detail);
  else paintGrowth(answerHost, detail);
  fitNumbers($('#main'));
}

function paintAverage(answerHost, snapshot) {
  const summary = stockAverage(state.avg.rows);
  const plan = $('#plan');
  // Placeholders for the buy/sell price fields follow the current price when there is one.
  const currentShown = Number(state.avg.current) > 0 ? shown(state.avg.current) : '0';
  ['#buy-price', '#sell-price'].forEach((sel) => { const el = $(sel); if (el) el.placeholder = currentShown; });
  if (!summary.ok) {
    // Same shape as a real result ("—" placeholders) so the buy rows do not jump when the first result appears.
    answer(answerHost, { ready: true, kicker: t('avgPrice'), value: '—' });
    answerHost.classList.add('pending');
    snapshot.innerHTML = `<div class="totals">${[t('shares'), t('shareCostLabel'), t('buys')].map((label) => `
    <div><span>${label}</span><b class="num">—</b></div>`).join('')}</div>`;
    if (plan) plan.hidden = true;
    return;
  }
  if (plan) plan.hidden = false;
  answer(answerHost, { ready: true, kicker: t('avgPrice'), value: moneyPrice(summary.average) });
  const mark = positionMark({ qty: summary.totalShares, avg: summary.average, price: state.avg.current });
  const cells = [
    { label: t('shares'), value: qty(summary.totalShares) },
    { label: t('shareCostLabel'), value: money(summary.totalCost) },
    mark.ok
      ? { label: t('profitNow'), value: signedMoney(mark.unrealized), tone: mark.unrealized >= 0 ? 'gain' : 'loss' }
      : { label: t('buys'), value: String(summary.buys) },
  ];
  snapshot.innerHTML = `<div class="totals">${cells.map((cell) => `
    <div><span>${cell.label}</span><b class="num ${cell.tone || ''}">${cell.value}</b></div>`).join('')}</div>`;
  paintLower(summary);
  paintSell(summary);
}

function usedBuyPrice() {
  const named = String(state.avg.buyPrice || '').trim();
  if (named && Number(named) > 0) return named;
  return String(state.avg.current || '').trim();
}

function paintLower(summary) {
  const host = $('#lower-out');
  if (!host) return;
  const target = targetAverage({
    qty: summary.totalShares,
    avg: summary.average,
    price: state.avg.current,
    buyPrice: state.avg.buyPrice,
    target: state.avg.target,
    whole: true,
  });
  if (target.reason === 'already') {
    host.innerHTML = `<p class="note">${fill('pickLowerTarget', { avg: numSpan(moneyPrice(summary.average)) })}</p>`;
    return;
  }
  if (target.reason === 'impossible') {
    const shownTarget = moneyPrice(Number(state.avg.target));
    host.innerHTML = `<p class="note">${fill('mustBuyBelow', { target: numSpan(shownTarget) })}</p>`;
    return;
  }
  if (!target.ok) {
    host.innerHTML = `<div class="idle">${t('enterLower')}</div>`;
    return;
  }
  const buyPrice = usedBuyPrice();
  host.innerHTML = `<div class="result-card">
    <div class="ba">
      <span class="from num">${esc(moneyPrice(summary.average))}</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      <span class="to num">${esc(moneyPrice(target.newAvg))}</span>
    </div>
    <p>${fill('buySharesAt', { q: countUnit(target.needed, 'shares', (n) => `<strong class="num">${n}</strong>`), price: `<span class="num">${moneyPrice(Number(buyPrice))}</span>` })}</p>
    <div class="facts">
      <div><span>${t('neededCost')}</span><b class="num">${esc(money(target.neededCost))}</b></div>
      <div><span>${t('sharesAfter')}</span><b class="num">${esc(qty(target.newQty))}</b></div>
    </div>
    ${target.belowTarget ? `<p class="plan-note">${t('wholeSharesBelow')}</p>` : ''}
    <button type="button" class="ghost" data-act="add-as-buy" data-price="${esc(buyPrice)}" data-qty="${esc(String(target.needed))}">${t('addAsBuy')}</button>
  </div>`;
}

function paintSell(summary) {
  const host = $('#sell-out');
  if (!host) return;
  const byQty = state.avg.sellMode === 'qty';
  const position = { qty: summary.totalShares, avg: summary.average, price: state.avg.current };
  const sold = whatIfSell({
    ...position,
    sellPct: byQty ? '' : state.avg.sellPct,
    sellQty: byQty ? state.avg.sellQty : '',
    sellPrice: state.avg.sellPrice,
    whole: true,
  });
  if (sold.reason === 'shares') {
    host.innerHTML = `<div class="note">${t('qtyTooSmall')}</div>`;
  } else if (!sold.ok) {
    host.innerHTML = `<div class="idle">${t('enterSell')}</div>`;
  } else {
    const tone = sold.realized >= 0 ? 'gain' : 'loss';
    const sellPx = Number(state.avg.sellPrice) > 0 ? Number(state.avg.sellPrice) : Number(state.avg.current);
    host.innerHTML = `<div class="result-card">
      <p>${fill('sellResult', { q: countUnit(sold.sold, 'shares', numSpan), price: `<span class="num">${moneyPrice(sellPx)}</span>`, pnl: `<strong class="num ${tone}">${signedMoney(sold.realized)}</strong>` })}</p>
      ${sold.capped ? `<p class="plan-note">${fill('sellQtyCap', { shares: countUnit(summary.totalShares, 'shares', numSpan) })}</p>` : ''}
      <div class="facts">
        <div><span>${t('youReceive')}</span><b class="num">${esc(money(sold.received))}</b></div>
        <div><span>${t('remaining')}</span><b class="num">${esc(qty(sold.remaining))}</b></div>
        <div><span>${t('returnPct')}</span><b class="num ${tone}">${esc(pct(sold.returnPct))}</b></div>
      </div>
    </div>`;
  }
  paintCompare(position);
}

function paintCompare(position) {
  const host = $('#compare-out');
  if (!host) return;
  const rows = sellCompare({ ...position, sellPrice: state.avg.sellPrice, whole: true });
  if (!rows.every((row) => row.ok)) {
    host.innerHTML = '';
    return;
  }
  // Highlight only when the row truly matches the current input: % in percent mode, share count in qty mode.
  const byQty = state.avg.sellMode === 'qty';
  const currentPct = byQty ? NaN : Math.round(Number(state.avg.sellPct));
  const currentQty = byQty ? Math.floor(Number(state.avg.sellQty)) : NaN;
  host.innerHTML = `<div class="compare">
    <div class="row head">
      <span>${t('comparePercent')}</span>
      <span class="sub">${t('shares')}</span>
      <span class="sub">${t('youReceive')}</span>
      <span class="sub">${t('realizedProfit')}</span>
    </div>
    ${rows.map((row) => `
      <button type="button" class="row${currentPct === row.pct || currentQty === row.sold ? ' active' : ''}" data-act="pick-compare" data-pct="${row.pct}">
        <span class="num">${row.pct}%</span>
        <span class="num">${qty(row.sold)}</span>
        <span class="num">${money(row.received)}</span>
        <b class="num ${row.realized >= 0 ? 'gain' : 'loss'}">${signedMoney(row.realized)}</b>
      </button>`).join('')}
  </div>`;
}

function paintPnl(answerHost, detail) {
  const result = profitLoss(state.pnl);
  if (!result.ok) {
    answer(answerHost, { ready: false, prompt: t('needPnl') });
    detail.innerHTML = '';
    return;
  }
  answer(answerHost, {
    ready: true,
    tone: result.pnl >= 0 ? 'gain' : 'loss',
    kicker: t('netPnl'),
    value: signedMoney(result.pnl),
  });
  detail.innerHTML = stats([
    { label: t('priceChange'), value: signedMoney(result.delta), tone: result.delta >= 0 ? 'gain' : 'loss' },
    { label: t('returnPct'), value: pct(result.pct), tone: result.pct >= 0 ? 'gain' : 'loss' },
  ]);
}

function paintPosition(answerHost, detail) {
  const shareMode = state.pos.mode === 'price';
  const common = {
    balance: state.pos.balance,
    riskMode: state.pos.riskMode,
    riskValue: state.pos.risk,
    maxLeverage: maxLeverage(),
    fee: state.pos.fee,
  };
  const result = shareMode
    ? positionByPrice({ ...common, entry: state.pos.entry, stop: state.pos.stopPrice, target: state.pos.targetPrice, fractional: state.pos.fractional })
    : positionByPercent({ ...common, stopPct: state.pos.stopPct, targetPct: state.pos.targetPct });
  paintLeverage(result);
  const rest = $('#tp-rest');
  if (rest) rest.innerHTML = fill('tpRestIs', { pct: numSpan(plainPct(Math.max(0, Math.round(tpRest(tpCount()) * 100) / 100))) });
  for (let i = 0; i < 3; i += 1) {
    const gain = $(`#tp-gain-${i}`);
    if (gain) { gain.textContent = '—'; gain.className = 'num'; }
    const label = $(`#tp-gain-label-${i}`);
    if (label) label.textContent = t('tpGain');
  }
  if (shareMode) paintEntryPercents();
  const addTp = $('.tp-add');
  if (addTp) addTp.hidden = !(Number(state.pos[shareMode ? 'targetPrice' : 'targetPct']) > 0);
  if (!result.ok) {
    const prompt = result.reason === 'stop' ? t('needStop') : result.reason === 'prices' ? t('needPrices') : result.reason === 'shares' ? t('needShares') : t('needBalance');
    answer(answerHost, { ready: false, prompt });
    detail.innerHTML = '';
    return;
  }
  // Price mode: the hero shows shares, with the direction and the position value right under them.
  answer(answerHost, {
    ready: true,
    tone: result.capped ? 'warn' : '',
    // Big number, small word next to it (owner, 20 Nov 2026): by price "45 shares" under the label
    // "Shares"; by percent the label sits right before the number ("Position size $600"), as in the
    // by-price line under it, instead of far away on the other side.
    kicker: shareMode ? t('quantity') : '',
    value: shareMode
      ? heroCount(roundQty(result.quantity))
      : `<span class="count-word">${t('positionValue')}</span> ${numSpan(money(result.position))}`,
    text: true,
    sub: shareMode
      ? `<span class="tag ${result.direction}">${t(result.direction === 'long' ? 'dirLong' : 'dirShort')}</span><span>${t('positionValue')} <b class="num">${money(result.position)}</b></span>`
      : '',
  });
  const blocks = [];
  if (result.riskPct > 10) blocks.push(`<p class="note warn">${t('highRisk')}</p>`);
  if (tpCount() > 1) {
    paintLadder(result, shareMode, blocks);
    detail.innerHTML = `<div class="pos-results">${blocks.join('')}</div>`;
    return;
  }
  if (result.wrongTarget) blocks.push(`<p class="note info">${t(result.direction === 'long' ? 'wrongTargetLong' : 'wrongTargetShort')}</p>`);
  // A target the round-trip fees eat: say so and give the break-even target, never a negative "gain".
  const feeEats = result.feeEatsTarget;
  if (feeEats) {
    const breakEven = shareMode ? moneyPrice(result.breakEvenPrice) : plainPct(result.breakEvenPct);
    blocks.push(`<p class="note info">${fill('feeTarget', { be: numSpan(breakEven) })}</p>`);
  }
  // Top row: risk : reward next to the position's share of the account (one label at every value;
  // above 100% it also shows the leverage used, "200% · 2x"). Bottom row: gain faces loss.
  const hasTarget = result.reward != null;
  const { risk, share } = riskAndShare(result);
  blocks.push(stats(hasTarget
    ? [
      { label: t('riskReward'), value: !feeEats && result.rr > 0 ? `1 : ${formatNumber(result.rr, cents(result.rr))}` : '—' },
      share,
      feeEats
        ? { label: t('totalReward'), value: '—' }
        : { label: t('totalReward'), value: money(result.reward), tone: result.reward >= 0 ? 'gain' : 'loss' },
      risk,
    ]
    : [share, risk]));
  if (hasTarget) {
    blocks.push(`<div class="outcome">
      ${feeEats ? '' : `<div><span>${t('ifWin')}</span><b class="num gain">${money(result.balance + result.reward)}</b></div>`}
      <div><span>${t('ifLoss')}</span><b class="num loss">${money(result.balance - result.actualRisk)}</b></div>
    </div>`);
  }
  if (result.feeRate > 0) blocks.push(`<p class="fine">${fill('feesIncluded', { amount: numSpan(money(result.fees)) })}</p>`);
  blocks.push(`<p class="fine">${t('slipNote')}</p>`);
  detail.innerHTML = `<div class="pos-results">${blocks.join('')}</div>`;
}

function riskAndShare(result) {
  return {
    risk: { label: t('totalRisk'), value: money(result.actualRisk), tone: 'loss' },
    share: {
      label: t('pctOfBalance'),
      // Above 100% the percent stops being readable (1,666.67%), so say it in words: "16.67 × your balance".
      value: result.leverage > 1.0001
        ? fill('timesBalance', { n: numSpan(formatNumber(result.leverage, cents(result.leverage))) })
        : plainPct(result.pctOfBalance),
      text: result.leverage > 1.0001,
    },
  };
}

// Pro: several targets. The same four cards (R:R and gain for every target hit), then one line per
// target with its share (and shares in price mode) and its gain, then the balance if all are hit.
function paintLadder(result, shareMode, blocks) {
  const n = tpCount();
  const ladder = targetLadder(result, {
    mode: shareMode ? 'price' : 'percent',
    entry: state.pos.entry,
    targets: TP_KEYS[shareMode ? 'price' : 'percent'].slice(0, n).map((key) => state.pos[key]),
    shares: tpShares(n),
    fractional: state.pos.fractional,
  });
  const { risk, share } = riskAndShare(result);
  if (!ladder.ok) {
    if (ladder.reason === 'shareOver') blocks.push(`<p class="note warn">${fill('tpOver', { pct: numSpan('100%') })}</p>`);
    blocks.push(stats([share, risk]));
    blocks.push(`<p class="fine">${t('slipNote')}</p>`);
    return;
  }
  const rows = ladder.rows;
  if (rows.some((row) => row.wrong)) blocks.push(`<p class="note info">${t(result.direction === 'long' ? 'wrongTargetLong' : 'wrongTargetShort')}</p>`);
  if (rows.some((row) => row.feeEats)) {
    const breakEven = shareMode ? moneyPrice(result.breakEvenPrice) : plainPct(result.breakEvenPct);
    blocks.push(`<p class="note info">${fill('feeTarget', { be: numSpan(breakEven) })}</p>`);
  }
  if (ladder.noShares >= 0) blocks.push(`<p class="note info">${fill('tpNoShares', { n: numSpan(ladder.noShares + 1) })}</p>`);
  if (!ladder.complete && !rows.some((row) => row.wrong)) blocks.push(`<p class="note">${t('tpNeed')}</p>`);
  const done = ladder.complete;
  blocks.push(stats([
    { label: t('riskReward'), value: done && ladder.rr > 0 ? `1 : ${formatNumber(ladder.rr, cents(ladder.rr))}` : '—' },
    share,
    done ? { label: t('totalReward'), value: money(ladder.total), tone: ladder.total >= 0 ? 'gain' : 'loss' } : { label: t('totalReward'), value: '—' },
    risk,
  ]));
  // The gain of each target sits in its own card (price mode: with the shares it sells).
  rows.forEach((row, i) => {
    const gain = $(`#tp-gain-${i}`);
    if (gain) {
      gain.textContent = row.gain == null ? '—' : signedMoney(row.gain);
      gain.className = `num${row.gain == null ? '' : row.gain >= 0 ? ' gain' : ' loss'}`;
    }
    const label = $(`#tp-gain-label-${i}`);
    if (label && shareMode && row.qty != null) label.innerHTML = `${t('tpGain')} · ${countUnit(row.qty, 'shares', numSpan)}`;
  });
  blocks.push(`<div class="outcome">
    ${done ? `<div><span>${t('ifAllHit')}</span><b class="num gain">${money(result.balance + ladder.total)}</b></div>` : ''}
    <div><span>${t('ifLoss')}</span><b class="num loss">${money(result.balance - result.actualRisk)}</b></div>
  </div>`);
  if (result.feeRate > 0) blocks.push(`<p class="fine">${fill('feesIncluded', { amount: numSpan(money(result.fees)) })}</p>`);
  blocks.push(`<p class="fine">${t('slipNote')}</p>`);
}

// Price mode: under the stop and every target, "= 2% of the entry price", like the hint under the risk.
// A target on the wrong side of the entry gets no line (the note in the results explains it).
function paintEntryPercents() {
  const E = Number(state.pos.entry);
  const S = Number(state.pos.stopPrice);
  const long = S > 0 && S < E;
  const line = (el, price, side) => {
    if (!el) return;
    const ok = E > 0 && price > 0 && price !== E && (side == null || side);
    el.hidden = !ok;
    const pct = numSpan(plainPct(Math.round((Math.abs(price - E) / E) * 10000) / 100));
    el.innerHTML = ok ? fill('pctOfEntry', { pct }) : '';
  };
  line($('#stop-pct-hint'), S, null);
  const sideOk = (T) => (S > 0 && S !== E ? (long ? T > E : T < E) : true);
  const T1 = Number(state.pos.targetPrice);
  line($('#target-pct-hint'), T1, sideOk(T1));
  TP_KEYS.price.forEach((key, i) => {
    const T = Number(state.pos[key]);
    line($(`#tp-pct-${i}`), T, sideOk(T));
  });
}

// Everything leverage changes sits under the chips: buying power + margin in one line,
// then the cap warning and the account-wipeout line. The fees toggle comes after them.
function paintLeverage(result) {
  const hint = $('#lev-hint');
  if (!hint) return;
  const cap = Number(maxLeverage());
  const balance = Number(state.pos.balance);
  const lev = (value) => `${formatNumber(value, cents(value))}x`;
  if (!(cap > 1)) hint.textContent = t('levCashHint');
  else if (result.ok && result.marginRequired != null) {
    hint.innerHTML = fill('levPowerMargin', { power: numSpan(money(result.buyingPower)), margin: numSpan(money(result.marginRequired)) });
  } else {
    hint.innerHTML = balance > 0 ? fill('levPowerHint', { power: numSpan(money(balance * cap)), lev: numSpan(lev(cap)) }) : '';
  }
  const feesTitle = $('#fees-title');
  if (feesTitle) {
    const fee = Number(state.pos.fee);
    // Same digits as the field ("0.1%"), not padded to two decimals.
    feesTitle.innerHTML = fee > 0 ? fill('feesSet', { pct: numSpan(`${shown(state.pos.fee)}%`) }) : t('feesToggle');
  }
  const notes = $('#lev-notes');
  if (!notes) return;
  const list = [];
  if (result.ok && result.capped) {
    list.push(`<p class="note warn">${fill('capped', {
      power: numSpan(money(result.buyingPower)), risk: numSpan(money(result.actualRisk)), asked: numSpan(money(result.requestedRisk)),
    })}</p>`);
  }
  // Once the position is bigger than the balance: the move that wipes out the account, "about" a whole
  // percent. Muted information normally; red in a frame only when an everyday move (under 10%) is enough,
  // so the red stays rare and means something. With 10x+ available, one line about isolated crypto margin.
  if (result.ok && result.wipeoutPct != null) {
    const x = result.wipeoutPct >= 1 ? Math.round(result.wipeoutPct) : Math.round(result.wipeoutPct * 10) / 10;
    list.push(`<p class="note wipe${result.wipeoutNear ? ' near' : ''}">${fill('wipeLine', { pct: numSpan(plainPct(x)) })}</p>`);
    if (Number.isFinite(cap) && cap >= 10) list.push(`<p class="note crypto">${t('cryptoIsolated')}</p>`);
  }
  notes.innerHTML = list.join('');
  notes.hidden = !list.length;
}

// Long numbers shrink to fit their card instead of breaking onto a second line. Cards on the same row
// share one size (the smallest that fits all of them), never below 13px; past that the number may wrap.
function fitNumbers(root = document) {
  const MIN = 13;
  const rows = new Map();
  root.querySelectorAll('.totals, .stats').forEach((box, index) => {
    box.querySelectorAll(':scope > div > b, :scope > .stat > strong').forEach((el) => {
      el.style.fontSize = '';
      el.style.whiteSpace = '';
      if (!el.clientWidth) return;
      const key = `${index}:${Math.round(el.parentElement.getBoundingClientRect().top)}`;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(el);
    });
  });
  const fits = (el) => el.scrollWidth <= el.clientWidth + 1;
  rows.forEach((els) => {
    if (els.every(fits)) return;
    let size = Math.min(...els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
    while (size > MIN && !els.every(fits)) {
      size = Math.max(MIN, size - 0.5);
      els.forEach((el) => { el.style.fontSize = `${size}px`; });
    }
    els.forEach((el) => { if (!fits(el)) el.style.whiteSpace = 'normal'; });
  });
}

function scheduleRows(months) {
  if (months.length <= 24) {
    return months.map((row) => ({
      label: fill('monthN', { n: row.month }),
      interest: row.interest,
      balance: row.balance,
    }));
  }
  const rows = [];
  for (let index = 0; index < months.length; index += 12) {
    const slice = months.slice(index, index + 12);
    const last = slice[slice.length - 1];
    const label = slice.length === 12
      ? fill('yearN', { n: Math.ceil(last.month / 12) })
      : fill('monthSpan', { a: slice[0].month, b: last.month });
    rows.push({
      label,
      interest: slice.reduce((sum, row) => sum + row.interest, 0),
      balance: last.balance,
    });
  }
  return rows;
}

// Points the touch cursor can snap to (set by growthChart, read by the chart pointer handlers).
let chartModel = null;

function growthChart(capital, months) {
  const values = [capital, ...months.map((row) => row.balance)];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const w = 320;
  const h = 148;
  const pad = 8;
  const span = max - min || 1;
  const coords = values.map((value, index) => {
    const x = pad + (index / (values.length - 1 || 1)) * (w - pad * 2);
    const y = pad + (1 - (value - min) / span) * (h - pad * 2);
    return [x, y];
  });
  // Snap targets: every year (and the last month) from 2 years up, otherwise every month.
  const byYear = months.length >= 24;
  const deposit = months[0]?.deposit || 0;
  const snaps = [];
  for (let i = 0; i < values.length; i += 1) {
    if (byYear && i % 12 !== 0 && i !== values.length - 1) continue;
    const invested = capital + deposit * i;
    let label = t('chartStart');
    if (i > 0) label = byYear && i % 12 === 0 ? fill('yearN', { n: i / 12 }) : fill('monthN', { n: i });
    snaps.push({ x: coords[i][0] / w, y: coords[i][1] / h, label, balance: values[i], invested, growth: values[i] - invested });
  }
  chartModel = { snaps };
  chartIndex = -1;
  const line = coords.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords.at(-1)[0].toFixed(1)},${h - pad} L${coords[0][0].toFixed(1)},${h - pad} Z`;
  return `<div class="chart-wrap" tabindex="0" dir="ltr" aria-label="${esc(t('chartHint'))}">
    <div class="chart-band" dir="${state.lang === 'ar' ? 'rtl' : 'ltr'}">
      <p class="chart-hint">${t('chartHint')}</p>
      <div class="chart-tip" hidden>
        <span class="tip-label"></span>
        <b class="tip-balance num"></b>
        <span class="tip-row"><span class="tip-key"></span> <span class="tip-growth num"></span></span>
        <span class="tip-row"><span class="tip-key"></span> <span class="tip-invested num"></span></span>
      </div>
    </div>
    <svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${t('chartTitle')}">
      <path class="area" d="${area}"></path>
      <path class="line" d="${line}"></path>
    </svg>
    <i class="chart-cursor" hidden></i>
    <i class="chart-dot" hidden></i>
  </div>
  <div class="chart-scale" dir="ltr"><span class="num">${growthMoney(capital)}</span><span class="num">${growthMoney(values.at(-1))}</span></div>`;
}

// Touch / mouse / keyboard cursor on the growth chart. One rAF per frame, no re-render:
// it only moves three absolutely positioned elements and swaps text.
let chartFrame = 0;
let chartIndex = -1;

function showChartPoint(wrap, index) {
  const snaps = chartModel?.snaps;
  if (!snaps?.length) return;
  const i = Math.max(0, Math.min(snaps.length - 1, index));
  chartIndex = i;
  const p = snaps[i];
  const svg = wrap.querySelector('.chart');
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  // SVG elements have no offsetTop; measure the plot against the wrapper instead.
  const top = svg.getBoundingClientRect().top - wrap.getBoundingClientRect().top;
  const x = p.x * width;
  const cursor = wrap.querySelector('.chart-cursor');
  const dot = wrap.querySelector('.chart-dot');
  const tip = wrap.querySelector('.chart-tip');
  cursor.hidden = false;
  dot.hidden = false;
  tip.hidden = false;
  wrap.querySelector('.chart-hint').hidden = true;
  cursor.style.transform = `translate(${x}px, ${top}px)`;
  cursor.style.height = `${height}px`;
  dot.style.transform = `translate(${x}px, ${top + p.y * height}px)`;
  tip.querySelector('.tip-label').textContent = p.label;
  tip.querySelector('.tip-balance').textContent = growthMoney(p.balance);
  const keys = tip.querySelectorAll('.tip-key');
  keys[0].textContent = t('chartGrowth');
  keys[1].textContent = t('chartInvested');
  tip.querySelector('.tip-growth').textContent = signedGrowthMoney(p.growth);
  tip.querySelector('.tip-invested').textContent = growthMoney(p.invested);
  // The readout follows the finger inside the band above the plot, clamped to the card.
  const tipWidth = tip.offsetWidth;
  const left = Math.max(0, Math.min(width - tipWidth, x - tipWidth / 2));
  tip.style.transform = `translateX(${left}px)`;
}

function chartIndexAt(wrap, clientX) {
  const snaps = chartModel?.snaps;
  if (!snaps?.length) return -1;
  const rect = wrap.getBoundingClientRect();
  const fraction = (clientX - rect.left) / rect.width;
  let best = 0;
  for (let i = 1; i < snaps.length; i += 1) {
    if (Math.abs(snaps[i].x - fraction) < Math.abs(snaps[best].x - fraction)) best = i;
  }
  return best;
}

// Touch: a finger that starts on the chart and goes up or down is scrolling the page, so the marker
// waits until the drag is clearly sideways (or the finger lifts after a tap) before it moves.
let chartTouch = null;

function onChartPointer(event) {
  const touch = event.pointerType !== 'mouse';
  if (touch && (event.type === 'pointercancel' || event.type === 'pointerup')) {
    const pending = chartTouch;
    chartTouch = null;
    // A tap (no real movement) still shows the point under the finger.
    if (event.type === 'pointercancel' || !pending || pending.active) return;
    if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 10) return;
  }
  const wrap = event.target.closest?.('.chart-wrap');
  if (!wrap) return;
  if (event.type === 'pointerdown') {
    try { wrap.setPointerCapture(event.pointerId); } catch {}
    if (touch) {
      chartTouch = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
      return;
    }
  } else if (event.type === 'pointermove' && touch) {
    if (!chartTouch || chartTouch.id !== event.pointerId) return;
    if (!chartTouch.active) {
      const dx = Math.abs(event.clientX - chartTouch.x);
      const dy = Math.abs(event.clientY - chartTouch.y);
      if (dx < 6 || dx <= dy) return;
      chartTouch.active = true;
    }
  }
  const clientX = event.clientX;
  cancelAnimationFrame(chartFrame);
  chartFrame = requestAnimationFrame(() => {
    const index = chartIndexAt(wrap, clientX);
    if (index >= 0 && index !== chartIndex) showChartPoint(wrap, index);
    else if (index >= 0 && wrap.querySelector('.chart-tip').hidden) showChartPoint(wrap, index);
  });
}

function onChartKey(event) {
  const wrap = event.target.closest?.('.chart-wrap');
  if (!wrap || !chartModel) return;
  const last = chartModel.snaps.length - 1;
  const moves = { ArrowRight: chartIndex + 1, ArrowLeft: chartIndex - 1, Home: 0, End: last };
  if (!(event.key in moves)) return;
  event.preventDefault();
  showChartPoint(wrap, chartIndex < 0 && event.key.startsWith('Arrow') ? last : moves[event.key]);
}

function compositionDonut(result) {
  if (result.totalGrowth < 0) return '';
  const parts = [{ key: 'capital', label: t('capital'), value: result.capital, slice: 'slice-capital', swatch: 'capital' }];
  if (result.totalDeposited > 0) {
    parts.push({ key: 'deposits', label: t('totalDeposited'), value: result.totalDeposited, slice: 'slice-deposit', swatch: 'deposit' });
  }
  if (result.totalGrowth > 0) {
    parts.push({ key: 'growth', label: t('interest'), value: result.totalGrowth, slice: 'slice-growth', swatch: 'growth' });
  }
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (total <= 0) return '';
  const radius = 36;
  const circ = 2 * Math.PI * radius;
  let cursor = 0;
  const rings = parts.length === 1
    ? `<circle class="${parts[0].slice}" cx="50" cy="50" r="${radius}" fill="none" stroke="currentColor" stroke-width="14"></circle>`
    : parts.map((part) => {
      const len = (part.value / total) * circ;
      const ring = `<circle class="${part.slice}" cx="50" cy="50" r="${radius}" fill="none" stroke="currentColor" stroke-width="14" stroke-dasharray="${len.toFixed(3)} ${(circ - len).toFixed(3)}" stroke-dashoffset="${(-cursor).toFixed(3)}" transform="rotate(-90 50 50)"></circle>`;
      cursor += len;
      return ring;
    }).join('');
  return `<div class="viz-card">
    <h3>${t('donutTitle')}</h3>
    <div class="donut-row">
      <svg class="donut" viewBox="0 0 100 100" role="img" aria-label="${t('donutTitle')}">${rings}</svg>
      <ul class="legend">
        ${parts.map((part) => `<li><span class="name"><i class="swatch ${part.swatch}"></i>${part.label}</span><b class="num">${growthMoney(part.value)}</b></li>`).join('')}
      </ul>
    </div>
  </div>`;
}

function paintGrowth(answerHost, detail) {
  const result = compoundGrowth(state.growth);
  if (!result.ok) {
    answer(answerHost, { ready: false, prompt: result.reason === 'range' ? t('tooLong') : t('waiting') });
    detail.innerHTML = '';
    return;
  }
  answer(answerHost, { ready: true, kicker: t('finalBalance'), value: growthMoney(result.finalBalance) });
  const rows = scheduleRows(result.months);
  detail.innerHTML = `
    ${stats([
      { label: t('totalInvested'), value: growthMoney(result.totalInvested) },
      { label: t('interest'), value: signedGrowthMoney(result.totalGrowth), tone: result.totalGrowth >= 0 ? 'gain' : 'loss' },
      { label: t('roi'), value: pct(result.roi), tone: result.roi >= 0 ? 'gain' : 'loss' },
      ...(result.totalDeposited > 0 ? [{ label: t('totalDeposited'), value: growthMoney(result.totalDeposited) }] : []),
    ])}
    <div class="viz">
      <div class="viz-card">
        <h3>${t('chartTitle')}</h3>
        ${growthChart(result.capital, result.months)}
      </div>
      ${compositionDonut(result)}
    </div>
    <div class="schedule">
      <div class="row head"><span></span><span class="sub">${t('interest')}</span><span class="sub">${t('finalBalance')}</span></div>
      ${rows.map((row) => `
        <div class="row">
          <span>${row.label}</span>
          <span class="sub num">${signedGrowthMoney(row.interest)}</span>
          <b class="num">${growthMoney(row.balance)}</b>
        </div>`).join('')}
    </div>`;
}

function readBind(bind, value) {
  const parts = bind.split('.');
  if (parts[0] === 'avg' && parts[1] === 'row') {
    state.avg.rows[Number(parts[2])][parts[3]] = value;
    return;
  }
  state[parts[0]][parts[1]] = value;
}

// Caret mapping while a number is reformatted: only characters that survive formatting count —
// digits, the decimal mark of the current language and a minus sign. Thousands separators come and go
// (6,000 → 600), so counting them moved the caret one place off.
function keeps(ch) {
  return /[\d٠-٩۰-۹٫-]/.test(ch) || ch === separators(state.lang).decimal;
}

function significantCount(text, end) {
  let count = 0;
  for (let i = 0; i < end && i < text.length; i += 1) if (keeps(text[i])) count += 1;
  return count;
}

function caretFromCount(text, count) {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (keeps(text[i])) {
      seen += 1;
      if (seen >= count) return i + 1;
    }
  }
  return text.length;
}

function keptOnly(text) {
  return [...String(text)].filter(keeps).join('');
}

// Tapping into a number field marks the whole number as "ready to replace" (owner, 20–21 Nov 2026):
// it looks selected (.fresh), and the first digit typed replaces it, the first delete clears it.
// No real text selection, so Android never opens its Copy / Paste menu. A second tap, with the field
// already focused, drops the mark and the caret lands where the finger does, as usual.
// The highlight sits behind the digits only, sized with the field's own font (owner, 21 Nov 2026: not
// the whole field), in the colour of a normal text selection. It never takes taps (pointer-events: none).
let measureCanvas = null;
function textWidth(el) {
  measureCanvas = measureCanvas || document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');
  const cs = getComputedStyle(el);
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const spacing = parseFloat(cs.letterSpacing) || 0;
  return ctx.measureText(el.value).width + spacing * el.value.length;
}

function setFresh(el, on) {
  const host = el.parentElement;
  host?.querySelector(':scope > .fresh-mark')?.remove();
  el.classList.toggle('fresh', on);
  if (!on || !host) return;
  const cs = getComputedStyle(el);
  const width = Math.min(textWidth(el) + 4, el.clientWidth);
  const right = cs.textAlign === 'right' || cs.textAlign === 'end';
  const inner = right
    ? el.offsetLeft + el.offsetWidth - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight) - width + 2
    : el.offsetLeft + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) - 2;
  const height = parseFloat(cs.fontSize) * 1.35;
  const mark = document.createElement('span');
  mark.className = 'fresh-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.style.cssText = `left:${inner}px;top:${el.offsetTop + (el.offsetHeight - height) / 2}px;width:${width}px;height:${height}px`;
  host.appendChild(mark);
}

function onNumberFocus(event) {
  const el = event.target;
  if (!(el instanceof HTMLInputElement) || !el.dataset.numeric || !el.value) return;
  setFresh(el, true);
  requestAnimationFrame(() => caretToEnd(el));
}

// The hidden caret goes to the end, so the first delete really deletes something (and fires the input
// event that clears the field). Done again on the tap's click: the browser sets its caret on release.
function caretToEnd(el) {
  if (document.activeElement !== el || !el.classList.contains('fresh')) return;
  try { el.setSelectionRange(el.value.length, el.value.length); } catch (err) {}
}

function onNumberTap(event) {
  if (event.target instanceof HTMLInputElement) caretToEnd(event.target);
}

function onNumberPress(event) {
  const el = event.target;
  if (el instanceof HTMLInputElement && el.classList.contains('fresh') && document.activeElement === el) setFresh(el, false);
}

function onNumberBlur(event) {
  if (event.target instanceof HTMLInputElement && event.target.classList.contains('fresh')) setFresh(event.target, false);
}

function onField(event) {
  const el = event.target;
  if (!el.dataset || !el.dataset.bind) return;
  if (el.dataset.numeric && event.type === 'input') {
    let raw = el.value;
    let start = el.selectionStart ?? raw.length;
    if (el.classList.contains('fresh')) {
      setFresh(el, false);
      const type = event.inputType || '';
      // Typed or deleted on a "ready to replace" number: the new value is just the typed text.
      // A paste (no event.data) keeps the normal behaviour.
      if (type.startsWith('delete')) { raw = ''; start = 0; el.dataset.shown = ''; }
      else if (type.startsWith('insert') && event.data != null) { raw = event.data; start = raw.length; el.dataset.shown = ''; }
    }
    // Backspace/Delete that only removed a thousands separator would be undone by reformatting;
    // remove the digit next to it instead, like a normal text field.
    const prev = el.dataset.shown ?? raw;
    if (raw.length < prev.length && keptOnly(raw) === keptOnly(prev)) {
      if (event.inputType === 'deleteContentBackward') {
        let i = start - 1;
        while (i >= 0 && !keeps(raw[i])) i -= 1;
        if (i >= 0) { raw = raw.slice(0, i) + raw.slice(i + 1); start = i; }
      } else if (event.inputType === 'deleteContentForward') {
        let i = start;
        while (i < raw.length && !keeps(raw[i])) i += 1;
        if (i < raw.length) raw = raw.slice(0, i) + raw.slice(i + 1);
      }
    }
    const marked = significantCount(raw, start);
    const next = liveFormat(raw, state.lang);
    readBind(el.dataset.bind, next.canonical);
    if (el.value !== next.display) el.value = next.display;
    const pos = caretFromCount(next.display, marked);
    try { el.setSelectionRange(pos, pos); } catch (err) {}
    el.dataset.shown = next.display;
  } else if (el.dataset.numeric && event.type === 'change') {
    // Leaving the field: drop leading zeros ("00012" → "12").
    const canonical = tidyNumber(liveFormat(el.value, state.lang).canonical);
    readBind(el.dataset.bind, canonical);
    el.value = formatInputValue(canonical, state.lang);
    el.dataset.shown = el.value;
    if ((el.dataset.bind === 'pos.entry' || el.dataset.bind === 'pos.stopPrice') && bridgeTargets()) showBridgedTargets();
  } else if (!el.dataset.numeric) {
    readBind(el.dataset.bind, el.value);
  } else {
    return;
  }
  save();
  paint();
}

function onClick(event) {
  const tab = event.target.closest('[data-tab]');
  if (tab) {
    state.tab = tab.dataset.tab;
    save();
    renderNav();
    renderMain();
    if (state.tab === 'avg') paintRows();
    return;
  }
  const press = event.target.closest('[data-press]');
  if (press) {
    if (press.dataset.press === 'pos.riskMode') convertRisk(press.dataset.value);
    readBind(press.dataset.press, press.dataset.value);
    if (press.dataset.press === 'pos.mode') bridgeTargets();
    save();
    if (press.dataset.press === 'pos.mode') renderMain();
    else {
      document.querySelectorAll(`[data-press="${press.dataset.press}"]`).forEach((button) => {
        button.setAttribute('aria-pressed', String(button === press));
      });
      if (press.dataset.press === 'avg.whatIf') {
        const lower = $('#lower-tool');
        const sell = $('#sell-tool');
        if (lower) lower.hidden = state.avg.whatIf !== 'lower';
        if (sell) sell.hidden = state.avg.whatIf !== 'sell';
      }
      if (press.dataset.press === 'avg.sellMode') {
        const pctWrap = $('#sell-pct-wrap');
        const qtyWrap = $('#sell-qty-wrap');
        if (pctWrap) pctWrap.hidden = state.avg.sellMode === 'qty';
        if (qtyWrap) qtyWrap.hidden = state.avg.sellMode !== 'qty';
      }
      if (press.dataset.press === 'pos.maxLev') {
        const wrap = $('#custom-lev-wrap');
        if (wrap) wrap.hidden = state.pos.maxLev !== 'custom';
        if (state.pos.maxLev === 'custom') $('#custom-lev')?.focus();
      }
      syncUnits();
      paint();
    }
    return;
  }
  const act = event.target.closest('[data-act]');
  if (!act) return;
  if (act.dataset.act === 'add-row') {
    if (state.avg.rows.length >= 30) return;
    state.avg.rows.push({ price: '', qty: '' });
    save();
    appendBuyRow();
    const input = document.getElementById(`price-${state.avg.rows.length - 1}`);
    input?.focus({ preventScroll: true });
    input?.closest('.buy')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    paint();
  }
  if (act.dataset.act === 'remove-row') {
    const index = Number(act.dataset.index);
    const [row] = state.avg.rows.splice(index, 1);
    const padded = state.avg.rows.length < MIN_ROWS;
    removedBuy = { row: { ...row }, index, padded };
    toast(fill('buyRemoved', { n: index + 1 }), 3000, { act: 'undo-remove', label: t('undo') });
    state.avg.rows = padRows(state.avg.rows);
    save();
    const host = $('#rows');
    host?.children[index]?.remove();
    if (padded || !host?.children.length) paintRows();
    else reindexBuyRows();
    paint();
  }
  if (act.dataset.act === 'undo-remove' && removedBuy) {
    // Back at the same place with its values; drop the empty line a "two buys minimum" refill added.
    const { row, index, padded } = removedBuy;
    removedBuy = null;
    const rows = state.avg.rows;
    const last = rows[rows.length - 1];
    if (padded && last && !String(last.price || '').trim() && !String(last.qty || '').trim()) rows.pop();
    rows.splice(Math.min(index, rows.length), 0, row);
    state.avg.rows = rows.slice(0, 30);
    save();
    hideToast();
    paintRows();
    paint();
  }
  if (act.dataset.act === 'add-tp' && isPro()) {
    const n = tpCount();
    if (n >= 3) return;
    state.pos.tpCount = String(n + 1);
    // A new target starts empty; the split of the earlier ones goes back to the default for the new count.
    state.pos.tp2Share = '';
    if (n === 1) state.pos.tp1Share = '';
    save();
    rerenderKeepingScroll();
    const input = document.getElementById(`tp-${n}`);
    input?.focus({ preventScroll: true });
    input?.closest('.buy')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  if (act.dataset.act === 'remove-tp') {
    const index = Number(act.dataset.index);
    const n = tpCount();
    // Both modes keep their own targets; remove the same place in each and move the next ones up.
    Object.values(TP_KEYS).forEach((keys) => {
      const values = keys.map((key) => state.pos[key]);
      values.splice(index, 1);
      values.push('');
      keys.forEach((key, i) => { state.pos[key] = values[i]; });
    });
    state.pos.tpCount = String(Math.max(1, n - 1));
    state.pos.tp1Share = '';
    state.pos.tp2Share = '';
    save();
    rerenderKeepingScroll();
  }
  if (act.dataset.act === 'toggle-fractional') {
    state.pos.fractional = !state.pos.fractional;
    save();
    act.setAttribute('aria-pressed', String(state.pos.fractional));
    paint();
  }
  if (act.dataset.act === 'share-save') shareSaved(act.dataset.id);
  if (act.dataset.act === 'open-save') openSaveSheet();
  if (act.dataset.act === 'open-library') openLibrarySheet();
  if (act.dataset.act === 'load-save') loadNamed(act.dataset.id);
  if (act.dataset.act === 'pending-delete') {
    pendingDeleteId = act.dataset.id;
    pendingDeleteAt = performance.now();
    paintLibrary();
    requestAnimationFrame(() => document.querySelector('.keep-card.pending .no')?.focus());
  }
  if (act.dataset.act === 'cancel-delete') {
    pendingDeleteId = null;
    paintLibrary();
  }
  // Ignore a Delete tap in the first 400 ms: it is the second half of a double tap on the trash icon.
  if (act.dataset.act === 'confirm-delete' && performance.now() - pendingDeleteAt >= 400) deleteNamed(act.dataset.id);
  if (act.dataset.act === 'lib-tab') {
    state.saveTab = act.dataset.lib === 'growth' ? 'growth' : 'avg';
    pendingDeleteId = null;
    paintLibrary();
  }
  if (act.dataset.act === 'toggle-plan') {
    state.avg.planOpen = state.avg.planOpen === false;
    save();
    const plan = $('#plan');
    const open = state.avg.planOpen !== false;
    plan?.classList.toggle('open', open);
    const body = $('#plan-body');
    if (body) body.hidden = !open;
    act.setAttribute('aria-expanded', String(open));
  }
  if (act.dataset.act === 'toggle-compare') {
    state.avg.compareOpen = !state.avg.compareOpen;
    save();
    const box = $('#compare-out');
    if (box) box.hidden = !state.avg.compareOpen;
    act.setAttribute('aria-expanded', String(state.avg.compareOpen));
    act.textContent = state.avg.compareOpen ? t('hideCompare') : t('compareAmounts');
  }
  if (act.dataset.act === 'pick-compare') {
    state.avg.sellPct = String(act.dataset.pct);
    state.avg.sellMode = 'pct';
    save();
    const pctWrap = $('#sell-pct-wrap');
    const qtyWrap = $('#sell-qty-wrap');
    if (pctWrap) pctWrap.hidden = false;
    if (qtyWrap) qtyWrap.hidden = true;
    document.querySelectorAll('[data-press="avg.sellMode"]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.value === 'pct'));
    });
    const input = $('#sell-pct');
    if (input) { input.value = shown(state.avg.sellPct); input.dataset.shown = input.value; }
    paint();
  }
  if (act.dataset.act === 'add-as-buy') {
    if (state.avg.rows.length >= 30) return;
    state.avg.rows.push({ price: act.dataset.price || '', qty: act.dataset.qty || '' });
    save();
    appendBuyRow();
    // The row is already filled, so no focus (no keyboard) and no toast that would cover it:
    // scroll to the new row and mark it briefly instead.
    const row = document.getElementById(`price-${state.avg.rows.length - 1}`)?.closest('.buy');
    paint();
    if (row) {
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.classList.add('just-added');
      setTimeout(() => row.classList.remove('just-added'), 1800);
    }
  }
  if (act.dataset.act === 'apply-update') applyPendingUpdate();
  if (act.dataset.act === 'open-pro') openPro();
  if (act.dataset.act === 'close-pro') closePro();
  if (act.dataset.act === 'pro-buy') buyPro();
  if (act.dataset.act === 'pro-restore') restorePro();
  if (act.dataset.act === 'pro-play') window.open(PLAY_URL, '_blank', 'noopener');
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function libraryFor(tab = state.tab) {
  if (!state.library) state.library = { avg: [], growth: [] };
  if (!Array.isArray(state.library[tab])) state.library[tab] = [];
  return state.library[tab];
}

function snapshotOf(tab) {
  if (tab === 'avg') return clone(state.avg);
  if (tab === 'growth') return clone(state.growth);
  return null;
}

function applySnapshot(tab, data) {
  if (tab === 'avg') {
    const base = defaults().avg;
    state.avg = {
      ...base,
      ...data,
      rows: padRows(data?.rows),
    };
  } else if (tab === 'growth') {
    state.growth = { ...defaults().growth, ...data };
  }
}

// Default names: compound → its duration ("5 سنوات"); avg cost → "{tool} · {short date}", never "Buy 2".
function suggestedSaveName() {
  const duration = String(state.growth.duration || '').trim();
  if (state.tab === 'growth' && duration) return countUnit(duration, state.growth.durationUnit);
  const tool = state.tab === 'growth' ? t('growthTitle') : t('avgTitle');
  return `${tool} · ${shortDate(Date.now())}`;
}

function dateLocale() {
  return state.lang === 'ar' ? 'ar-u-nu-latn' : localeTag();
}

function shortDate(ts) {
  try {
    return new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short' }).format(new Date(ts));
  } catch {
    return '';
  }
}

function openSheet(id, open) {
  const sheet = $(id);
  if (sheet) sheet.hidden = !open;
}

function closeSheets() {
  openSheet('#sheet', false);
  openSheet('#save-sheet', false);
  openSheet('#library-sheet', false);
  openSheet('#pro-sheet', false);
}

function openSaveSheet() {
  if (state.tab !== 'avg' && state.tab !== 'growth') return;
  state.saveTab = state.tab;
  saveSuggestion = suggestedSaveName();
  $('#save-name').value = saveSuggestion;
  $('#save-name').placeholder = t(state.tab === 'growth' ? 'saveNamePhGrowth' : 'saveNamePhAvg');
  $('#save-preview').textContent = keepPreview(state.tab);
  closeSheets();
  openSheet('#save-sheet', true);
  requestAnimationFrame(() => $('#save-name').focus());
}

function saveNamed() {
  const tab = state.saveTab === 'growth' ? 'growth' : 'avg';
  const name = ($('#save-name').value || '').trim();
  if (!name) {
    $('#save-name').focus();
    return;
  }
  const list = libraryFor(tab);
  const key = name.toLowerCase();
  const existing = list.find((item) => String(item.name || '').toLowerCase() === key);
  const entry = {
    id: existing?.id || String(Date.now()),
    name,
    // An untouched suggested name is generic: the share title then shows only the tool name.
    auto: name === saveSuggestion,
    savedAt: Date.now(),
    data: snapshotOf(tab),
  };
  if (existing) Object.assign(existing, entry);
  else {
    list.unshift(entry);
    if (list.length > LIBRARY_CAP) list.length = LIBRARY_CAP;
  }
  save();
  closeSheets();
  paintKeep();
  toast(t('toastSaved'));
}

function openLibrarySheet() {
  if (state.tab !== 'avg' && state.tab !== 'growth') return;
  state.saveTab = state.tab;
  pendingDeleteId = null;
  paintLibrary();
  closeSheets();
  openSheet('#library-sheet', true);
}

// One date format for every saved card: "Today, 12:44 AM" when saved today, otherwise the date only.
function savedWhen(ts) {
  try {
    const when = new Date(ts);
    if (when.toDateString() === new Date().toDateString()) {
      const time = new Intl.DateTimeFormat(dateLocale(), { hour: 'numeric', minute: '2-digit' }).format(when);
      return fill('savedToday', { time });
    }
    return new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(when);
  } catch {
    return '';
  }
}

// Isolate one number inside running text so RTL lines keep it intact.
function numSpan(value) {
  return `<span class="num">${esc(value)}</span>`;
}

function libraryBits(tab, item) {
  if (tab === 'avg') {
    const summary = stockAverage(item.data?.rows || []);
    if (!summary.ok) return { value: '—', sum: '' };
    return {
      value: moneyPrice(summary.average),
      sum: fill('libAvgSum', {
        buys: numSpan(String(summary.buys)),
        shares: numSpan(qty(summary.totalShares)),
        cost: numSpan(money(summary.totalCost)),
      }),
    };
  }
  const result = compoundGrowth(item.data || {});
  if (!result.ok) return { value: '—', sum: '' };
  const data = item.data || {};
  const deposit = Number(data.deposit) > 0
    ? ` · ${fill('libDepositSum', { amount: numSpan(growthMoney(Number(data.deposit))) })}`
    : '';
  return {
    value: growthMoney(result.finalBalance),
    sum: fill('libGrowthSum', { duration: countUnit(data.duration, data.durationUnit, numSpan), rate: numSpan(annualRateOf(data)) }) + deposit,
  };
}

function paintLibrary() {
  const tab = state.saveTab === 'growth' ? 'growth' : 'avg';
  const list = libraryFor(tab);
  const host = $('#library-list');
  const tabs = `<div class="lib-tabs" role="group">
    <button type="button" class="chip" data-act="lib-tab" data-lib="avg" aria-pressed="${tab === 'avg' ? 'true' : 'false'}">${t('libAvg')}</button>
    <button type="button" class="chip" data-act="lib-tab" data-lib="growth" aria-pressed="${tab === 'growth' ? 'true' : 'false'}">${t('libGrowth')}</button>
  </div>`;
  if (!list.length) {
    host.innerHTML = `${tabs}<p class="empty">${t('savedEmpty')}</p>`;
    return;
  }
  host.innerHTML = tabs + list.map((item) => {
    const pending = pendingDeleteId === item.id;
    const bits = libraryBits(tab, item);
    return `<article class="keep-card${pending ? ' pending' : ''}">
      <div class="r1"><span class="name">${esc(item.name)}</span><span class="date">${esc(savedWhen(item.savedAt))}</span></div>
      <div class="figure num">${esc(bits.value)}</div>
      <div class="sum">${bits.sum}</div>
      ${pending
        ? `<div class="confirm" role="alertdialog" aria-label="${esc(t('deleteSave'))}">
            <button type="button" class="yes" data-act="confirm-delete" data-id="${esc(item.id)}">${t('deleteSave')}</button>
            <span>${esc(fill('deleteNamed', { name: item.name }))}</span>
            <button type="button" class="no" data-act="cancel-delete">${t('cancel')}</button>
          </div>`
        : `<div class="acts">
            <button type="button" class="load" data-act="load-save" data-id="${esc(item.id)}">${t('loadSave')}</button>
            <button type="button" class="act" data-act="share-save" data-id="${esc(item.id)}" aria-label="${esc(t('shareThis'))}">${iconShareSmall()}</button>
            <button type="button" class="act del" data-act="pending-delete" data-id="${esc(item.id)}" aria-label="${esc(t('deleteSave'))}">${iconTrash()}</button>
          </div>`}
    </article>`;
  }).join('');
}

function loadNamed(id) {
  const tab = state.saveTab === 'growth' ? 'growth' : 'avg';
  const item = libraryFor(tab).find((entry) => entry.id === id);
  if (!item) return;
  applySnapshot(tab, item.data);
  state.tab = tab;
  save();
  closeSheets();
  applyChrome();
  renderMain();
  if (tab === 'avg') paintRows();
}

function deleteNamed(id) {
  const tab = state.saveTab === 'growth' ? 'growth' : 'avg';
  state.library[tab] = libraryFor(tab).filter((item) => item.id !== id);
  pendingDeleteId = null;
  save();
  paintLibrary();
  paintKeep();
  toast(t('toastDeleted'), 2500);
}

// A toast can carry one action button (e.g. Undo); taps on it reach onClick through [data-act].
function toast(message, ms = 2200, action = null) {
  const el = $('#toast');
  el.classList.toggle('has-action', Boolean(action));
  el.innerHTML = action
    ? `<span>${esc(message)}</span><button type="button" class="toast-action" data-act="${esc(action.act)}">${esc(action.label)}</button>`
    : esc(message);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}

function hideToast() {
  clearTimeout(toastTimer);
  const el = $('#toast');
  if (el) el.hidden = true;
  removedBuy = null;
}

function platformLabel() {
  try {
    return window.Capacitor?.isNativePlatform?.() ? 'Android app' : 'Web';
  } catch {
    return 'Web';
  }
}

function systemShowsCopied() {
  const match = /Android (\d+)/.exec(navigator.userAgent || '');
  return Boolean(match && Number(match[1]) >= 13);
}

async function sharePlain(text, copiedKey = 'shareCopied') {
  const title = t('appName');
  try {
    const cap = window.Capacitor;
    if (cap?.isNativePlatform?.() && cap.Plugins?.Share?.share) {
      await cap.Plugins.Share.share({ title, text, dialogTitle: t('shareApp') });
      return;
    }
    if (navigator.share) {
      await navigator.share({ title, text });
      return;
    }
  } catch (err) {
    if (err?.name === 'AbortError' || err?.message === 'Share canceled') return;
  }
  try {
    await navigator.clipboard.writeText(text);
    // Android 13+ shows its own "Copied" bubble; a second toast would sit under it.
    if (!systemShowsCopied()) toast(t(copiedKey));
  } catch {
    toast(text);
  }
}

function shareApp() {
  return sharePlain(`${t('shareText')}\n\n${SHARE_URL}`);
}

function wrapVal(value) {
  return `${LTR}${value}${PDF}`;
}

function factLine(label, value) {
  return `${label}: ${wrapVal(value)}`;
}

// Title is "{name} · {tool}", or just the tool when the name is a default (untouched suggestion,
// a tool name, or an old "Buy 2" style name) so the title never repeats the duration or a row count.
function shareHeading(item, toolKey) {
  const tool = t(toolKey);
  const trimmed = String(item?.name || '').trim();
  const oldBuyName = new RegExp(`^${t('buyN').replace('{n}', '\\d+')}$`);
  const generic = !trimmed || item?.auto || trimmed.startsWith(`${tool} · `)
    || trimmed === tool || trimmed === t('avgTitle') || trimmed === t('growthTitle') || oldBuyName.test(trimmed);
  if (generic) return `*${tool}*`;
  // Average cost names are tickers, so the title reads as a sentence: "Average cost for AAPL".
  return toolKey === 'avgTitle' ? `*${fill('avgShareTitle', { name: trimmed })}*` : `*${trimmed} · ${tool}*`;
}

function shareAvgText(item) {
  const summary = stockAverage(item.data?.rows || []);
  if (!summary.ok) return '';
  const lines = [
    shareHeading(item, 'avgTitle'),
    factLine(t('avgPrice'), moneyPrice(summary.average)),
    factLine(t('shares'), qty(summary.totalShares)),
    factLine(t('shareCostLabel'), money(summary.totalCost)),
  ];
  const mark = positionMark({ qty: summary.totalShares, avg: summary.average, price: item.data?.current });
  if (mark.ok) {
    lines.push(factLine(t('currentPrice'), moneyPrice(item.data.current)));
    lines.push(factLine(mark.unrealized < 0 ? t('shareLoss') : t('shareProfit'), signedMoney(mark.unrealized)));
    lines.push(factLine(t('returnPct'), pct(mark.unrealizedPct)));
  }
  lines.push('', SHARE_URL);
  return lines.join('\n');
}

function annualRateOf(growth) {
  const rate = Number(growth?.rate);
  if (!Number.isFinite(rate)) return '';
  const annual = growth.ratePeriod === 'monthly' ? rate * 12 : growth.ratePeriod === 'weekly' ? rate * 52 : rate;
  return `${formatNumber(annual, { min: 0, max: 2 })}%`;
}

function shareGrowthText(item) {
  const data = item.data || {};
  const result = compoundGrowth(data);
  if (!result.ok) return '';
  const lines = [
    shareHeading(item, 'growthTitle'),
    factLine(t('finalBalance'), growthMoney(result.finalBalance)),
    factLine(t('capital'), growthMoney(result.capital)),
  ];
  if (result.totalDeposited > 0 && Number(data.deposit) > 0) {
    lines.push(factLine(t('deposit'), growthMoney(Number(data.deposit))));
  }
  lines.push(factLine(t('shareAnnual'), annualRateOf(data)));
  lines.push(`${t('duration')}: ${countUnit(data.duration, data.durationUnit, wrapVal)}`);
  lines.push('', SHARE_URL);
  return lines.join('\n');
}

function shareSaved(id) {
  const tab = state.saveTab === 'growth' ? 'growth' : 'avg';
  const item = libraryFor(tab).find((entry) => entry.id === id);
  if (!item) return;
  const text = tab === 'avg' ? shareAvgText(item) : shareGrowthText(item);
  if (text) return sharePlain(text, 'shareSaveCopied');
}

// ── Basis Pro paywall (reviewer's design, one feature: "Plan your next move") ─────────────────────────
// Bottom sheet: mark with a PRO badge, title, the three parts of the feature, the free line, then the
// price, the buy button and Restore. On the web there is no purchase: the button opens Google Play.
let proPhase = 'idle'; // idle | buying | restoring | done | restored
let proNote = ''; // '' | 'notFound' | 'error'
const PRO_ICONS = {
  lower: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l6 6 4-4 6 6"/><path d="M20 10v4h-4"/></svg>',
  sell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V6"/><path d="M7 11l5-5 5 5"/><path d="M5 20h14"/></svg>',
  compare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/><path d="M10 4v16"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

// ── Billing through Google Play directly (Android only; the web never calls it) ────────────────────
// The purchase belongs to the buyer's Google account, so a new phone or a reinstall finds it again:
// every launch asks Google Play for this account's purchases (getPurchases) and turns Pro on or off.
// A refunded purchase disappears from that list, so Pro turns off on the next online launch.
let storeProduct = null;
let storePrice = ''; // the store's localized price string, e.g. "$2.99" or "1.15 OMR"

function storeApi() {
  return isNativeApp() ? window.Capacitor?.Plugins?.NativePurchases : null;
}

function applyOwned(on) {
  if (on !== isPro()) {
    setPro(on);
    refreshPro();
  }
}

const completed = (p) => String(p?.purchaseState ?? '1') === '1'; // "0" = payment still pending

async function syncPurchases() {
  const api = storeApi();
  if (!api) return;
  const { purchases = [] } = await api.getPurchases({ productType: 'inapp' });
  const pro = purchases.filter((p) => p.productIdentifier === PRO_PRODUCT_ID && completed(p));
  // Google refunds a purchase that is not acknowledged within 3 days. The plugin acknowledges right after
  // buying; this catches one left over (app closed at the wrong moment, a pending payment that cleared).
  for (const p of pro) {
    if (p.isAcknowledged === false && p.purchaseToken) {
      try { await api.acknowledgePurchase({ purchaseToken: p.purchaseToken }); } catch (err) {}
    }
  }
  applyOwned(pro.length > 0);
}

async function loadStoreProduct() {
  const api = storeApi();
  if (!api) return;
  const { product } = await api.getProduct({ productIdentifier: PRO_PRODUCT_ID, productType: 'inapp' });
  storeProduct = product || null;
  storePrice = product?.priceString || '';
}

let billingReady = null;
function initBilling() {
  if (BILLING !== 'play' || !storeApi()) return Promise.resolve();
  if (!billingReady) {
    billingReady = (async () => {
      // Offline or Play not reachable: keep the cached purchase, ask again next time.
      try { await syncPurchases(); } catch (err) { billingReady = null; }
      try { await loadStoreProduct(); } catch (err) {}
    })();
  }
  return billingReady;
}

// Back in the app (a pending payment that cleared, a refund): ask Google Play again, at most every 30 s.
let lastSync = 0;
function onAppVisible() {
  if (BILLING !== 'play' || document.visibilityState !== 'visible' || Date.now() - lastSync < 30000) return;
  lastSync = Date.now();
  syncPurchases().catch(() => {});
}

async function buyProFromStore() {
  const api = storeApi();
  proPhase = 'buying';
  proNote = '';
  paintPaywall();
  try {
    await initBilling();
    const tx = await api.purchaseProduct({ productIdentifier: PRO_PRODUCT_ID, productType: 'inapp' });
    if (completed(tx)) {
      applyOwned(true);
      proPhase = 'done';
    } else {
      proPhase = 'idle';
      proNote = 'pending';
    }
  } catch (err) {
    const code = String(err?.code || '');
    proPhase = 'idle';
    if (code === 'USER_CANCELED') proNote = ''; // closing the Google Play sheet is not an error
    else if (code === 'ITEM_ALREADY_OWNED') {
      try { await syncPurchases(); } catch (e) {}
      proPhase = isPro() ? 'restored' : 'idle';
      proNote = isPro() ? '' : 'error';
    } else proNote = 'error';
  }
  paintPaywall();
}

async function restoreProFromStore() {
  const api = storeApi();
  proPhase = 'restoring';
  proNote = '';
  paintPaywall();
  try {
    try { await api.restorePurchases(); } catch (err) {}
    await syncPurchases();
    proPhase = isPro() ? 'restored' : 'idle';
    proNote = isPro() ? '' : 'notFound';
  } catch (err) {
    proPhase = 'idle';
    proNote = 'error';
  }
  paintPaywall();
}

function proPrice() {
  if (BILLING === 'test') return PRO_PRICE_FALLBACK;
  return storePrice; // empty until the store answers; the price line is left out then
}

function openPro() {
  proPhase = 'idle';
  proNote = '';
  openSheet('#sheet', false);
  paintPaywall();
  openSheet('#pro-sheet', true);
  // The store price may arrive after the sheet opens (first launch, slow network).
  if (BILLING === 'play' && !storePrice) initBilling().then(() => { if (!$('#pro-sheet').hidden) paintPaywall(); });
}

function closePro() {
  openSheet('#pro-sheet', false);
}

function paintPaywall() {
  const card = $('#pro-card');
  if (!card) return;
  const web = !isNativeApp();
  const close = `<button type="button" class="icon-btn pro-close" data-act="close-pro" aria-label="${esc(t('close'))}">${X_ICON}</button>`;
  if (proPhase === 'done' || proPhase === 'restored') {
    const done = proPhase === 'done';
    card.innerHTML = `${close}<div class="pro-done">
      <span class="pro-check">${PRO_ICONS.ok}</span>
      <h2>${t(done ? 'proDoneTitle' : 'proRestoredTitle')}</h2>
      <p>${t(done ? 'proDoneText' : 'proRestoredText')}</p>
      <button type="button" class="pro-buy" data-act="close-pro">${t('proDoneBtn')}</button>
    </div>`;
    return;
  }
  const feats = [['lowerAvg', 'proLowerText', PRO_ICONS.lower], ['sellPart', 'proSellText', PRO_ICONS.sell], ['compareAmounts', 'proCompareText', PRO_ICONS.compare]];
  const foot = web
    ? `<button type="button" class="pro-buy" data-act="pro-play">${t('proWebBtn')}</button>`
    : `<div class="pro-price">${proPrice() ? `<b class="num">${esc(proPrice())}</b>` : '<b></b>'}<span><b>${t('proOnce')}</b>${t('proForever')}</span></div>
      <button type="button" class="pro-buy" data-act="pro-buy" ${proPhase === 'buying' ? 'disabled' : ''}>${proPhase === 'buying' ? `<span class="spin" aria-hidden="true"></span>${t('proBuying')}` : t('proBuy')}</button>
      ${proNote ? `<p class="pro-msg" role="status">${t({ error: 'proError', pending: 'proPending' }[proNote] || 'proNotFound')}</p>` : ''}
      <div class="pro-row2"><button type="button" class="pro-link" data-act="pro-restore" ${proPhase === 'restoring' ? 'disabled' : ''}>${t(proPhase === 'restoring' ? 'proRestoring' : 'proRestore')}</button><span class="pro-fine">${t('proFine')}</span></div>
      ${BILLING === 'test' ? `<p class="pro-test">${t('proTestNote')}</p>` : ''}`;
  card.innerHTML = `${close}
    <div class="pro-scroll">
      <div class="pro-hero"><span class="pro-badge">${iconBars()}<i>PRO</i></span><h2>${web ? t('proWebTitle') : 'Basis Pro'}</h2><p>${web ? t('proWebText') : t('proSub')}</p></div>
      <ul class="pro-feats">${feats.map(([title, text, icon]) => `<li><span class="pro-fi">${icon}</span><span><b>${t(title)}</b><span>${t(text)}</span></span></li>`).join('')}</ul>
      <p class="pro-free">${PRO_ICONS.ok}<span>${t('proFree')}</span></p>
    </div>
    <div class="pro-foot">${foot}</div>`;
}

// Everything that changes when Pro turns on or off: the Settings row, the version line, the plan card.
function refreshPro() {
  paintProRow();
  paintVersion();
  if (state.tab === 'avg') rerenderKeepingScroll();
}

function paintProRow() {
  const hint = $('#pro-row-hint');
  const chip = $('#pro-row-chip');
  if (!hint || !chip) return;
  const on = isPro();
  hint.textContent = on ? t('proActiveSub') : t('planNext');
  chip.textContent = on ? t('proActive') : t('proBuy');
  chip.classList.toggle('on', on);
}

// Test billing: a pretend Google Play sheet that always approves, and a restore that finds the test
// purchase once it was made on this device. Google Play replaces both (purchaseProduct / getPurchases).
function buyPro() {
  if (proPhase === 'buying') return;
  if (BILLING === 'play') { buyProFromStore(); return; }
  if (BILLING !== 'test') return;
  proPhase = 'buying';
  proNote = '';
  paintPaywall();
  setTimeout(() => {
    try { localStorage.setItem(PRO_TEST_BOUGHT_KEY, '1'); } catch {}
    setPro(true);
    proPhase = 'done';
    paintPaywall();
    refreshPro();
  }, 1500);
}

function restorePro() {
  if (proPhase === 'restoring') return;
  if (BILLING === 'play') { restoreProFromStore(); return; }
  if (BILLING !== 'test') return;
  proPhase = 'restoring';
  proNote = '';
  paintPaywall();
  setTimeout(() => {
    let bought = false;
    try { bought = localStorage.getItem(PRO_TEST_BOUGHT_KEY) === '1'; } catch {}
    if (bought) {
      setPro(true);
      proPhase = 'restored';
      refreshPro();
    } else {
      proPhase = 'idle';
      proNote = 'notFound';
    }
    paintPaywall();
  }, 1000);
}

function rateApp() {
  try {
    const cap = window.Capacitor;
    if (cap?.isNativePlatform?.() && cap.Plugins?.InAppReview?.requestReview) {
      cap.Plugins.InAppReview.requestReview();
      return;
    }
  } catch (err) {}
  window.open(PLAY_URL, '_blank', 'noopener');
}

function sendFeedback() {
  const body = `${t('feedbackBody')}\n\n\n\n----------\n${t('appName')}\nLanguage: ${state.lang} | Theme: ${state.theme} | Platform: ${platformLabel()}`;
  const href = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(t('feedbackSubject'))}&body=${encodeURIComponent(body)}`;
  const link = document.createElement('a');
  link.href = href;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function bindSheet(id) {
  const sheet = $(id);
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet) openSheet(id, false);
  });
}

function boot() {
  applyChrome();
  renderMain();
  if (state.tab === 'avg') paintRows();
  $('#app').addEventListener('input', onField);
  $('#app').addEventListener('pointerdown', onChartPointer);
  $('#app').addEventListener('pointermove', onChartPointer, { passive: true });
  $('#app').addEventListener('pointerup', onChartPointer);
  $('#app').addEventListener('pointercancel', onChartPointer);
  $('#app').addEventListener('keydown', onChartKey);
  $('#app').addEventListener('change', onField);
  $('#app').addEventListener('click', onClick);
  $('#app').addEventListener('pointerdown', onNumberPress);
  $('#app').addEventListener('focusin', onNumberFocus);
  $('#app').addEventListener('click', onNumberTap);
  $('#app').addEventListener('focusout', onNumberBlur);
  $('#settings-open').addEventListener('click', () => {
    closeSheets();
    openSheet('#sheet', true);
  });
  $('#sheet-close').addEventListener('click', () => openSheet('#sheet', false));
  $('#save-close').addEventListener('click', () => openSheet('#save-sheet', false));
  $('#library-close').addEventListener('click', () => openSheet('#library-sheet', false));
  $('#save-confirm').addEventListener('click', saveNamed);
  $('#save-name').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      saveNamed();
    }
  });
  $('#share-open').addEventListener('click', shareApp);
  $('#rate-app').addEventListener('click', rateApp);
  $('#version-label')?.addEventListener('click', onVersionTap);
  $('#send-feedback').addEventListener('click', sendFeedback);
  bindSheet('#sheet');
  bindSheet('#save-sheet');
  bindSheet('#library-sheet');
  bindSheet('#pro-sheet');
  initBilling();
  document.addEventListener('visibilitychange', onAppVisible);
  $('#pro-row')?.addEventListener('click', () => { if (!isPro()) openPro(); });
  $('#lang').addEventListener('change', () => {
    state.lang = $('#lang').value;
    save();
    applyChrome();
    renderMain();
    if (state.tab === 'avg') paintRows();
  });
  $('#currency').addEventListener('change', () => {
    state.currency = $('#currency').value;
    save();
    renderMain();
    if (state.tab === 'avg') paintRows();
  });
  $('#theme-light').addEventListener('click', () => setTheme('light'));
  $('#theme-dark').addEventListener('click', () => setTheme('dark'));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeSheets();
  });
  watchUpdates();
}

function setTheme(theme) {
  state.theme = theme;
  save();
  applyChrome();
}

function changelogText(cl) {
  if (!cl) return t('updateGeneric');
  return cl[state.lang] || cl.en || cl.ar || t('updateGeneric');
}

// Full version everywhere (settings + update banner), so a user report names the exact build.
function versionLabel(version) {
  if (!version) return '';
  if (state.lang === 'ar') return ` · الإصدار ${version}`;
  if (state.lang === 'es') return ` · versión ${version}`;
  if (state.lang === 'pt') return ` · versão ${version}`;
  return ` · version ${version}`;
}

function applyPendingUpdate() {
  if (pendingWorker) pendingWorker.postMessage('SKIP_WAITING');
  else window.location.reload();
}

function paintUpdateUI() {
  const box = $('#settings-update');
  if (box) {
    if (!pendingWorker) {
      box.hidden = true;
      box.innerHTML = '';
    } else {
      box.hidden = false;
      box.className = 'settings-update';
      box.innerHTML = `
        <div class="settings-update-head">${t('updateReady')}${versionLabel(pendingInfo?.version)}</div>
        <p>${changelogText(pendingInfo?.changelog)}</p>
        <button type="button" class="update-now" data-act="apply-update">${t('updateNow')}</button>`;
    }
  }

  const oldBanner = $('#updateBanner');
  const oldChip = $('#updateChip');
  if (!pendingWorker) {
    oldBanner?.remove();
    oldChip?.remove();
    return;
  }
  if (bannerDismissed) {
    oldBanner?.remove();
    if (!oldChip) {
      const chip = document.createElement('button');
      chip.id = 'updateChip';
      chip.type = 'button';
      chip.className = 'update-chip';
      chip.textContent = t('updateReady');
      chip.addEventListener('click', applyPendingUpdate);
      $('#app').appendChild(chip);
    } else {
      oldChip.textContent = t('updateReady');
    }
    return;
  }
  oldChip?.remove();
  if (oldBanner) {
    oldBanner.querySelector('.update-banner-head').textContent = t('updateAvail') + versionLabel(pendingInfo?.version);
    oldBanner.querySelector('.update-banner-desc').textContent = changelogText(pendingInfo?.changelog);
    oldBanner.querySelector('.update-later').textContent = t('updateLater');
    oldBanner.querySelector('.update-now').textContent = t('updateNow');
    return;
  }
  const bar = document.createElement('div');
  bar.id = 'updateBanner';
  bar.className = 'update-banner';
  bar.innerHTML = `
    <div class="update-banner-head">${t('updateAvail')}${versionLabel(pendingInfo?.version)}</div>
    <div class="update-banner-desc"></div>
    <div class="update-banner-row">
      <button type="button" class="update-later">${t('updateLater')}</button>
      <button type="button" class="update-now">${t('updateNow')}</button>
    </div>`;
  bar.querySelector('.update-banner-desc').textContent = changelogText(pendingInfo?.changelog);
  bar.querySelector('.update-later').addEventListener('click', () => {
    bannerDismissed = true;
    paintUpdateUI();
  });
  bar.querySelector('.update-now').addEventListener('click', (event) => {
    event.currentTarget.disabled = true;
    event.currentTarget.textContent = '…';
    applyPendingUpdate();
  });
  $('#app').appendChild(bar);
}

function offerUpdate(worker) {
  pendingWorker = worker || null;
  if (worker) {
    const onMsg = (event) => {
      if (event.data && event.data.type === 'VERSION_INFO') {
        pendingInfo = { version: event.data.version, changelog: event.data.changelog };
        paintUpdateUI();
        navigator.serviceWorker.removeEventListener('message', onMsg);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    try { worker.postMessage('GET_VERSION_INFO'); } catch (err) {}
  }
  paintUpdateUI();
}

function watchUpdates() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  try {
    if (window.Capacitor && typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() !== 'web') return;
  } catch (err) {}

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    const checkWaiting = () => {
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    };
    checkWaiting();
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(installing);
      });
    });
    reg.update().then(checkWaiting).catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().then(checkWaiting).catch(() => {});
    });
    setInterval(() => { reg.update().then(checkWaiting).catch(() => {}); }, 60000);
  }).catch(() => {});

  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}

function iconBars() {
  return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="13" width="3.2" height="7" rx="1"/><rect x="8" y="9" width="3.2" height="11" rx="1"/><rect x="13" y="4" width="3.2" height="16" rx="1"/><rect x="18" y="11" width="3.2" height="9" rx="1"/></svg>';
}
function iconPnl() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 16l5-5 3 3 6-7"/><path d="M14 7h5v5"/></svg>';
}
function iconSize() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 15V9M12 15v-3M16 15V8"/></svg>';
}
function iconGrowth() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 16c2-1 3-5 5-5s3 3 5 3 3-6 6-7"/><path d="M4 19h16"/></svg>';
}
function iconShareSmall() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
}
function iconTrash() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
}

boot();
