// Автотест 3.0: явный признак более нового файла среди изменённых.
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const T = Date.UTC(2026, 11, 1, 10, 0, 0);
const A = [['b_newer.dxf', 10, T], ['a_newer.pdf', 20, T + 86400e3], ['same_date.ipt', 30, T], ['equal.txt', 5, T], ['tol.dwg', 7, T]];
const B = [['b_newer.dxf', 12, T + 3600e3], ['a_newer.pdf', 21, T], ['same_date.ipt', 33, T], ['equal.txt', 5, T], ['tol.dwg', 8, T + 1000]];
const feed = (p) => p.evaluate(({ A, B }) => {
  const f = (side, root, list) => {
    const files = list.map(([n, s, m]) => { const x = new File([new Uint8Array(s)], n, { lastModified: m }); Object.defineProperty(x, 'webkitRelativePath', { value: root + '/' + n }); return x; });
    const inp = document.querySelector(`#side-${side} [data-f="dirinput"]`);
    Object.defineProperty(inp, 'files', { configurable: true, value: files }); inp.dispatchEvent(new Event('change'));
  };
  f('A', 'Проект', A); f('B', 'Бэкап', B);
}, { A, B });
const row = (p, name) => p.evaluate(n => { const r = [...document.querySelectorAll('#vcontent .vr.t, #vcontent .vr.f')].find(e => e.textContent.includes(n)); if (!r) return null;
  const q = s => r.querySelector(s);
  return { mid: (q('.mid') || {}).textContent, stc: (q('.stc') || {}).textContent, newerA: !!(q('.ad.newer') || q('.da.newer')), newerB: !!(q('.bd.newer') || q('.db.newer')),
    color: q('.newer') ? getComputedStyle(q('.newer')).color : '', title: r.title,
    after: q('.bn.nw') ? getComputedStyle(q('.bn.nw'), '::after').content : q('.an.nw') ? 'A' + getComputedStyle(q('.an.nw'), '::after').content : '' }; }, name);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await feed(p); await p.waitForFunction(() => typeof CMP !== 'undefined' && CMP); await p.waitForTimeout(200);
  console.log('Две панели');
  let r = await row(p, 'b_newer.dxf'); console.log('       ', JSON.stringify(r));
  check(r.mid === '≠B новее ▶' && r.newerB && !r.newerA && r.color === 'rgb(21, 128, 61)', 'B новее: в середине «≠ B новее ▶», дата B зелёная');
  check(/новее B/.test(r.title), 'подсказка: «новее B»');
  r = await row(p, 'a_newer.pdf');
  check(r.mid === '◀ A новее≠' && r.newerA && !r.newerB, 'A новее: «◀ A новее ≠», дата A зелёная');
  r = await row(p, 'same_date.ipt');
  check(r.mid === '≠разм.' && !r.newerA && !r.newerB && /даты одинаковые/.test(r.title), 'даты равны: «≠ разм.», признака новее нет, в подсказке объяснение');
  r = await row(p, 'tol.dwg');
  check(!r.newerA && !r.newerB && r.mid === '≠разм.', 'разница дат в пределах допуска (1 с) — не считается новее');
  r = await row(p, 'equal.txt');
  check(r.mid === '=' && !r.newerA && !r.newerB, 'идентичные — без признака');
  const sum = await p.textContent('#newerSum');
  check(sum === 'новее: в A 1 · в B 1 · даты равны 2', 'в сводке: ' + sum);
  await p.$eval('#resultsCard', e => e.scrollIntoView()); await p.screenshot({ path: '/home/claude/work/newer-pc.png' });
  const rep = await p.evaluate(() => buildReport());
  check(/b_newer\.dxf — размер и дата, новее B/.test(rep) && /a_newer\.pdf — размер и дата, новее A/.test(rep), 'в отчёте: «новее A/B»');
  console.log('Список');
  await p.click('#viewSeg [data-v="list"]'); await p.waitForTimeout(150);
  r = await row(p, 'b_newer.dxf');
  check(/Изменён.*новее B/.test(r.stc) && r.newerB, 'в списке: «Изменён … новее B», дата B зелёная');
  await p.click('#viewSeg [data-v="two"]');
  console.log('Миниатюры');
  await p.check('#thumbs'); await p.waitForTimeout(300);
  r = await row(p, 'b_newer.dxf');
  check(r.mid === '≠B новее ▶' && r.newerB, 'с миниатюрами признак тот же');
  await p.uncheck('#thumbs');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log('Телефон 393');
  const m = await (await b.newContext({ viewport: { width: 393, height: 820 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true })).newPage();
  await m.goto('http://localhost:8765/'); await m.waitForTimeout(300); await feed(m); await m.waitForFunction(() => typeof CMP !== 'undefined' && CMP); await m.waitForTimeout(200);
  r = await row(m, 'b_newer.dxf');
  check(r.after === '" · новее"', 'у имени B на телефоне: «· новее»');
  r = await row(m, 'a_newer.pdf');
  check(r.after === 'A" · новее"', 'у имени A на телефоне: «· новее»');
  check(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'без горизонтальной прокрутки');
  await m.$eval('#resultsCard', e => e.scrollIntoView()); await m.screenshot({ path: '/home/claude/work/newer-phone.png' });
  await b.close();
  console.log(fails ? `\nИТОГ: FAIL ${fails}` : '\nИТОГ: всё прошло'); process.exit(fails ? 1 : 0);
})();
