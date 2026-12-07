// =====================================================================
//  Wordie — protótipo de jogo estilo Boggle
//  - Grade 4x4 gerada a partir de um CÓDIGO (seed): mesmo código = mesma grade
//  - Arrastar com dedo/mouse ou digitar a palavra
//  - Dicionário opcional: coloque um "palavras.txt" (uma palavra por linha)
// =====================================================================

const params = new URLSearchParams(location.search);
const SIZE = [4, 5, 6].includes(Number(params.get('s'))) ? Number(params.get('s')) : 4;
const DURATION = [30, 60, 90, 180].includes(Number(params.get('t'))) ? Number(params.get('t')) : 180; // segundos
const MIN_LEN = 3;

// 16 dados ajustados para o português (vogais e S/R/N/T frequentes).
// "QU" ocupa uma face só, como no Boggle original.
const d = (s) => s.split('');
const DICE = [
    d('AEIOUA'), d('AEOSRM'), d('EAINTS'), d('OARSLE'),
    d('CADEOI'), d('RSTLNA'), d('MPAOEU'), d('ESORTA'),
    d('BCDFGA'), ['QU', 'E', 'I', 'A', 'O', 'U'], d('NTREOA'), d('SAEIOC'),
    d('PLMAEO'), d('RIASEN'), d('VGHEAO'), d('DTCIOU'),
];

// ---------- RNG com seed (determinístico) ----------
function hashString(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
        h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
}
function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function randomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I pra evitar confusão
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
}
// Letras com peso (grades maiores). Peso ~ frequência no português, vogais ligeiramente reforçadas.
const WEIGHTS = {
    A: 14, E: 12, O: 10, S: 7, R: 6, I: 7, N: 5, D: 5, M: 4, U: 4, T: 5, C: 4, L: 3,
    P: 3, V: 2, G: 1.5, H: 1, F: 1, B: 1.5, Q: 0, Z: 0.5, J: 0.5, X: 0.3, QU: 0.8,
};
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
function generateWeighted(rng, n) {
    const keys = Object.keys(WEIGHTS);
    const total = keys.reduce((s, k) => s + WEIGHTS[k], 0);
    const pick = () => {
        let r = rng() * total;
        for (const k of keys) { r -= WEIGHTS[k]; if (r <= 0) return k; }
        return 'A';
    };
    for (;;) { // garante proporção razoável de vogais (35–50%)
        const b = Array.from({ length: n }, pick);
        const v = b.filter((l) => VOWELS.has(l)).length / n;
        if (v >= 0.35 && v <= 0.5) return b;
    }
}
function generateBoard(code) {
    const rng = mulberry32(hashString(code + (SIZE === 4 ? '' : '#' + SIZE)));
    if (SIZE !== 4) return generateWeighted(rng, SIZE * SIZE);
    const dice = DICE.map((x) => x.slice());
    for (let i = dice.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [dice[i], dice[j]] = [dice[j], dice[i]];
    }
    return dice.map((die) => die[Math.floor(rng() * 6)]);
}

// ---------- Utilidades ----------
const normalize = (s) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '');

function points(word) {
    const n = word.length;
    if (n <= 4) return 1;
    if (n === 5) return 2;
    if (n === 6) return 3;
    if (n === 7) return 5;
    return 11;
}
function adjacent(a, b) {
    const ra = Math.floor(a / SIZE), ca = a % SIZE;
    const rb = Math.floor(b / SIZE), cb = b % SIZE;
    return a !== b && Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1;
}
function neighbors(i) {
    const out = [];
    for (let j = 0; j < SIZE * SIZE; j++) if (adjacent(i, j)) out.push(j);
    return out;
}

