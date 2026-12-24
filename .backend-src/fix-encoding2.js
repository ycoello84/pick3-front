const fs = require('fs');
const files = [
  'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/pick3/pick3.service.spec.ts',
  'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/pick3/pick3.service.ts',
  'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/pick3/pick3.controller.ts',
  'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/pick3/pick3.controller.spec.ts',
  'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/main.ts',
  'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src/pick3/interface/sync-status.interface.ts',
];
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  let out = Buffer.from(s, 'utf8');
  // iteratively de-mojibake until stable
  for (let i = 0; i < 5; i++) {
    const dec = Buffer.from(out).toString('utf8');
    const enc = Buffer.from(dec, 'utf8');
    // try interpreting current bytes as latin1 -> if it contains C3/C2 sequences, re-encode as utf8
    const asLatin = Buffer.from(dec, 'latin1');
    const round = Buffer.from(asLatin.toString('utf8'), 'utf8');
    if (round.length === 0) break;
    if (Buffer.compare(round, Buffer.from(dec, 'utf8')) === 0) break;
    // only accept if the latin interpretation looks like valid utf8 mojibake repair
    let candidate;
    try {
      candidate = Buffer.from(dec, 'latin1').toString('utf8');
    } catch (e) { break; }
    if (candidate === dec) break;
    out = Buffer.from(candidate, 'utf8');
  }
  if (out.toString('utf8') !== s) {
    fs.writeFileSync(f, out.toString('utf8'), 'utf8');
    console.log('rewritten', f);
  } else {
    console.log('unchanged ', f);
  }
}