// =====================================================================
//  Wordie — jogo solo estilo Boggle (visual minimalista inspirado em P3)
//  - Grades 4x4, 5x5 e 6x6 com mínimo garantido de palavras
//  - Seleção por arraste (dedo ou mouse) com trilha vetorial
// =====================================================================

const params = new URLSearchParams(location.search);
const Stats = typeof WordieStats !== 'undefined' ? WordieStats : null;
const SURVIVAL = params.get('m') === 'surv';
const DAILY = !SURVIVAL && params.get('m') === 'daily';
const DAILY_DATE = DAILY
    ? (/^\d{4}-\d{2}-\d{2}$/.test(params.get('d') || '') ? params.get('d') : (Stats ? Stats.todayKey() : ''))
    : '';
const dailyWasDone = DAILY && Stats ? Boolean(Stats.getDailyResult(DAILY_DATE)) : false;
let SIZE = SURVIVAL ? 4 : DAILY ? (Stats ? Stats.DAILY_SIZE : 4) : ([4, 5, 6].includes(Number(params.get('s'))) ? Number(params.get('s')) : 4);
const DURATION = SURVIVAL ? 30 : DAILY ? (Stats ? Stats.DAILY_DURATION : 180) : ([30, 60, 90, 180].includes(Number(params.get('t'))) ? Number(params.get('t')) : 180); // segundos
const MIN_LEN = 3;

// ---- Sobrevivência ----
const SURV_CAP = 90;            // tempo máximo acumulável (s)
const ROUND_BONUS = 5;          // segundos por rodada completa
const timeBonus = (len) => (len <= 4 ? 2 : len === 5 ? 4 : len === 6 ? 6 : 10);
const streakMult = (s) => (s >= 6 ? 2 : s >= 3 ? 1.5 : 1);
const roundSize = (r) => (r <= 3 ? 4 : r <= 6 ? 5 : 6);          // 4x4 → 5x5 → 6x6
const roundTarget = (r) => 5 + (roundSize(r) - 4);                // meta de palavras da rodada
const roundDecay = (r) => Math.max(0.5, 1 - 0.05 * (r - 1));      // bônus encolhe a cada rodada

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
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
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
function generateBoard(code, attempt = 0) {
    const rng = mulberry32(hashString(code + (SIZE === 4 ? '' : '#' + SIZE) + (attempt ? '@' + attempt : '')));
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

// ---------- Áudio minimalista (Web Audio API, sem arquivos externos) ----------
let audioCtx = null;
let muted = localStorage.getItem('wordie-mute') === '1';
function tone(freq, dur = 0.05, type = 'triangle', gain = 0.05, delay = 0) {
    if (muted) return;
    const Ctx = typeof AudioContext !== 'undefined' ? AudioContext
        : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);
    if (!Ctx) return;
    try {
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const t0 = audioCtx.currentTime + delay;
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(gain, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g);
        g.connect(audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + dur);
    } catch { /* ignora bloqueio de autoplay */ }
}
const sfx = {
    step: (n) => tone(480 + Math.min(n, 10) * 55, 0.045, 'triangle', 0.045),
    undo: () => tone(390, 0.04, 'sine', 0.04),
    ok: () => { tone(660, 0.08, 'triangle', 0.06); tone(990, 0.13, 'triangle', 0.06, 0.055); },
    bad: () => tone(195, 0.09, 'sawtooth', 0.03),
    tick: (sec) => tone(sec === 1 ? 880 : 620, 0.055, 'sine', 0.045),
    end: () => { tone(520, 0.09, 'triangle', 0.055); tone(390, 0.16, 'triangle', 0.05, 0.08); },
};

