// Builds the M3 component sheet (HANDOFF phase 1) from the CSS that really ships in index.html.
// Usage: node design-m3/build-components.mjs <out.html>
// The page shows every shared component on Indigo and Light, side by side, at 390px each.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'index.html'), 'utf8');
const a = html.indexOf('/* ═══ M3:BEGIN');
const b = html.indexOf('/* ═══ M3:END ═══ */');
if (a < 0 || b < a) throw new Error('M3 block not found in index.html');
const css = html.slice(a, b);

const I = {
  back: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  del: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  demo: '<path d="M3 11h18"/><path d="M5 11V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4"/><circle cx="7" cy="16" r="3"/><circle cx="17" cy="16" r="3"/><path d="M10 16.5h4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  bank: '<path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M12 3l9 5H3z"/>',
  car: '<path d="M3 13l2-5.5A2 2 0 0 1 7 6h10a2 2 0 0 1 2 1.5l2 5.5v4H3zM3 13h18M7 15.5h.01M17 15.5h.01M6 17v2M18 17v2"/>',
  house: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  er: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
  wn: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
};
const ic = (k, big) => `<svg class="i${big ? ' i24' : ''}" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const lab = (t) => `<p class="lab">${t}</p>`;

const sheet = `
${lab('الشريط العلوي، أزرار الأيقونات، التبويبات')}
<header class="bar"><h1 class="app-name" dir="ltr" style="text-align:right">emiGo</h1>
<button class="ib" aria-label="وضع العرض">${ic('demo', 1)}</button><button class="ib" aria-label="اللغة">${ic('globe', 1)}</button><button class="ib" aria-label="الإعدادات">${ic('gear', 1)}</button></header>
<header class="bar"><button class="ib" aria-label="رجوع">${ic('back', 1)}</button><h1>بنك صحار</h1>
<button class="ib" aria-label="تعديل القرض">${ic('edit', 1)}</button><button class="ib" aria-label="حذف القرض">${ic('del', 1)}</button></header>
<nav class="tabs"><button class="on">التقرير</button><button>الرسوم</button><button>الجدول</button><button>محاكاة</button></nav>

<main class="pg" style="gap:16px">
${lab('البطاقة الرئيسية والبلاطات ورقاقة تقديري')}
<section class="hero">
<div class="kv"><span style="font-weight:500;color:var(--pcm)">القسط الشهري</span><span class="as">${ic('wn')}تقديري</span></div>
<div style="display:flex;align-items:baseline;gap:6px"><bdi class="num big">225.79</bdi><span style="font-size:16px;color:var(--pcm)">ر.ع</span></div>
<div style="display:flex;gap:2px;height:8px"><span style="flex:92;border-radius:999px;background:var(--pri)"></span><span style="flex:8;border-radius:999px;background:var(--int)"></span></div>
<div><div class="kv"><span class="lg"><i class="dot" style="background:var(--pri)"></i>مبلغ القرض</span><span><bdi class="num v">10,000</bdi> <span class="u">ر.ع</span></span></div>
<div class="kv"><span class="lg"><i class="dot" style="background:var(--int)"></i>إجمالي الفوائد</span><span><bdi class="num v">837.95</bdi> <span class="u">ر.ع</span></span></div></div>
<div class="hr" style="background:var(--sel)"></div>
<div style="display:grid;grid-template-columns:1fr 1fr 1.3fr;gap:8px">
<div class="tile"><span class="lbl" style="color:var(--pcm)">الفائدة</span><bdi class="num" style="font-weight:500">4%</bdi></div>
<div class="tile"><span class="lbl" style="color:var(--pcm)">المدة</span><span style="font-weight:500"><bdi class="num">4</bdi> سنوات</span></div>
<div class="tile"><span class="lbl" style="color:var(--pcm)">آخر قسط</span><span style="font-weight:500">أكتوبر <bdi class="num">2030</bdi></span></div></div>
</section>

${lab('التنبيهات الثلاثة')}
<div class="bn ok">${ic('ok')}<span class="tx"><b>قسط البنك ضمن النطاق المتوقع</b><span>الفرق بسيط ويعود غالبا لطريقة التقريب</span></span></div>
<div class="bn wn">${ic('wn')}<span class="tx"><b>المبالغ مختلفة</b><span>القسط الأكبر سببه المبلغ الأكبر، وليس البنك.</span></span></div>
<div class="bn er">${ic('er')}<span class="tx"><b>قسط البنك أعلى بشكل ملحوظ</b><span>اسأل البنك عن الرسوم والتأمين المضافة إلى القسط</span></span></div>

