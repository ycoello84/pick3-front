const fs = require('fs');
const f = 'C:/Storage/Proyectos/FRONTEND/pick3-front/.backend-src/pick3/pick3.service.spec.ts';
let s = fs.readFileSync(f, 'utf8');
s = s.split('\u0C3\u0BA').join('\u0FA'); // Ãš -> Ú
fs.writeFileSync(f, s, 'utf8');
console.log('mojibake gone:', !s.includes('\u0C3'));
const i = s.indexOf('diaAcc');
const j = s.indexOf('diaAcc', i + 1);
console.log(JSON.stringify(s.substr(j - 3, 20)));