// ---------- Estado ----------
let code = DAILY
    ? (Stats ? Stats.dailySeed(DAILY_DATE) : 'DAILY')
    : (params.get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
if (!code) {
    code = randomCode();
    params.set('c', code);
    history.replaceState(null, '', '?' + params.toString());
}

let board = [];
let found = new Map(); // palavras da rodada atual -> pontos
const allWords = [];   // todas as palavras da partida [palavra, pontos]
let score = 0;
let round = 1;
let streak = 0;
let roundCount = 0;
let path = [];
let rects = [];
let dragging = false;
let running = true;
let endTime = Infinity;
let dict = null;         // Set de palavras normalizadas
let accents = new Map(); // palavra sem acento -> forma acentuada (ACO -> AÇO)
const disp = (w) => (accents.get(w) || w);
let dictSorted = null;   // array ordenado (para busca de prefixo no solver)
let lastTickSec = null;  // evita repetir tique no mesmo segundo (5s -> 1s)
let lastRank = 'C';
let lastDailyResult = null;

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const currentEl = $('current');
const trailLine = $('trail-line');
const soundBtn = $('sound-btn');

function fmt(sec) { return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }

$('code').textContent = SIZE + '×' + SIZE;
boardEl.style.setProperty('--n', SIZE);
$('timer').textContent = fmt(DURATION);

const survBar = $('survival-bar');
if (SURVIVAL) {
    survBar.classList.remove('hidden');
    $('code').previousElementSibling.textContent = 'Rodada';
    $('words-title').textContent = 'Palavras da rodada';
    $('end-tag').textContent = 'SOBREVIVÊNCIA';
} else if (DAILY) {
    $('code').previousElementSibling.textContent = 'Diário';
    $('end-tag').textContent = dailyWasDone ? 'DIÁRIO · TREINO' : 'DESAFIO DO DIA';
    if ($('again-btn')) $('again-btn').textContent = 'Jogar treino';
}

// Confirmação ao sair da partida pelo ✕
const exitBtn = $('exit-btn');
const exitDialog = $('exit-dialog');
const exitCancel = $('exit-cancel');
if (exitBtn) {
    exitBtn.addEventListener('click', (e) => {
        if (!running || endTime === Infinity) return;
        e.preventDefault();
        if (exitDialog && typeof exitDialog.showModal === 'function') {
            if (boardEl.parentElement) boardEl.parentElement.classList.add('board-blur');
            exitDialog.showModal();
        } else if (typeof confirm === 'function' && confirm('Encerrar a partida atual?')) {
            location.href = 'index.html';
        }
    });
}
if (exitDialog) {
    exitDialog.addEventListener('close', () => {
        if (boardEl.parentElement) boardEl.parentElement.classList.remove('board-blur');
    });
}
if (exitCancel) {
    exitCancel.addEventListener('click', () => exitDialog && exitDialog.close());
}

function updateHud() {
    $('code').textContent = SURVIVAL ? `${round} · ${SIZE}×${SIZE}` : `${SIZE}×${SIZE}`;
    if (!SURVIVAL) return;
    const target = roundTarget(round);
    $('progress-fill').style.width = Math.min(100, (roundCount / target) * 100) + '%';
    const st = $('streak');
    const m = streakMult(streak);
    st.textContent = `SEQ ×${m === 1 ? 1 : String(m).replace('.', ',')}${streak ? ' · ' + streak : ''}`;
    st.classList.toggle('hot', m === 1.5);
    st.classList.toggle('fire', m === 2);
}
updateHud();

function showGain(text) {
    const g = $('gain');
    g.textContent = text;
    g.classList.remove('show');
    void g.offsetWidth; // reinicia a animação
    g.classList.add('show');
}

if (soundBtn) {
    soundBtn.classList.toggle('muted', muted);
    soundBtn.addEventListener('click', () => {
        muted = !muted;
        localStorage.setItem('wordie-mute', muted ? '1' : '0');
        soundBtn.classList.toggle('muted', muted);
        if (!muted) sfx.step(2);
    });
}

let cells = [];
function buildBoard(seedCode = code) {
    board = pickBoard(seedCode);
    boardEl.style.setProperty('--n', SIZE);
    boardEl.innerHTML = '';
    cells = board.map((letter, i) => {
        const el = document.createElement('div');
        el.className = 'cell' + (letter === 'QU' ? ' qu' : '');
        el.style.setProperty('--i', i);
        el.textContent = letter === 'QU' ? 'Qu' : letter;
        el.dataset.i = i;
        boardEl.appendChild(el);
        return el;
    });
}

const wordFromPath = (p) => p.map((i) => board[i]).join('');

function updateTrail() {
    if (!trailLine || typeof trailLine.setAttribute !== 'function') return;
    if (path.length < 2 || !rects.length) {
        trailLine.setAttribute('points', '');
        return;
    }
    const br = boardEl.getBoundingClientRect();
    const pts = path.map((i) => {
        const r = rects[i];
        return `${(r.left - br.left + r.width / 2).toFixed(1)},${(r.top - br.top + r.height / 2).toFixed(1)}`;
    }).join(' ');
    trailLine.setAttribute('points', pts);
}

function render() {
    const head = path.length ? path[path.length - 1] : -1;
    cells.forEach((c, i) => {
        c.classList.toggle('sel', path.includes(i));
        c.classList.toggle('head', i === head);
    });
    updateTrail();
    currentEl.className = 'current';
    currentEl.innerHTML = path.length ? wordFromPath(path) : '&nbsp;';
}

function flash(indices, kind, text) {
    indices.forEach((i) => cells[i].classList.add(kind));
    currentEl.className = 'current ' + kind;
    currentEl.textContent = text;
    if (kind === 'ok') sfx.ok(); else sfx.bad();
    if (navigator.vibrate && kind !== 'ok') navigator.vibrate(35);
    setTimeout(() => {
        indices.forEach((i) => cells[i].classList.remove(kind));
        if (!dragging) { currentEl.className = 'current'; currentEl.innerHTML = '&nbsp;'; }
    }, 450);
}

// ---------- Submissão ----------
function fail(p, kind, text) {
    if (streak) { streak = 0; updateHud(); }  // erro só quebra a sequência (sem perder tempo)
    flash(p, kind, text);
}
function submit(word, p) {
    if (!running || !word) return;
    if (word.length < MIN_LEN) return fail(p, 'bad', 'muito curta');
    if (found.has(word)) return fail(p, 'dup', 'já foi!');
    if (dict && !dict.has(word)) return fail(p, 'bad', word + ' ✗');

    const pts = points(word);
    found.set(word, pts);
    allWords.push([word, pts]);
    score += pts;
    streak++;
    roundCount++;
    $('score').textContent = score;
    $('found-count').textContent = found.size;
    const li = document.createElement('li');
    li.innerHTML = `${disp(word)}<b>+${pts}</b>`;
    $('found-list').prepend(li);
    flash(p, 'ok', accents.has(word) ? `${disp(word)} ✓ +${pts}` : `${word} +${pts}`);

    if (SURVIVAL) {
        const gain = Math.round(timeBonus(word.length) * streakMult(streak) * roundDecay(round));
        addTime(gain);
        showGain(`+${gain}s`);
        if (roundCount >= roundTarget(round)) nextRound();
    }
    updateHud();
}

// ---------- Sobrevivência: tempo e rodadas ----------
function addTime(sec) {
    endTime = Math.min(endTime + sec * 1000, Date.now() + SURV_CAP * 1000);
}
function nextRound(skipped = false) {
    round++;
    roundCount = 0;
    found = new Map();
    $('found-list').innerHTML = '';
    $('found-count').textContent = '0';
    SIZE = roundSize(round);
    if (!skipped) { addTime(ROUND_BONUS); }
    path = [];
    dragging = false;
    buildBoard(`${code}~${round}`);
    render();
    updateHud();
    const wrap = boardEl.parentElement;
    wrap.classList.remove('round-change');
    void wrap.offsetWidth;
    wrap.classList.add('round-change');
    sfx.ok();
    setTimeout(() => {
        currentEl.className = 'current ok';
        currentEl.textContent = `RODADA ${round} · ${SIZE}×${SIZE}`;
        setTimeout(() => { if (!dragging) { currentEl.className = 'current'; currentEl.innerHTML = '&nbsp;'; } }, 1100);
    }, 480);
    if (!skipped) showGain(`+${ROUND_BONUS}s rodada!`);
}
if (SURVIVAL) {
    $('skip-btn').addEventListener('click', () => {
        if (!running) return;
        streak = 0;      // pular só quebra a sequência
        nextRound(true);
    });
}

// ---------- Arrastar (mouse + toque, via Pointer Events) ----------
function hitCell(x, y, radiusFactor = 0.40) {
    // Raio menor durante o movimento facilita diagonais sem esbarrar nos vizinhos.
    for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const rad = r.width * radiusFactor;
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) return i;
    }
    return null;
}