// ---------- Estado ----------
let code = (params.get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
if (!code) {
    code = randomCode();
    params.set('c', code);
    history.replaceState(null, '', '?' + params.toString()); // deixa a URL compartilhável
}

const board = generateBoard(code);
const found = new Map(); // palavra -> pontos
let score = 0;
let path = [];
let dragging = false;
let running = true;
let endTime = Infinity;
let dict = null;       // Set de palavras normalizadas
let accents = new Map(); // palavra sem acento -> forma acentuada (aco -> AÇO)
const disp = (w) => (accents.get(w) || w);
let dictSorted = null; // array ordenado (para busca de prefixo no solver)

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const currentEl = $('current');
$('code').textContent = SIZE + '×' + SIZE;
boardEl.style.setProperty('--n', SIZE);
$('timer').textContent = fmt(DURATION);

const cells = board.map((letter, i) => {
    const el = document.createElement('div');
    el.className = 'cell' + (letter === 'QU' ? ' qu' : '');
    el.textContent = letter === 'QU' ? 'Qu' : letter;
    el.dataset.i = i;
    boardEl.appendChild(el);
    return el;
});

function fmt(sec) { return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
const wordFromPath = (p) => p.map((i) => board[i]).join('');

function render() {
    cells.forEach((c, i) => c.classList.toggle('sel', path.includes(i)));
    currentEl.className = 'current';
    currentEl.innerHTML = path.length ? wordFromPath(path) : '&nbsp;';
}

function flash(indices, kind, text) {
    indices.forEach((i) => cells[i].classList.add(kind));
    currentEl.className = 'current ' + kind;
    currentEl.textContent = text;
    if (navigator.vibrate && kind !== 'ok') navigator.vibrate(40);
    setTimeout(() => {
        indices.forEach((i) => cells[i].classList.remove(kind));
        if (!dragging) { currentEl.className = 'current'; currentEl.innerHTML = '&nbsp;'; }
    }, 450);
}

// ---------- Submissão ----------
function submit(word, p) {
    if (!running || !word) return;
    if (word.length < MIN_LEN) return flash(p, 'bad', 'muito curta');
    if (found.has(word)) return flash(p, 'dup', 'já foi!');
    if (dict && !dict.has(word)) return flash(p, 'bad', word + ' ✗');

    const pts = points(word);
    found.set(word, pts);
    score += pts;
    $('score').textContent = score;
    $('found-count').textContent = found.size;
    const li = document.createElement('li');
    li.innerHTML = `${disp(word)}<b>+${pts}</b>`;
    $('found-list').prepend(li);
    flash(p, 'ok', accents.has(word) ? `${disp(word)} ✓ +${pts}` : `${word} +${pts}`);
}

// ---------- Arrastar (mouse + toque, via Pointer Events) ----------
let rects = [];
function hitCell(x, y) {
    // Só considera o "miolo" de cada célula: facilita fazer diagonais sem pegar vizinhos.
    for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const rad = r.width * 0.42;
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) return i;
    }
    return null;
}

boardEl.addEventListener('pointerdown', (e) => {
    if (!running) return;
    rects = cells.map((c) => c.getBoundingClientRect());
    const i = hitCell(e.clientX, e.clientY);
    if (i === null) return;
    e.preventDefault();
    boardEl.setPointerCapture(e.pointerId);
    dragging = true;
    path = [i];
    render();
});

boardEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const i = hitCell(e.clientX, e.clientY);
    if (i === null) return;
    const last = path[path.length - 1];
    if (i === last) return;
    if (path.length > 1 && i === path[path.length - 2]) { path.pop(); render(); return; } // voltar desfaz
    if (path.includes(i) || !adjacent(last, i)) return;
    path.push(i);
    render();
});

function endDrag() {
    if (!dragging) return;
    dragging = false;
    const p = path;
    path = [];
    render();
    submit(wordFromPath(p), p);
}
boardEl.addEventListener('pointerup', endDrag);
boardEl.addEventListener('pointercancel', endDrag);

// ---------- Digitar (PC) ----------
function findPath(word) {
    // DFS: procura um caminho válido na grade que forme a palavra
    const dfs = (i, pos, used) => {
        const tile = board[i];
        if (!word.startsWith(tile, pos)) return null;
        const next = pos + tile.length;
        used.push(i);
        if (next === word.length) return used.slice();
        for (const n of neighbors(i)) {
            if (used.includes(n)) continue;
            const r = dfs(n, next, used);
            if (r) return r;
        }
        used.pop();
        return null;
    };
    for (let i = 0; i < board.length; i++) {
        const r = dfs(i, 0, []);
        if (r) return r;
    }
    return null;
}

$('type-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('type-input');
    const word = normalize(input.value);
    input.value = '';
    if (!word) return;
    const p = findPath(word);
    if (!p) return flash([], 'bad', 'não está na grade');
    submit(word, p);
});

