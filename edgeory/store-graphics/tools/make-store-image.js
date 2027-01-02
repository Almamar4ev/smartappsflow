// Makes one phone image for the Google Play listing (2160x3840), in the 1.2.0 style.
// node make-store-image.js <screenshot.png> <out.png> "LINE ONE<br>LINE TWO" "One line under it." [page.png]
// The screenshot: the app at 390x721, deviceScaleFactor 4, invented trades only.
// DEVICE=tablet draws a tablet instead; its screenshot is the app at 800x1110, deviceScaleFactor 3.
// page.png (optional): the first page of the PDF report, laid over the phone.
// Needs playwright-core (NODE_PATH) and Chrome (CHROME); the DM Sans font comes from Google Fonts.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const [, , shotFile, outFile, title, sub, pageFile] = process.argv;
if (!sub) { console.error('usage: screenshot out title subtitle'); process.exit(1); }
const shot = fs.readFileSync(shotFile).toString('base64');
const page = pageFile ? fs.readFileSync(pageFile).toString('base64') : '';
const icon = fs.readFileSync(path.join(__dirname, '../play-listing/icon-512.png')).toString('base64');
const tablet = process.env.DEVICE === 'tablet';
const cs=[];for(const [y,h1] of [[75,160],[475,125],[875,120]])for(const [dx,dy,h] of [[0,0,55],[24,80,92],[48,160,60]])for(const x of [18,640])cs.push(`<i style="left:${x+dx}px;top:${y+dy+15}px;height:${h}px"></i><u style="left:${x+dx+5}px;top:${y+dy}px;height:${h+30}px"></u>`);
 const html=`<style>@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;700&display=block');
 body{margin:0;width:720px;height:1280px;position:relative;overflow:hidden;font-family:'DM Sans';background:linear-gradient(180deg,#f4f8ff,#e4edfb);color:#0b1530;text-align:center}
 .c{position:absolute;border-radius:50%;background:linear-gradient(160deg,#e9f1fd,#d8e6f8)}i,u{position:absolute;border:1px solid #c9d9f5;box-sizing:border-box}i{width:11px;border-radius:2px}u{border-width:0 0 0 1px}
 .b{position:absolute;top:34px;width:100%;display:flex;justify-content:center;align-items:center;gap:13px;font-size:36px;font-weight:500;-webkit-text-stroke:.6px}.b img{width:52px;border-radius:11px}
 h1{position:absolute;top:103px;width:100%;margin:0;font-size:64px;line-height:62px;font-weight:700;letter-spacing:-1.6px}p{position:absolute;top:238px;width:100%;margin:0;font-size:26px;color:#3b4a70;font-weight:500}
 .ph{position:absolute;left:110px;top:318px;width:500px;height:939px;box-sizing:border-box;border:12px solid #0d1322;border-radius:66px;background:#fff;box-shadow:0 0 0 1px #2a3556,0 24px 60px #2f4c8a55;overflow:hidden}
 .ph>img{position:absolute;left:0;top:35px;width:476px}.st{position:absolute;left:32px;right:32px;top:9px;display:flex;justify-content:space-between;font-size:16px;font-weight:700}.cam{position:absolute;left:229px;top:11px;width:17px;height:17px;border-radius:9px;background:#0d1322}
 .pg{position:absolute;left:68px;top:376px;width:584px;transform:rotate(-2deg)}.pg img{display:block;width:100%;border-radius:12px;box-shadow:0 0 0 1px #c9d3e6,0 22px 48px #1b2f5c66}.pg b{position:absolute;right:-12px;top:-20px;background:#d92d20;color:#fff;font-size:24px;font-weight:700;padding:5px 15px;border-radius:9px}
 ${tablet ? '.ph{left:30px;top:310px;width:660px;height:932px;border-width:13px;border-radius:34px}.ph>img{top:26px;width:634px}.st{left:20px;right:20px;top:4px;font-size:14px}.st svg{height:13px;margin-top:3px}.cam{left:312px;top:-10px;width:7px;height:7px;background:#33405f}.pg{left:94px;top:348px;width:532px}' : ''}</style>
 <div class="c" style="width:760px;height:760px;left:-380px;top:-340px"></div><div class="c" style="width:640px;height:640px;left:330px;top:600px"></div>${cs.join('')}
 <div class="b"><img src="data:image/png;base64,${icon}">Edgeory</div><h1>${title}</h1><p>${sub}</p>
 <div class="ph"><img src="data:image/png;base64,${shot}"><div class="st"><span>9:41</span><svg width="56" height="16" viewBox="0 0 56 16" fill="#0d1322"><rect x="0" y="10" width="4" height="5" rx="1"/><rect x="5.5" y="7" width="4" height="8" rx="1"/><rect x="11" y="4" width="4" height="11" rx="1"/><rect x="16.500" y="1" width="4" height="14" rx="1"/><rect x="28" y="2" width="24" height="12" rx="3.500" fill="none" stroke="#0d1322" stroke-width="1.700"/><rect x="30.500" y="4.500" width="16" height="7" rx="1.500"/><rect x="53" y="6" width="2" height="4" rx="1"/></svg></div><div class="cam"></div></div>${page ? `<div class="pg"><img src="data:image/png;base64,${page}"><b>PDF</b></div>` : ''}`;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const p = await b.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 3 });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: outFile });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
