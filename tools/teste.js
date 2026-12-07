const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
const el = () => new Proxy(function () {}, {
    get: (t, k) => k === 'classList' ? { toggle() {}, add() {}, remove() {} } : k === 'style' ? { setProperty() {} }
        : (k === 'addEventListener' || k === 'appendChild' || k === 'prepend') ? () => {} : k === 'dataset' ? {} : undefined,
    set: () => true, apply: () => undefined,
});
const size = process.argv[2] || '4';
const g = {
    document: { getElementById: el, createElement: el },
    location: { search: '?s=' + size + '&t=30', origin: '', pathname: '' },
    history: { replaceState() {} }, navigator: {}, URLSearchParams,
    fetch: async () => ({ ok: true, text: async () => fs.readFileSync(path.join(__dirname, '..', 'palavras.txt'), 'utf8') }),
    setTimeout: () => {}, localStorage: { getItem() {}, setItem() {} },
};
const f = new Function(...Object.keys(g), src + `;return {run: async () => { await loadDictionary();
  return { acento: [disp('ACO'), disp('CEU'), disp('CASA'), disp('CAFE')], tem: ['ARO','OCO','ORE','PAS','ECO'].map(w => dict.has(w)),
           board: board.join(''), possiveis: solve().size,
           dist: (() => { const ns = [], ls = []; for (let a = 0; a < 60; a++) { const q = quality(generateBoard('X' + a, 0)); ns.push(q.n); ls.push(q.long); }
             ns.sort((x, y) => x - y); ls.sort((x, y) => x - y); return { n: [ns[0], ns[15], ns[30], ns[45], ns[59]], long: [ls[0], ls[15], ls[30], ls[45], ls[59]] }; })(),
           ms: (() => { const t = Date.now(); const c = []; for (let k = 0; k < 5; k++) { code = 'T' + k; const b = pickBoard(); c.push(quality(b).n); } return { avgMs: (Date.now() - t) / 5, c }; })() }; }}`);
f(...Object.values(g)).run().then((r) => console.log(JSON.stringify(r)));