// ---------- Timer ----------
function tick() {
    const left = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
    const t = $('timer');
    t.textContent = fmt(left);
    t.classList.toggle('warning', left <= 10);
    if (left === 0) return finish();
    setTimeout(tick, 250);
}

// ---------- Dicionário (opcional) ----------
async function loadDictionary() {
    const status = $('dict-status');
    status.textContent = 'Carregando dicionário…';
    try {
        const res = await fetch('palavras.txt');
        if (!res.ok) throw new Error();
        const text = await res.text();
        const words = [];
        for (const line of text.split(/\r?\n/)) {
            const [plain, accented] = line.split('\t');
            const w = normalize(plain);
            if (w.length < MIN_LEN) continue;
            words.push(w);
            if (accented) accents.set(w, accented.toUpperCase());
        }
        dict = new Set(words);
        dictSorted = [...dict].sort();
        status.textContent = `Dicionário ativo (${dict.size.toLocaleString('pt-BR')} palavras)`;
    } catch {
        status.textContent = 'Dicionário não carregou (abra por um servidor/GitHub Pages): qualquer palavra conta.';
    }
}

const bestKey = `wordie-best-${SIZE}-${DURATION}`;
function saveBest() {
    const best = Number(localStorage.getItem(bestKey) || 0);
    if (score > best) { localStorage.setItem(bestKey, score); return { best: score, isNew: best > 0 }; }
    return { best, isNew: false };
}

// Solver: todas as palavras do dicionário que existem na grade
function hasPrefix(prefix) {
    let lo = 0, hi = dictSorted.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (dictSorted[mid] < prefix) lo = mid + 1; else hi = mid;
    }
    return lo < dictSorted.length && dictSorted[lo].startsWith(prefix);
}
function solve() {
    const out = new Set();
    const dfs = (i, word, used) => {
        word += board[i];
        if (!hasPrefix(word)) return;
        if (word.length >= MIN_LEN && dict.has(word)) out.add(word);
        used.add(i);
        for (const n of neighbors(i)) if (!used.has(n)) dfs(n, word, used);
        used.delete(i);
    };
    for (let i = 0; i < board.length; i++) dfs(i, '', new Set());
    return out;
}

// ---------- Fim de jogo ----------
function finish() {
    running = false;
    dragging = false;
    path = [];
    render();
    $('end-score').textContent = score;

    const list = $('end-list');
    list.innerHTML = '';
    [...found.entries()]
        .sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]))
        .forEach(([w, p]) => {
            const li = document.createElement('li');
            li.innerHTML = `${disp(w)}<b>${p}</b>`;
            list.appendChild(li);
        });

    let summary = `${found.size} palavra${found.size === 1 ? '' : 's'}`;
    if (dict) {
        const all = solve();
        summary = `Você achou ${found.size} de ${all.size} possíveis`;
        const missed = [...all].filter((w) => !found.has(w)).sort((a, b) => b.length - a.length).slice(0, 12);
        if (missed.length) {
            $('end-missed').innerHTML = missed.map((w) => `<li>${disp(w)}</li>`).join('');
            $('end-missed-wrap').classList.remove('hidden');
        }
    }
    const b = saveBest();
    summary += b.isNew ? ' · 🏆 novo recorde!' : ` · recorde: ${b.best}`;
    $('end-summary').textContent = summary;
    $('end').classList.remove('hidden');
}

$('share-btn').addEventListener('click', async () => {
    const url = location.origin + location.pathname + '?c=' + code + '&s=' + SIZE + '&t=' + DURATION;
    const longest = [...found.keys()].sort((a, b) => b.length - a.length)[0];
    const text = `🔠 Wordie (${SIZE}x${SIZE}, ${fmt(DURATION)})\n${score} pontos · ${found.size} palavras` +
        (longest ? `\nMaior: ${disp(longest)}` : '') + `\nJogue a mesma grade: ${url}`;
    try {
        if (navigator.share) await navigator.share({ text });
        else { await navigator.clipboard.writeText(text); $('share-btn').textContent = 'Copiado! ✓'; }
    } catch { /* usuário cancelou */ }
});

$('again-btn').addEventListener('click', () => { location.href = 'pag2.html?s=' + SIZE + '&t=' + DURATION; });

// ---------- Start ----------
loadDictionary().then(() => {
    endTime = Date.now() + DURATION * 1000; // o relógio só começa depois do dicionário carregar
    tick();
});
