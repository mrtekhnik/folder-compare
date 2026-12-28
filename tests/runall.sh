#!/bin/bash
# Полный прогон: набор пройден, только если код выхода 0, нет строк FAIL и есть строка ИТОГ
cd /home/claude/work; bad=0
run() { local n=$1; shift; out=$(timeout 300 node "$@" 2>&1); code=$?
  f=$(echo "$out" | grep -c '  FAIL '); ok=$(echo "$out" | grep -c '  OK '); it=$(echo "$out" | grep -c 'ИТОГ')
  if [ $code -eq 0 ] && [ $f -eq 0 ] && [ $it -gt 0 ]; then echo "PASS $n ($ok проверок)"; else echo "FAIL $n (код $code, FAIL $f, ИТОГ $it)"; echo "$out" | grep '  FAIL \|Error\|rror:' | head -5; bad=$((bad+1)); fi; }
rm -rf /tmp/swroot && mkdir -p /tmp/swroot/folder-compare && cp -r /home/claude/fc-check/* /tmp/swroot/folder-compare/ && echo '<html></html>' > /tmp/swroot/blank.html
run update update.test.js /home/claude/fc-check
run sw-cache sw-cache.test.js /tmp/swroot 8771
for t in layout flat trees folders pickbtn viaparent files two-panels phone thumbs filters newer tablefit rows actions back panel phone2 wins stage3; do run $t $t.test.js; done
echo "ИТОГО наборов с ошибками: $bad"
