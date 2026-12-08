// =====================================================================
//  Wordie — Duelo Fantasma Assíncrono (sem servidor, via URL compacta)
//  Codifica marcos de tempo/pontos e palavras em Base64URL no parâmetro ?g=
// =====================================================================

(function (global) {
    function toB64Url(str) {
        if (typeof btoa === 'function') {
            return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        }
        return Buffer.from(str, 'utf8').toString('base64url');
    }

    function fromB64Url(b64) {
        const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
        const pad = norm + '='.repeat((4 - (norm.length % 4)) % 4);
        if (typeof atob === 'function') return atob(pad);
        return Buffer.from(pad, 'base64').toString('utf8');
    }

    // Compacta marcos [[sec, pts], ...] em "sec:pts,sec:pts" e palavras em ASCII A-Z
    function encodeGhost({ score = 0, marks = [], words = [] }) {
        const cleanWords = [...new Set(words.map((w) => String(w).toUpperCase().replace(/[^A-Z]/g, '')).filter(Boolean))]
            .sort((a, b) => b.length - a.length || a.localeCompare(b))
            .slice(0, 45);
        const cleanMarks = marks
            .slice(0, 60)
            .map(([t, p]) => `${Math.max(0, Math.round(t))}:${Math.max(0, Math.round(p))}`)
            .join(',');
        const payload = [
            '1',
            String(Math.max(0, Math.round(score))),
            cleanMarks,
            cleanWords.join('.'),
        ].join('|');
        return toB64Url(payload);
    }

    function decodeGhost(raw) {
        if (!raw || typeof raw !== 'string' || raw.length > 2400) return null;
        try {
            const text = fromB64Url(raw.trim());
            const parts = text.split('|');
            if (parts.length < 4 || parts[0] !== '1') return null;
            const score = Number(parts[1]) || 0;
            const marks = parts[2]
                ? parts[2].split(',').map((pair) => {
                    const [t, p] = pair.split(':').map(Number);
                    return [t || 0, p || 0];
                }).sort((a, b) => a[0] - b[0])
                : [];
            const words = parts[3]
                ? parts[3].split('.').filter((w) => /^[A-Z]{3,}$/.test(w))
                : [];
            return { score, marks, words };
        } catch {
            return null;
        }
    }

    // Pontuação acumulada do fantasma em um dado segundo decorrido da partida
    function ghostScoreAt(ghost, elapsedSec) {
        if (!ghost || !ghost.marks || !ghost.marks.length) return 0;
        let pts = 0;
        for (let i = 0; i < ghost.marks.length; i++) {
            if (ghost.marks[i][0] <= elapsedSec) pts = ghost.marks[i][1];
            else break;
        }
        return pts;
    }

    // Comparativo estilo Boggle de mesa: palavras em comum são anuladas, exclusivas somam pontos
    function compareWords(myWords, ghostWords, scoreFn) {
        const mySet = new Set(myWords);
        const gSet = new Set(ghostWords);
        const common = [];
        const mineOnly = [];
        const ghostOnly = [];

        for (const w of mySet) {
            if (gSet.has(w)) common.push(w);
            else mineOnly.push(w);
        }
        for (const w of gSet) {
            if (!mySet.has(w)) ghostOnly.push(w);
        }
        const sortByLen = (a, b) => b.length - a.length || a.localeCompare(b);
        common.sort(sortByLen);
        mineOnly.sort(sortByLen);
        ghostOnly.sort(sortByLen);

        const pts = scoreFn || ((w) => (w.length <= 4 ? 1 : w.length === 5 ? 2 : w.length === 6 ? 3 : w.length === 7 ? 5 : 11));
        const mineUniquePts = mineOnly.reduce((s, w) => s + pts(w), 0);
        const ghostUniquePts = ghostOnly.reduce((s, w) => s + pts(w), 0);

        return { mineOnly, ghostOnly, common, mineUniquePts, ghostUniquePts };
    }

    global.WordieDuel = {
        encodeGhost,
        decodeGhost,
        ghostScoreAt,
        compareWords,
    };
})(typeof window !== 'undefined' ? window : globalThis);
