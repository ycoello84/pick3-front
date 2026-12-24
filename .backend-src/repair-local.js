const fs = require('fs');

// Localized mojibake repair: for each maximal run of chars in U+080..U+0FF,
// try latin1->utf8 decode; accept only if it produces no replacement chars
// and actually changes the run.
const f = 'C:/Storage/Proyectos/FRONTEND/pick3-front/.backend-src/pick3/pick3.service.spec.ts';
const s = fs.readFileSync(f, 'utf8');

function repairRun(run) {
    try {
        const bytes = Buffer.from(run, 'latin1');
        const decoded = bytes.toString('utf8');
        if (decoded.includes('\uFFFD')) return null; // invalid utf8 sequence
        // must be shorter (multi-byte chars collapsed) and contain valid accented letters
        if (decoded.length === run.length) return null;
        return decoded;
    } catch {
        return null;
    }
}

let out = '';
let i = 0;
let repaired = 0;
while (i < s.length) {
    const ch = s[i];
    const code = ch.codePointAt(0);
    if (code >= 0x80 && code <= 0xff) {
        let j = i;
        let run = '';
        while (j < s.length && s[j].codePointAt(0) >= 0x80 && s[j].codePointAt(0) <= 0xff) {
            run += s[j];
            j++;
        }
        const fixed = repairRun(run);
        if (fixed) {
            out += fixed;
            repaired++;
        } else {
            out += run;
        }
        i = j;
    } else {
        out += ch;
        i++;
    }
}

const nonascii = [...new Set([...out].filter((c) => c.codePointAt(0) > 0x7f).map((c) => c.codePointAt(0).toString(16)))];
console.log('repaired runs:', repaired);
console.log('nonascii after:', nonascii.join(' '));
console.log("diaAcc correct:", out.includes("diaAcc: 'd\u0eda'"));
console.log("mojibake gone:", !/Ã/.test(out));
console.log('sync tests:', out.includes('syncFromExternalApi'));

fs.writeFileSync(f, out, 'utf8');
