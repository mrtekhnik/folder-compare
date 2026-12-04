// Автотест 1.8: B внутри A, «Выбрать внутри A…», недавние, «Закрыть»/«Очистить всё», имена слева. Нужен локальный сервер на :8765.
// Автотест 1.8: B внутри A (исключение и показ места), «Выбрать внутри A…», недавние папки, «Закрыть»/«Очистить всё», имена слева.
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear());
  await p.evaluate(async () => { // чистая база недавних папок и OPFS
    await new Promise(r => { const q = indexedDB.deleteDatabase('sravnenie-papok-v0'); q.onsuccess = q.onerror = q.onblocked = r; });
    const root = await navigator.storage.getDirectory(); for await (const [n] of root.entries()) await root.removeEntry(n, { recursive: true });
  });
  await p.reload(); await p.waitForTimeout(300);
  // Проект: оригинал «Каркас» изменён ПОСЛЕ формирования пакета (120 байт против 100 в пакете)
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = async (d, path) => { for (const n of path.split('/')) d = await d.getDirectoryHandle(n, { create: true }); return d; };
    const put = async (d, name, n) => { const f = await d.getFileHandle(name, { create: true }); const w = await f.createWritable(); await w.write(new Uint8Array(n)); await w.close(); };
    const proj = await dir(root, 'АЮИА.311-03 Шафа ГС');
    await put(await dir(proj, '01 Каркас'), 'Каркас.pdf', 120);
    await put(await dir(proj, '03 Двері'), 'Двері.pdf', 50);
    await put(proj, 'model.iam', 30);
    await put(await dir(proj, 'Library'), 'bolt.ipt', 10);
    await dir(proj, '01 Каркас/OldVersions');
    const pk = await dir(proj, 'Повідомлення/Повідомлення №26-2026 Б');
    await put(pk, 'Каркас.pdf', 100); await put(pk, 'Двері.pdf', 50); await put(pk, 'model.iam', 30);
    const other = await dir(root, 'Інший проект'); await put(other, 'x.pdf', 5);
    window.__drop = async (id, path) => {
      let d = root; for (const n of path.split('/')) d = await d.getDirectoryHandle(n);
      const ev = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ kind: 'file', getAsFileSystemHandle: () => Promise.resolve(d) }] } });
      document.getElementById('side-' + id).dispatchEvent(ev);
    };
  });
  const scanCmp = async () => { await p.click('#btnCompare'); await p.waitForFunction(() => window.CMP || (typeof CMP !== 'undefined' && CMP), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(800); };
  console.log('Выбор B внутри A');
  await p.evaluate(() => __drop('A', 'АЮИА.311-03 Шафа ГС')); await p.waitForTimeout(300);
  check(!(await p.isDisabled('#side-B [data-act="inA"]')), 'кнопка «Выбрать внутри A…» доступна после выбора A');
  await p.click('#side-B [data-act="inA"]'); await p.waitForTimeout(300);
  const lvl1 = await p.$$eval('#treeDlg .list button', els => els.map(e => e.textContent.replace('📁 ', '')));
  check(JSON.stringify(lvl1) === JSON.stringify(['01 Каркас', '03 Двері', 'Library', 'Повідомлення']), 'дерево A: подпапки по алфавиту: ' + lvl1.join(', '));
  check(await p.isDisabled('#treeDlg [data-t="pick"]'), 'саму A выбрать как B нельзя');
  await p.click('#treeDlg .list button:has-text("Повідомлення")'); await p.waitForTimeout(200);
  await p.click('#treeDlg .list button:has-text("Повідомлення №26-2026 Б")'); await p.waitForTimeout(200);
  check((await p.textContent('#treeDlg .crumbs')).includes('Повідомлення №26-2026 Б'), 'путь в дереве: A / Повідомлення / Повідомлення №26-2026 Б');
  await p.screenshot({ path: 'tree-dlg.png' });
  await p.click('#treeDlg [data-t="pick"]'); await p.waitForTimeout(400);
  check(await p.isHidden('#treeDlg') && (await p.textContent('#side-B [data-f="name"]')) === 'Повідомлення №26-2026 Б', 'B выбрана из дерева, окно закрылось');
  const whereB = await p.textContent('#side-B [data-f="where"]');
  check(whereB === 'Лежит внутри A: Повідомлення/Повідомлення №26-2026 Б — исключена из A', 'под B: ' + whereB);
  console.log('Сравнение: пакет внутри проекта');
  await scanCmp();
  let c = await p.evaluate(() => CMP.counts); console.log('       итог:', JSON.stringify(c));
  check(c.chg === 1 && c.same === 2 && c.amb === 0, 'изменённый оригинал найден (≠ Каркас), Двері и model.iam идентичны');
  check((await p.textContent('#resMsg')).includes('её 3 файлов исключены из A'), 'сообщение: 3 файла пакета исключены из A');
  const rows = await p.$$eval('#vcontent .vr.t', els => els.map(e => ({ st: e.className.match(/st-(\w+)/)[1], a: e.querySelector('.an').textContent, b: e.querySelector('.bn').textContent, mid: e.querySelector('.mid').textContent })));
  rows.forEach(r => console.log('      ', r.mid.padEnd(11), '|', (r.a || '·····').padEnd(46), '|', r.b));
  const kk = rows.find(r => r.b === 'Каркас.pdf');
  check(kk && kk.a.startsWith('Каркас.pdf') && kk.a.includes('папка A: 01 Каркас') && kk.mid.startsWith('≠'), 'слева имя файла, папка в A — после имени');
  check(!rows.some(r => r.a.includes('Повідомлення')), 'копии из пакета в A в сравнении не участвуют');
  await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: 'v18-pc.png', fullPage: true });
  await p.click('#settingsCard summary'); await p.uncheck('#cBinA'); await p.waitForTimeout(300);
  c = await p.evaluate(() => CMP.counts);
  check(c.chg === 0 && (await p.textContent('#side-B [data-f="where"]')) === 'Лежит внутри A: Повідомлення/Повідомлення №26-2026 Б', 'без исключения пакет сравнивается сам с собой (ложное «=») — поэтому исключение включено по умолчанию');
  await p.check('#cBinA'); await p.click('#settingsCard summary'); await p.waitForTimeout(200);
  console.log('Отдельная папка');
  await p.evaluate(() => __drop('B', 'Інший проект')); await p.waitForTimeout(400);
  check((await p.textContent('#side-B [data-f="where"]')) === 'Отдельная папка (не внутри A)', 'под B: «Отдельная папка (не внутри A)»');
  console.log('Недавние, закрыть, очистить');
  await p.click('#side-B [data-act="recent"]'); await p.waitForTimeout(150);
  const rec = await p.$$eval('#side-B [data-f="recent"] button span:first-child', els => els.map(e => e.textContent));
  check(JSON.stringify(rec) === JSON.stringify(['Інший проект', 'Повідомлення №26-2026 Б']), 'недавние B: последняя сверху — ' + rec.join(', '));
  await p.click('#side-B [data-f="recent"] button:nth-child(2)'); await p.waitForTimeout(400);
  check((await p.textContent('#side-B [data-f="name"]')) === 'Повідомлення №26-2026 Б' && (await p.textContent('#side-B [data-f="where"]')).startsWith('Лежит внутри A'), 'выбор из недавних — без окна Chrome, место определено');
  await p.click('#side-B [data-act="close"]'); await p.waitForTimeout(200);
  check((await p.textContent('#side-B [data-f="name"]')) === 'не выбрана' && await p.isDisabled('#btnCompare'), '«✕ Закрыть» у B: папка закрыта, сравнение недоступно');
  await p.click('#side-B [data-act="recent"]'); await p.click('#side-B [data-f="recent"] button:nth-child(1)'); await p.waitForTimeout(300);
  await scanCmp();
  check(await p.isVisible('#vwrap'), 'снова выбрано и сравнено');
  await p.click('#btnClear'); await p.waitForTimeout(300);
  check((await p.textContent('#side-A [data-f="name"]')) === 'не выбрана' && (await p.textContent('#side-B [data-f="name"]')) === 'не выбрана' && await p.isHidden('#vwrap'), '«Очистить всё»: обе папки и результат сброшены');
  check(!(await p.isDisabled('#side-A [data-act="recent"]')), 'недавние после очистки остаются');
  await p.reload(); await p.waitForTimeout(400);
  await p.click('#side-A [data-act="recent"]'); await p.waitForTimeout(150);
  check((await p.$$eval('#side-A [data-f="recent"] button', els => els.length)) === 1 && (await p.$$eval('#side-B [data-f="recent"] button', els => els.length)) === 0, 'недавние запоминаются между запусками (A: 1)');
  await p.click('#side-A [data-f="recent"] button'); await p.waitForTimeout(300);
  check((await p.textContent('#side-A [data-f="name"]')) === 'АЮИА.311-03 Шафа ГС', 'после перезапуска папка открывается из недавних');
  await p.$eval('#side-A', e => e.scrollIntoView());
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs : ''));
  // телефон: кнопки стороны в пределах экрана
  const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  const m = await ctx.newPage(); await m.goto('http://localhost:8765/'); await m.waitForTimeout(300);
  check(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'телефон: нет горизонтальной прокрутки');
  await m.screenshot({ path: 'folders-phone.png' });
  // скриншот ПК
  await p.evaluate(() => __drop && 0).catch(() => {});
  await b.close();
  console.log(fails ? 'ИТОГ: ошибок ' + fails : 'ИТОГ: все проверки пройдены'); process.exit(fails ? 1 : 0);
})();