boardEl.addEventListener('pointerdown', (e) => {
    if (!running) return;
    rects = cells.map((c) => c.getBoundingClientRect());
    const i = hitCell(e.clientX, e.clientY, 0.48);
    if (i === null) return;
    e.preventDefault();
    boardEl.setPointerCapture(e.pointerId);
    dragging = true;
    path = [i];
    sfx.step(1);
    render();
});

boardEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const i = hitCell(e.clientX, e.clientY, 0.40);
    if (i === null) return;
    const last = path[path.length - 1];
    if (i === last) return;
    if (path.length > 1 && i === path[path.length - 2]) {
        path.pop();
        sfx.undo();
        render();
        return;
    }
    if (path.includes(i) || !adjacent(last, i)) return;
    path.push(i);
    sfx.step(path.length);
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

// ---------- Timer ----------
function tick() {
    const left = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
    const t = $('timer');
    t.textContent = fmt(left);
    t.classList.toggle('warning', left <= 10);
    if (left <= 5 && left >= 1 && left !== lastTickSec) {
        lastTickSec = left;
        sfx.tick(left);
    } else if (left > 5) {
        lastTickSec = null;
    }
    if (left === 0) { sfx.end(); return finish(); }
    setTimeout(tick, 250);
}

// ---------- Dicionário ----------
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
        status.textContent = `${dict.size.toLocaleString('pt-BR')} palavras ativas`;
    } catch {
        status.textContent = 'Dicionário offline (abra via servidor local ou GitHub Pages)';
    }
}

