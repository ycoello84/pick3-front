const fs = require('fs');

function demojibake(s) {
  // repeatedly interpret latin1->utf8 until stable or broken
  let cur = s;
  let best = s;
  for (let i = 0; i < 5; i++) {
    let next;
    try {
      next = Buffer.from(Buffer.from(cur, 'latin1')).toString('utf8');
    } catch (e) { break; }
    if (next === cur) break;
    // sanity: replacement char count should not grow
    const badCur = (cur.match(/\uFFFD/g) || []).length;
    const badNext = (next.match(/\uFFFD/g) || []).length;
    if (badNext > badCur) break;
    cur = next;
    best = next;
  }
  return best;
}

function report(name, s) {
  const nonascii = [...new Set([...s].filter((ch) => ch.codePointAt(0) > 0x7f).map((ch) => ch.codePointAt(0).toString(16)))];
  console.log(name, 'nonascii:', nonascii.join(' '), '| replacement:', (s.match(/\uFFFD/g) || []).length);
}

// 1) Working copy of the spec (has the new tests + broken encoding)
const specWork = 'C:/Storage/Proyectos/FRONTEND/pick3-front/.backend-src/pick3/pick3.service.spec.ts';
let s = fs.readFileSync(specWork, 'utf8');
s = s.replace(/^\uFEFF/, '');
report('spec BEFORE', s);
const fixed = demojibake(s);
report('spec AFTER', fixed);
fs.writeFileSync(specWork, fixed, 'utf8');

// 2) Backend service file: verify encoding is fine now
const svc = 'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/pick3/pick3.service.ts';
report('service', fs.readFileSync(svc, 'utf8'));

// 3) Check backend HEAD versions of untouched files for reference
const ctrl = 'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/pick3/pick3.controller.ts';
report('controller', fs.readFileSync(ctrl, 'utf8'));
const ctrlSpec = 'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/pick3/pick3.controller.spec.ts';
report('controller.spec', fs.readFileSync(ctrlSpec, 'utf8'));
const main = 'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/main.ts';
report('main.ts', fs.readFileSync(main, 'utf8'));