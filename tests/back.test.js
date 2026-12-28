// Автотест 3.7: «Назад» и Esc снимают по одному уровню (меню, списки, окна, просмотр, «Во весь экран»),
// приложение остаётся открытым; во время обработки popstate (и сразу после) нет ни одного pushState.
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const INIT = () => {
  window.__push = 0; window.__bad = []; let lastPop = -1e9, inPop = false;
  window.addEventListener('popstate', () => { inPop = true; lastPop = performance.now(); setTimeout(() => { inPop = false; }, 0); }, true);
  const ps = history.pushState.bind(history);
  history.pushState = function (...a) { window.__push++; if (inPop || performance.now() - lastPop < 100) window.__bad.push(Math.round(performance.now() - lastPop) + ' мс: ' + new Error().stack.split('\n')[2]); return ps(...a); };
};
const setup = p => p.evaluate(async () => {
  const root = await navigator.storage.getDirectory();
  for await (const [n] of root.entries()) await root.removeEntry(n, { recursive: true });
  const dir = async (d, path) => { for (const n of path.split('/')) d = await d.getDirectoryHandle(n, { create: true }); return d; };
  const put = async (d, name, n) => { const f = await d.getFileHandle(name, { create: true }); const w = await f.createWritable(); await w.write(new Uint8Array(n)); await w.close(); };
  const A = await dir(root, 'Проект'), B = await dir(root, 'Бэкап');
  await dir(A, 'Узел/КД'); await dir(A, 'Узел/PDF');
  for (const [n, s] of [['a.pdf', 1], ['b.pdf', 2], ['c.dxf', 3], ['x.log', 1]]) await put(A, n, s);
  for (const [n, s] of [['a.pdf', 1], ['b.pdf', 5], ['d.dxf', 4]]) await put(B, n, s);
  window.__drop = async (id, name) => {
    const d = await root.getDirectoryHandle(name);
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ kind: 'file', getAsFileSystemHandle: () => Promise.resolve(d) }] } });
    document.getElementById('side-' + id).dispatchEvent(ev);
  };
  window.__alive = 'да';
});
const st = p => p.evaluate(() => ({ alive: window.__alive, depth: (history.state && history.state.fcL) || 0, layers: LAYERS.map(l => l.name).join('>'), bad: window.__bad.length, url: location.pathname }));
const vis = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getBoundingClientRect().height > 0; }, sel);
async function run(label, ctxOpts) {
  console.log('\n=== ' + label);
  const b = await chromium.launch(); const ctx = await b.newContext(ctxOpts); await ctx.addInitScript(INIT);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await setup(p);
  await p.evaluate(() => { __drop('A', 'Проект'); __drop('B', 'Бэкап'); }); await p.waitForTimeout(500);
  await p.click('#btnCompare'); await p.waitForFunction(() => typeof CMP !== 'undefined' && CMP); await p.waitForTimeout(300);
  const mobile = !!ctxOpts.isMobile;
  if (mobile) await p.evaluate(() => document.getElementById('resultsCard').classList.add('filt'));   // «Типы» и «Во весь экран» на телефоне — в раскрытых «Фильтрах ▾» (их «Назад» — в phone2.test)
  // способ «назад»: телефон — жест «Назад» (history back), ПК — Esc
  const back = async () => { if (mobile) await p.goBack({ waitUntil: 'commit' }).catch(() => {}); else await p.keyboard.press('Escape'); await p.waitForTimeout(250); };
  const other = async () => { if (mobile) await p.keyboard.press('Escape'); else await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await p.waitForTimeout(250); };
  const tap = async sel => { await p.click(sel); await p.waitForTimeout(250); };
  const W = [
    ['меню ☰', () => tap('#menuBtn'), '#menu'],
    ['«Недавние ▾» у A', () => tap('#side-A [data-act="recent"]'), '#side-A [data-f="recent"]'],
    ['«Типы ▾»', async () => { await p.$eval('#filterBar', e => e.scrollIntoView()); await tap('#extBtn'); }, '#extList'],
    ['«⋯» у A', () => tap('#side-A [data-act="more"]'), '#side-A [data-f="more"]'],
    ['ⓘ подсказка', async () => { await p.$eval('#foldersCard', e => e.scrollIntoView()); await tap('#foldersCard .fhead button.info'); }, '#tipPop'],
    ['«Выбрать внутри A…»', async () => { await tap('#side-B [data-act="more"]'); await tap('#side-B [data-act="inA"]'); }, '#treeDlg'],
    ['крупный просмотр', () => p.evaluate(() => openPreview(V.rows.findIndex(r => r.t === 'f'))).then(() => p.waitForTimeout(250)), '#pvDlg'],
    ['«Во весь экран»', async () => { await p.$eval('#viewBar', e => e.scrollIntoView()); await tap('#btnFull'); }, '#resultsCard.full'],
  ];
  for (const [name, open, sel] of W) {
    for (const [how, fn] of [[mobile ? 'жест «Назад»' : 'Esc', back], [mobile ? 'Esc' : '«Назад» браузера', other]]) {
      await open();
      const s1 = await st(p);
      check(await vis(p, sel) && s1.depth === 1, `${name}: открыто, своя запись в истории (${s1.layers})`);
      await fn();
      const s2 = await st(p);
      check(!(await vis(p, sel)) && s2.depth === 0 && s2.alive === 'да' && s2.url === '/', `${name}: ${how} закрывает, приложение открыто`);
    }
  }
  console.log('Закрыть / мимо окна');
  await tap('#side-B [data-act="more"]'); await tap('#side-B [data-act="inA"]'); await tap('#treeDlg [data-t="cancel"]');
  check(!(await vis(p, '#treeDlg')) && (await st(p)).depth === 0, '«Отмена» в окне выбора — закрывает, запись снята');
  await p.evaluate(() => openPreview(V.rows.findIndex(r => r.t === 'f'))); await p.waitForTimeout(200); await tap('#pvClose');
  check(!(await vis(p, '#pvDlg')) && (await st(p)).depth === 0, '«Закрыть» в просмотре — закрывает, запись снята');
  if (!mobile) {   // на телефоне просмотр во весь экран — «мимо» нет
    await p.evaluate(() => openPreview(V.rows.findIndex(r => r.t === 'f'))); await p.waitForTimeout(200); await p.mouse.click(5, 5); await p.waitForTimeout(250);
    check(!(await vis(p, '#pvDlg')) && (await st(p)).depth === 0, 'щелчок мимо просмотра — закрывает');
  }
  await tap('#menuBtn'); await p.$eval('#resultsCard h2', e => e.scrollIntoView({ block: 'center' })).catch(() => {}); { const r = await p.$eval('#resultsCard h2', e => { const b = e.getBoundingClientRect(); return [b.left + 5, b.top + b.height / 2]; }); await p.mouse.click(r[0], r[1]); } await p.waitForTimeout(250);   // мимо меню — по заголовку, ничего не нажимая
  check(!(await vis(p, '#menu')) && (await st(p)).depth === 0, 'щелчок мимо меню — закрывает');
  await tap('#menuBtn'); await tap('[data-m="rep"]');
  check(!(await vis(p, '#menu')) && (await st(p)).depth === 1 && await vis(p, '#winRep'), 'пункт меню — меню сменилось окном (один уровень)');
  await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await p.waitForTimeout(300);
  check(!(await vis(p, '#winRep')) && (await st(p)).depth === 0, '«Назад» закрывает окно отчёта');
  console.log('Вложенные уровни');
  await tap('#side-B [data-act="more"]'); await tap('#side-B [data-act="inA"]'); await p.waitForTimeout(200);
  await tap('#treeDlg .list button'); await tap('#treeDlg .list button');
  let s = await st(p); const crumbs = () => p.$eval('#treeDlg .crumbs', e => e.textContent.replace(/\s+/g, ' ').trim());
  check(s.depth === 3 && (await crumbs()).endsWith('Узел / PDF') && await vis(p, '#treeDlg [data-t="back"]'), `две подпапки — три уровня, стрелка «‹» в шапке: ${await crumbs()}`);
  await back(); check((await crumbs()).endsWith('Проект / Узел') && (await st(p)).depth === 2, '«Назад» — на папку вверх, окно открыто');
  await tap('#treeDlg [data-t="back"]'); check((await crumbs()).endsWith('Проект') && (await st(p)).depth === 1 && await vis(p, '#treeDlg'), '«‹» — ещё вверх, окно открыто');
  await tap('#treeDlg .list button'); await tap('#treeDlg .list button'); await tap('#treeDlg .crumbs [data-up="0"]');
  check((await st(p)).depth === 1 && (await crumbs()).endsWith('Проект'), 'щелчок по «Проект» в пути — сразу наверх');
  await back(); check(!(await vis(p, '#treeDlg')) && (await st(p)).depth === 0, '«Назад» на верхней папке — окно закрыто');
  await tap('#side-B [data-act="more"]'); await tap('#side-B [data-act="inA"]'); await tap('#treeDlg .list button'); await tap('#treeDlg .list button'); await tap('#treeDlg [data-t="cancel"]');
  check(!(await vis(p, '#treeDlg')) && (await st(p)).depth === 0, '«Отмена» из глубины — закрыты все уровни разом');
  await p.$eval('#viewBar', e => e.scrollIntoView()); await tap('#btnFull');
  await p.evaluate(() => openPreview(V.rows.findIndex(r => r.t === 'f'))); await p.waitForTimeout(250);
  s = await st(p); console.log('        ', JSON.stringify(s)); check(s.depth === 2 && s.layers === 'full>pv', 'во весь экран + просмотр — два уровня');
  await back(); check(!(await vis(p, '#pvDlg')) && await vis(p, '#resultsCard.full'), '«Назад» — закрыт просмотр, «Во весь экран» остался');
  await p.evaluate(() => openPreview(V.rows.findIndex(r => r.t === 'f'))); await p.waitForTimeout(250); await tap('#pvClose');
  check(!(await vis(p, '#pvDlg')) && await vis(p, '#resultsCard.full') && (await st(p)).depth === 1, '«Закрыть» в просмотре не трогает «Во весь экран»');
  await tap('#btnFull'); check(!(await vis(p, '#resultsCard.full')) && (await st(p)).depth === 0, '«✕ Обычный вид» — снимает свою запись');
  await tap('#menuBtn'); await p.$eval('#side-A [data-act="recent"]', e => e.click()); await p.waitForTimeout(250);
  s = await st(p); check(s.depth === 1 && s.layers === 'recent-A' && !(await vis(p, '#menu')), 'меню → «Недавние»: одно сменяет другое, лишней записи нет');
  await back();
  await p.evaluate(() => openPreview(V.rows.findIndex(r => r.t === 'f'))); await p.waitForTimeout(200);
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
  check((await st(p)).depth === 1, 'листание в просмотре ◀ ▶ не добавляет записей');
  await back(); check((await st(p)).depth === 0, 'одно «Назад» закрывает просмотр после листания');
  console.log('Основной экран');
  const pe = await p.evaluate(() => { const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); document.body.dispatchEvent(ev); return ev.defaultPrevented; });
  check(!pe, 'на основном экране Esc не перехватывается (выход делает лаунчер)');
  s = await st(p); if (s.bad) console.log(await p.evaluate(() => __bad));
  check(s.bad === 0, `ни одного pushState во время обработки «Назад» (всего pushState: ${await p.evaluate(() => __push)})`);
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
}
(async () => {
  await run('ПК 1500×900 (Esc)', { viewport: { width: 1500, height: 900 } });
  await run('Телефон 393 (жест «Назад»)', { viewport: { width: 393, height: 820 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  console.log(fails ? `\nИТОГ: FAIL ${fails}` : '\nИТОГ: всё прошло'); process.exit(fails ? 1 : 0);
})();