const bestKey = SURVIVAL ? 'wordie-best-surv' : `wordie-best-${SIZE}-${DURATION}`;
function saveBest() {
    const best = Number(localStorage.getItem(bestKey) || 0);
    if (SURVIVAL) {
        const bestRound = Number(localStorage.getItem('wordie-best-surv-round') || 0);
        if (round > bestRound) localStorage.setItem('wordie-best-surv-round', round);
    }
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
function solve(b = board) {
    const out = new Set();
    const dfs = (i, word, used) => {
        word += b[i];
        if (!hasPrefix(word)) return;
        if (word.length >= MIN_LEN && dict.has(word)) out.add(word);
        used.add(i);
        for (const n of neighbors(i)) if (!used.has(n)) dfs(n, word, used);
        used.delete(i);
    };
    for (let i = 0; i < b.length; i++) dfs(i, '', new Set());
    return out;
}

// ---------- Grade com mínimo garantido ----------
const minWords = () => ({ 4: 100, 5: 220, 6: 350 }[SIZE]);
const minLong = () => ({ 4: 25, 5: 80, 6: 130 }[SIZE]); // palavras com 5+ letras
const MAX_ATTEMPTS = 300;
function quality(b) {
    const all = solve(b);
    let long = 0;
    for (const w of all) if (w.length >= 5) long++;
    return { n: all.size, long };
}
function pickBoard(seedCode = code) {
    let best = null, bestScore = -1;
    const MIN_WORDS = minWords(), MIN_LONG = minLong();
    for (let a = 0; a < MAX_ATTEMPTS; a++) {
        const b = generateBoard(seedCode, a);
        if (!dict) return b;
        const q = quality(b);
        if (q.n >= MIN_WORDS && q.long >= MIN_LONG) return b;
        const s = Math.min(q.n / MIN_WORDS, 1) + Math.min(q.long / MIN_LONG, 1);
        if (s > bestScore) { bestScore = s; best = b; }
    }
    return best;
}

// ---------- Fim de jogo ----------
function finish() {
    running = false;
    dragging = false;
    path = [];
    if (exitDialog && exitDialog.open) exitDialog.close();
    render();
    $('end-score').textContent = score;

    const list = $('end-list');
    list.innerHTML = '';
    [...allWords]
        .sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]))
        .forEach(([w, p]) => {
            const li = document.createElement('li');
            li.innerHTML = `${disp(w)}<b>${p}</b>`;
            list.appendChild(li);
        });

    const all = dict ? solve() : null;
    let maxPts = 0;
    if (all) for (const w of all) maxPts += points(w);

    const mode = SURVIVAL ? 'surv' : (DAILY ? 'daily' : 'classic');
    lastRank = Stats
        ? Stats.computeRank({ mode, score, round, maxPts, duration: DURATION })
        : 'C';
    const rankEl = $('end-rank');
    if (rankEl) {
        rankEl.textContent = lastRank;
        rankEl.className = 'rank-badge rank-' + lastRank;
    }

    let summary = `${allWords.length} palavra${allWords.length === 1 ? '' : 's'}`;
    if (SURVIVAL) {
        summary = `Rodada ${round} · ${allWords.length} palavra${allWords.length === 1 ? '' : 's'}`;
    } else if (all) {
        summary = `Você achou ${found.size} de ${all.size} possíveis`;
    }

    if (all) {
        const missed = [...all].filter((w) => !found.has(w)).sort((a, b) => b.length - a.length).slice(0, 12);
        if (missed.length) {
            $('end-missed').innerHTML = missed.map((w) => `<li>${disp(w)}</li>`).join('');
            $('end-missed-wrap').classList.remove('hidden');
        }
    }

    const wordsOnly = allWords.map((x) => x[0]);
    const rec = Stats
        ? Stats.recordMatch({
            mode,
            score,
            round,
            rank: lastRank,
            words: wordsOnly,
            displayWords: wordsOnly.map(disp),
            dictSize: dict ? dict.size : 0,
            dailyDate: DAILY_DATE,
        })
        : null;

    if (DAILY && rec) {
        lastDailyResult = rec.dailyOfficial;
        const streakNow = Stats.getActiveDailyStreak(rec.stats);
        if (rec.isFirstDaily) {
            summary += streakNow > 0 ? ` · ${streakNow}d seguidos` : '';
        } else if (rec.dailyOfficial) {
            summary += ` · oficial: ${rec.dailyOfficial.score} pts (Rank ${rec.dailyOfficial.rank})`;
        }
    } else {
        const b = saveBest();
        summary += b.isNew ? ' · novo recorde!' : ` · recorde: ${b.best}`;
    }
    $('end-summary').textContent = summary;
    $('end').classList.remove('hidden');
}