${lab('بطاقة، صفوف مفتاح وقيمة، زر نصي')}
<section class="card col">
<h2 class="sh" style="padding:0">أثر القرض على ملفك المالي</h2>
<div class="kv"><span class="s">يتبقى لك شهريا</span><span><bdi class="num v" style="color:var(--ok)">674.21</bdi> <span class="u">ر.ع</span></span></div>
<div class="kv"><span>المصروفات</span><span><bdi class="num v" style="color:var(--err)">300</bdi> <span class="u">ر.ع</span></span></div>
<div class="hr"></div>
<button class="tb" style="align-self:center">تفاصيل الحساب${ic('down')}</button>
</section>

${lab('مجموعة صفوف متصلة')}
<div class="grp">
<button class="row"><span class="ic" style="background:var(--okc);color:var(--ok)">${ic('bank')}</span><span class="tx"><span class="t">بنك صحار</span><span class="s">آخر قسط: أكتوبر 2030</span></span><span><bdi class="num v">225.79</bdi> <span class="u">ر.ع</span></span></button>
<button class="row"><span class="ic">${ic('card')}</span><span class="tx"><span class="t">شخصي</span><span class="s"><bdi class="num">50,000</bdi> · <bdi class="num">4.5%</bdi> · <bdi class="num">11</bdi> سنة</span></span><span style="display:flex;flex-direction:column;align-items:flex-end"><span><bdi class="num v">480.94</bdi> <span class="u">ر.ع</span></span><span class="lbl" style="color:var(--warn)">المتبقي قليل</span></span></button>
<div class="row"><span class="ic">${ic('demo')}</span><span class="tx"><span class="t">إظهار الملف المالي</span><span class="s">مفتاح التشغيل</span></span><button class="swt" role="switch" aria-checked="true" aria-label="تشغيل"><i></i></button><button class="swt" role="switch" aria-checked="false" aria-label="إيقاف"><i></i></button></div>
</div>

${lab('الأزرار والرقاقات والمفتاح المقسم')}
<button class="fb">احسب قرضي</button>
<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
<button class="tb">${ic('plus')}أضف</button><button class="tb">لماذا؟</button>
<button class="chip on">${ic('check')}شهري</button><button class="chip">سنوي</button></div>
<div class="seg" style="align-self:flex-start"><button class="on"><bdi class="num">11</bdi> سنة</button><button><bdi class="num">24</bdi> سنة</button></div>

${lab('الحقول ورقاقة القيمة ومؤشر السحب')}
<div class="fld"><span class="tx"><label class="lbl">الدخل الشهري</label><input class="in num" value="1,500"></span><span class="u" style="font-size:14px">ر.ع</span></div>
<div class="fld act"><span class="tx"><label class="lbl">القسط الذي أعطاك إياه البنك</label><input class="in num" value="229"></span><span class="u" style="font-size:14px">ر.ع</span></div>
<section class="card col">
<div><div class="kv" style="min-height:40px"><span class="lg" style="gap:0"><span class="t">مدة السداد</span><button class="ib" aria-label="شرح" style="width:40px;height:40px">${ic('help')}</button></span>
<button class="vch"><bdi class="num">4</bdi><span class="u">سنة</span><svg class="i" viewBox="0 0 24 24" style="width:16px;height:16px;color:var(--pri)">${I.down}</svg></button></div>
<input class="sl" type="range" min="1" max="30" value="4"></div>
</section>

${lab('بلاطات نوع القرض ومبلغ القرض')}
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
<button class="lt">${ic('car', 1)}سيارة</button><button class="lt">${ic('house', 1)}عقاري</button><button class="lt on">${ic('card', 1)}شخصي</button></div>
<section class="hero" style="gap:4px"><span style="font-weight:500;color:var(--pcm)">مبلغ القرض</span>
<div style="display:flex;align-items:baseline;gap:8px;padding-bottom:6px;border-bottom:2px solid var(--pri)"><input class="amt num" value="10,000"><span style="font-size:16px;color:var(--pcm)">ر.ع</span></div></section>
<button class="row" style="border-radius:20px"><span class="ic">${ic('cal')}</span><span class="tx"><span class="t">تاريخ بداية القرض</span><span class="s">نوفمبر <bdi class="num">2026</bdi> · الشهر الحالي</span></span></button>

${lab('الثيمات في الإعدادات')}
<div class="card" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px">
<button class="th"><span class="sw" style="background:var(--sw-light)"></span>فاتح</button>
<button class="th"><span class="sw" style="background:var(--sw-black);box-shadow:inset 0 0 0 1px var(--out)"></span>داكن</button>
<button class="th on"><span class="sw" style="background:var(--sw-indigo)">${ic('check')}</span>نيلي</button>
<button class="th"><span class="sw" style="background:var(--sw-green)"></span>أخضر</button></div>

