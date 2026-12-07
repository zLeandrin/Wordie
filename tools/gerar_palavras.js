// Gera palavras.txt a partir de:
//   tools/palavras_base.txt  lista base (uma palavra por linha, sem acento, minuscula)
//   tools/freq_raw.txt       frequencias em portugues ("palavra contagem"), ex.: hermitdave/FrequencyWords pt_br
//   tools/freq_en_raw.txt    idem em ingles (usado para barrar palavras estrangeiras)
//   tools/extras.txt         palavras que SEMPRE valem (opcional)
//   tools/bloqueadas.txt     palavras que NUNCA valem: nomes, siglas... (opcional)
// Uso:  node tools/gerar_palavras.js
// Saida: palavras.txt  -> uma palavra por linha, sem acento. Se existe forma acentuada
//        comum, vem depois de um TAB (ex.: "aco<TAB>aço"), usada para o feedback no jogo.
//
// Alem da lista base, gera conjugacoes regulares de todos os verbos (-ar/-er/-ir).
// Irregulares (ser, ter, ir, fazer...) so valem nas formas que ja estao na base ou em extras.txt.
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').split(/\r?\n/);
const exists = (f) => fs.existsSync(path.join(__dirname, f));

const base = read('palavras_base.txt').filter(Boolean);
const words = new Set(base);

// ---------- conjugacao regular (sem acento) ----------
const E = {
    ar: ['o','as','a','amos','ais','am',  'ava','avas','avamos','aveis','avam',  'ei','aste','ou','astes','aram',
         'ara','aras','aramos','areis',  'e','es','emos','eis','em',  'asse','asses','assemos','asseis','assem',
         'ai','ando','ado','ada','ados','adas'],
    er: ['o','es','e','emos','eis','em',  'ia','ias','iamos','ieis','iam',  'i','este','eu','estes','eram',
         'era','eras','eramos','ereis',  'a','as','amos','ais','am',  'esse','esses','essemos','esseis','essem',
         'ei','endo','ido','ida','idos','idas'],
    ir: ['o','es','e','imos','is','em',  'ia','ias','iamos','ieis','iam',  'i','iste','iu','istes','iram',
         'ira','iras','iramos','ireis',  'a','as','amos','ais','am',  'isse','isses','issemos','isseis','issem',
         'indo','ido','ida','idos','idas'],
};
const FUT = ['ei','as','a','emos','eis','ao'];   // infinitivo + ...
const COND = ['ia','ias','iamos','ieis','iam'];  // infinitivo + ...
const FUTSUBJ = ['es','mos','des','em'];         // infinitivo + ...

function stems(stem, type, ending) {
    const out = [stem];
    if (type === 'ar' && ending[0] === 'e') {
        if (stem.endsWith('c')) out.push(stem.slice(0, -1) + 'qu');   // tocar -> toque
        if (stem.endsWith('g')) out.push(stem + 'u');                 // pagar -> pague
    }
    if (type !== 'ar' && (ending[0] === 'o' || ending[0] === 'a')) {
        if (stem.endsWith('g')) out.push(stem.slice(0, -1) + 'j');    // proteger -> proteja
        if (stem.endsWith('gu')) out.push(stem.slice(0, -2) + 'g');   // distinguir -> distinga
    }
    return out;
}

let verbs = 0;
for (const inf of base) {
    const m = inf.match(/^([a-z]{2,})(ar|er|ir)$/);
    if (!m) continue;
    const [, stem, type] = m;
    verbs++;
    for (const e of E[type]) for (const s of stems(stem, type, e)) words.add(s + e);
    for (const e of FUT) words.add(inf + e);
    for (const e of COND) words.add(inf + e);
    for (const e of FUTSUBJ) words.add(inf + e);
}

// ---------- frequencias ----------
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const freq = new Map();          // palavra sem acento -> contagem total
const variants = new Map();      // palavra sem acento -> Map(forma original -> contagem)
for (const l of read('freq_raw.txt')) {
    const [w, c] = l.split(' ');
    if (!w || !/^[a-z\u00e0-\u00fc]+$/.test(w)) continue;
    const x = norm(w), n = Number(c);
    if (!/^[a-z]+$/.test(x)) continue;
    freq.set(x, (freq.get(x) || 0) + n);
    if (!variants.has(x)) variants.set(x, new Map());
    variants.get(x).set(w, n);
}
const en = new Map();
if (exists('freq_en_raw.txt')) {
    for (const l of read('freq_en_raw.txt')) {
        const [w, c] = l.split(' ');
        if (w && /^[a-z]+$/.test(w)) en.set(w, Number(c));
    }
}
const listFile = (f) => new Set(exists(f) ? read(f).map((s) => s.trim()).filter(Boolean) : []);
const extras = listFile('extras.txt');
const blocked = listFile('bloqueadas.txt');

// limiar de frequencia por tamanho (palavras curtas sao mais ambiguas: siglas, nomes...)
const minFreq = (n) => (n <= 4 ? 400 : n === 5 ? 100 : n <= 7 ? 30 : 5);
// palavra mais comum em ingles do que em portugues sai (mais folga para palavras longas)
const okLang = (w) => (en.get(w) || 0) <= (freq.get(w) || 0) * (w.length <= 4 ? 1 : 3);
const accepted = (w) =>
    w.length >= 3 && w.length <= 16 && !blocked.has(w) &&
    (extras.has(w) || ((freq.get(w) || 0) >= minFreq(w.length) && okLang(w)));

const final = new Set([...words, ...[...extras].filter((w) => /^[a-z]{3,16}$/.test(w))]);
const out = [...final].filter(accepted).sort().map((w) => {
    // forma acentuada: so mostra se a forma mais usada tem acento e a sem acento nao e' uma alternativa real
    const v = variants.get(w);
    if (!v) return w;
    const sorted = [...v.entries()].sort((a, b) => b[1] - a[1]);
    const best = sorted[0];
    if (best[0] === w) return w;
    const plain = v.get(w) || 0;
    return plain >= best[1] * 0.2 ? w : `${w}\t${best[0]}`;
});
fs.writeFileSync(path.join(__dirname, '..', 'palavras.txt'), out.join('\n'));
console.log(`verbos: ${verbs} | palavras: ${out.length} | com acento: ${out.filter((x) => x.includes('\t')).length}`);



