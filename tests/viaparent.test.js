// Автотест 2.0: B внутри A, выбранная отдельно, читается через A. Нужен локальный сервер на :8765.
// Автотест 2.0: B, лежащая внутри A и выбранная отдельно, читается через A (полный список), сравнение сразу после выбора.
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear());
  await p.evaluate(async () => { await new Promise(r => { const q = indexedDB.deleteDatabase('sravnenie-papok-v0'); q.onsuccess = q.onerror = q.onblocked = r; });
    const root = await navigator.storage.getDirectory(); for await (const [n] of root.entries()) await root.removeEntry(n, { recursive: true }); });
  await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = async (d, path) => { for (const n of path.split('/')) d = await d.getDirectoryHandle(n, { create: true }); return d; };
    const put = async (d, name, n) => { const f = await d.getFileHandle(name, { create: true }); const w = await f.createWritable(); await w.write(new Uint8Array(n)); await w.close(); };
    const proj = await dir(root, 'Проект');
    await put(await dir(proj, 'Рама'), 'Рама.iam', 300); await put(await dir(proj, 'Рама/PDF'), 'Рама.pdf', 40);
    const pk = await dir(proj, 'Повідомлення/Пакет №1');
    await put(pk, 'Рама.iam', 300); await put(await dir(pk, 'PDF_DXF'), 'Рама.pdf', 40);
    window.__drop = async (id, path) => { let d = root; for (const n of path.split('/')) d = await d.getDirectoryHandle(n);
      window['__orig' + id] = d;
      const ev = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ kind: 'file', getAsFileSystemHandle: () => Promise.resolve(d) }] } });
      document.getElementById('side-' + id).dispatchEvent(ev); };
  });
  await p.evaluate(() => __drop('A', 'Проект')); await p.waitForTimeout(200);
  await p.evaluate(() => __drop('B', 'Проект/Повідомлення/Пакет №1'));
  await p.waitForTimeout(30); await p.click('#btnCompare');                // сразу, не дожидаясь определения места
  await p.waitForTimeout(1500);
  const st = await p.evaluate(() => ({ replaced: S.B.handle !== window.__origB && S.B.viaParent === S.B.handle, counts: CMP && CMP.counts, files: S.B.result && S.B.result.files.length, log: document.getElementById('log').textContent }));
  check(st.replaced, 'B взята через A (дескриптор заменён)');
  check(st.log.includes('B: папка лежит внутри A — читается через A (Повідомлення/Пакет №1)'), 'в журнале: «читается через A»');
  check(st.files === 2, 'B прочитана: 2 файла (корень + PDF_DXF)');
  check(st.counts && st.counts.same === 2 && st.counts.new === 0, 'сравнение сразу после выбора корректно: ' + JSON.stringify(st.counts));
  check((await p.textContent('#side-B [data-f="where"]')).startsWith('Лежит внутри A: Повідомлення/Пакет №1'), 'под B: место показано');
  await p.click('#btnCompare'); await p.waitForTimeout(800);
  check((await p.evaluate(() => CMP.counts.same)) === 2, 'повторное сравнение — то же');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs : ''));
  await b.close(); console.log(fails ? 'ИТОГ: ошибок ' + fails : 'ИТОГ: все проверки пройдены'); process.exit(fails ? 1 : 0);
})();
