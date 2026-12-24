const fs = require('fs');

const f = 'C:/Storage/Proyectos/FRONTEND/pick3-front/.backend-src/pick3/pick3.service.spec.ts';
let s = fs.readFileSync(f, 'utf8');

// The file contains UTF-8 bytes of accented chars that were decoded as latin1 then
// re-encoded to UTF-8 (double encoding). Detect via 'Ã' sequences and repair by
// latin1 round-trip, guarded against producing replacement chars.
const hasMoji = /Ã[\x80-\xBF]|\u0c3./.test(s);
console.log('has double-encoded sequences:', /Ã/.test(s));

let cur = s;
let iterations = 0;
for (let i = 0; i < 6; i++) {
    const next = Buffer.from(Buffer.from(cur, 'latin1')).toString('utf8');
    if (next === cur) break;
    cur = next;
    iterations++;
}
console.log('iterations:', iterations);
const bad = (cur.match(/\uFFFD/g) || []).length;
console.log('replacement chars:', bad);

if (bad === 0) {
    fs.writeFileSync(f, cur, 'utf8');
    console.log('written');
} else {
    console.log('ABORT: would introduce replacement chars');
}

const nonascii = [...new Set([...cur].filter((c) => c.codePointAt(0) > 0x7f).map((c) => c.codePointAt(0).toString(16)))];
console.log('nonascii now:', nonascii.join(' '));
console.log("diaAcc correct:", cur.includes("diaAcc: 'd\u0eda'"));
console.log('sync tests:', cur.includes('syncFromExternalApi'));
