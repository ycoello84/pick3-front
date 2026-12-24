const fs = require('fs');
const path = require('path');

const root = 'C:/Storage/Proyectos/BACKEND/Pick3/pick3-nest/src';
const map = [
  ['Ã©', 'é'], ['Ã¨', 'è'], ['Ã­', 'í'], ['Ã³', 'ó'], ['Ãº', 'ú'], ['Ã¡', 'á'],
  ['Ã‰', 'É'], ['Ã“', 'Ó'], ['Ãš', 'Ú'], ['Ã', 'Á'], ['Ã‚Â', ''], ['Ãƒâ€', ''],
  ['Â¿', '¿'], ['Â»', '»'], ['Â°', '°'], ['âž”', '➔'], ['âœ"', '✓'],
];

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.ts')) {
      let c = fs.readFileSync(p, 'utf8');
      let prev = c;
      for (let i = 0; i < 5; i++) {
        for (const [bad, good] of map) prev = prev.split(bad).join(good);
        // remove leftover BOM-looking chars
      }
      prev = prev.replace(/^[\u00EF\u00BB\u00BF\u00C2\u00C3\u00AF]+(?=import)/, '');
      if (prev.startsWith('\u00BFimport')) prev = prev.slice(1);
      if (prev.startsWith('\uFFFDimport')) prev = 'import' + prev.slice(7);
      if (prev !== c) {
        fs.writeFileSync(p, prev, 'utf8');
        console.log('fixed', p);
      }
    }
  }
}
walk(root);