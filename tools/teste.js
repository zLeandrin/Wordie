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
           board: board.join(''), possiveis: solve().size }; }}`);
f(...Object.values(g)).run().then((r) => console.log(JSON.stringify(r)));
