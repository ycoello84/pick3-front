const fs = require('fs');

const f = 'C:/Storage/Proyectos/FRONTEND/pick3-front/.backend-src/pick3/pick3.service.spec.ts';
let s = fs.readFileSync(f, 'utf8');
const nonascii = [...new Set([...s].filter((c) => c.codePointAt(0) > 0x7f).map((c) => c.codePointAt(0).toString(16)))];
console.log('before nonascii:', nonascii.join(' '));

// De-mojibake: interpret latin1 -> utf8 repeatedly while no replacement chars appear
for (let i = 0; i < 6; i++) {
    const n = Buffer.from(Buffer.from(s, 'latin1')).toString('utf8');
    if (n === s) break;
    if ((n.match(/\uFFFD/g) || []).length > 0) break;
    s = n;
}

const after = [...new Set([...s].filter((c) => c.codePointAt(0) > 0x7f).map((c) => c.codePointAt(0).toString(16)))];
console.log('after nonascii:', after.join(' '));
console.log('sync tests:', s.includes('syncFromExternalApi'));
console.log("diaAcc correct:", s.includes("diaAcc: 'd\u00eda'"));

fs.writeFileSync(f, s, 'utf8');