$('share-btn').addEventListener('click', async () => {
    const baseUrl = location.origin + location.pathname;
    const url = DAILY
        ? `${baseUrl}?m=daily&d=${DAILY_DATE}`
        : `${baseUrl}?c=${code}&s=${SIZE}&t=${DURATION}`;
    const longest = allWords.map((x) => x[0]).sort((a, b) => b.length - a.length)[0];
    let text;
    if (DAILY && Stats && lastDailyResult) {
        text = Stats.formatDailyShare(lastDailyResult, Stats.getActiveDailyStreak(), url);
    } else if (SURVIVAL) {
        text = `Wordie Sobrevivência · Rank ${lastRank}\n${score} pts · rodada ${round} · ${allWords.length} palavras` +
            (longest ? `\nMaior: ${disp(longest)}` : '') + `\n${baseUrl.replace('pag2.html', '')}`;
    } else {
        text = `Wordie (${SIZE}x${SIZE}, ${fmt(DURATION)}) · Rank ${lastRank}\n${score} pts · ${found.size} palavras` +
            (longest ? `\nMaior: ${disp(longest)}` : '') + `\n${url}`;
    }
    try {
        if (navigator.share) await navigator.share({ text });
        else { await navigator.clipboard.writeText(text); $('share-btn').textContent = 'Copiado! ✓'; }
    } catch { /* usuário cancelou */ }
});

$('again-btn').addEventListener('click', () => {
    if (DAILY) location.href = 'pag2.html?m=daily';
    else location.href = 'pag2.html?' + (SURVIVAL ? 'm=surv' : 's=' + SIZE + '&t=' + DURATION);
});

// ---------- Start ----------
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
}
loadDictionary().then(() => {
    buildBoard(SURVIVAL ? `${code}~1` : code);
    endTime = Date.now() + DURATION * 1000;
    tick();
});