${lab('جدول الأقساط')}
<div style="border-radius:20px;overflow:hidden;background:var(--surf)">
<div class="tr lbl" style="min-height:40px;border-top:0;background:var(--surf2)"><span>#</span><span>القسط</span><span>الأصل</span><span>الفائدة</span><span>الرصيد</span></div>
<div class="kv" style="min-height:40px;padding:0 12px;background:var(--pc)"><span style="font-weight:500;color:var(--onpc)">السنة <bdi class="num">1</bdi></span><span class="lbl" style="color:var(--pcm)">فوائد السنة <bdi class="num">366.49</bdi> ر.ع</span></div>
<div class="tr cur"><span class="num">1</span><bdi class="num">225.79</bdi><bdi class="num">192.46</bdi><bdi class="num">33.33</bdi><bdi class="num" style="font-weight:500">9,807.54</bdi></div>
<div class="tr"><span class="num">2</span><bdi class="num">225.79</bdi><bdi class="num">193.10</bdi><bdi class="num">32.69</bdi><bdi class="num" style="font-weight:500">9,614.44</bdi></div>
</div>

${lab('جدول المقارنة وشارات الخطط')}
<section class="card" style="padding-bottom:4px">
<div class="cmp" style="border-top:0"><span></span><span class="lg" style="justify-content:center;font-weight:500"><i class="av a">أ</i>شخصي</span><span class="lg" style="justify-content:center;font-weight:500"><i class="av b">ب</i>شخصي</span></div>
<div class="cmp"><span class="s">القسط الشهري</span><bdi class="num v">480.94</bdi><bdi class="num v">20</bdi></div>
<div class="cmp"><span class="s">القسط لكل <bdi class="num">1,000</bdi></span><bdi class="num v" style="color:var(--ok)">9.62</bdi><bdi class="num v">10</bdi></div>
</section>

${lab('الرسم: الرصيد المتبقي')}
<section class="card"><svg viewBox="0 0 326 120" style="display:block;width:100%;height:auto;direction:ltr">
<line class="gl" x1="44" y1="12" x2="318" y2="12"/><line class="gl" x1="44" y1="100" x2="318" y2="100"/>
<text class="ax" x="38" y="16" text-anchor="end">10,000</text><text class="ax" x="38" y="104" text-anchor="end">0</text>
<path class="ar" d="M44,12 L130,40 220,70 318,100 L44,100 Z"/><polyline class="ln" points="44,12 130,40 220,70 318,100"/>
<circle class="pt" cx="181" cy="56" r="5"/></svg></section>

${lab('الزر العائم والشريط السفلي')}
<div style="display:flex;justify-content:flex-end"><button class="fab" style="position:static">${ic('plus', 1)}احسب قرضا</button></div>
</main>
<div class="dock"><div class="tx"><span class="lbl">القسط التقديري</span><span><bdi class="num" style="font-size:22px;line-height:28px;font-weight:500;color:var(--onpc)">225.79</bdi> <span class="u">ر.ع شهريا</span></span></div><button class="fb" style="width:auto;flex:none;padding:0 28px">احسب قرضي</button></div>
<div style="padding:16px"><div class="m3-toast" style="padding:14px 16px">تم حفظ الخطة</div></div>
`;

// A page fragment (no doctype/html/body): it opens as a local file and also publishes as a private page.
const page = `<meta charset="utf-8">
<title>emiGo M3 components</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
:root{--safe-top:0px;--safe-bottom:0px;color-scheme:dark}
*{margin:0;padding:0}
body{background:#6f6e7a;display:flex;flex-wrap:wrap;gap:24px;justify-content:center;padding-block:24px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));font-family:system-ui,sans-serif}
.col390{width:390px;max-width:100%;flex:none}
.cap{font:600 15px/1.4 system-ui,sans-serif;color:#ffffff;text-align:center;margin-bottom:8px}
.lab{font-size:12px;line-height:16px;opacity:.6;margin:8px 4px -4px}
${css}
</style>
<div class="col390"><p class="cap">Indigo (الافتراضي)</p><div class="m3" dir="rtl">${sheet}</div></div>
<div class="col390"><p class="cap">Light</p><div class="m3 theme-light" dir="rtl">${sheet}</div></div>
`;

const out = process.argv[2] || join(here, 'm3-components.html');
writeFileSync(out, page);
console.log('written', out);
