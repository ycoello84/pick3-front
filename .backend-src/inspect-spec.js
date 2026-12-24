const fs = require('fs');

// Strategy: take the clean HEAD spec (from git cat-file, correct UTF-8) and append
// the new test blocks that exist in the working copy. The working copy's mojibake
// only affects test names/strings, so we rebuild those strings in clean UTF-8.

const workPath = 'C:/Storage/Proyectos/FRONTEND/pick3-front/.backend-src/pick3/pick3.service.spec.ts';
const s = fs.readFileSync(workPath, 'utf8');

// Locate the new sections added by PLAN 2 in the working copy:
// 1) makeQueryBuilderMock helper (top-level function)
// 2) new consecutive tests (targetDraw, confidence, convergence)
// 3) new sync describe block
const markers = [{
        name: 'helper',
        start: 'function makeQueryBuilderMock(',
        end: null
    },
    {
        name: 'targetDraw test',
        start: "it('debe filtrar el desenlace",
        end: null
    },
    {
        name: 'sync describe',
        start: "describe('syncFromExternalApi'",
        end: null
    },
];
for (const m of markers) {
    const i = s.indexOf(m.start);
    console.log(m.name, 'found at', i);
}

// Extract from the sync describe start to the end of its block (last describe in file)
const syncStart = s.indexOf("  describe('syncFromExternalApi'");
console.log('sync block starts at char', syncStart, 'of', s.length);
