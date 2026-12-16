// =====================================================================
//  Wordie — Metagame local (Estatísticas, Vocabulário e Desafio do Dia)
//  Compartilhado entre index.html e pag2.html via window.WordieStats
// =====================================================================

(function (global) {
    const STATS_KEY = 'wordie-stats';
    const VOCAB_KEY = 'wordie-vocab';
    const DAILY_PREFIX = 'wordie-daily-';

    const DAILY_SIZE = 4;
    const DAILY_DURATION = 180; // 3 minutos fixos para todos no Desafio do Dia

    function formatDateKey(date) {
        const pad = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function todayKey() {
        return formatDateKey(new Date());
    }

    function yesterdayKey(fromKey) {
        const d = fromKey ? new Date(fromKey + 'T12:00:00') : new Date();
        d.setDate(d.getDate() - 1);
        return formatDateKey(d);
    }

    function formatDateBR(dateKey) {
        const [y, m, d] = dateKey.split('-');
        return `${d}/${m}/${y}`;
    }

    function dailySeed(dateKey = todayKey()) {
        return 'D' + dateKey.replace(/-/g, '');
    }

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch {
            return fallback;
        }
    }

    function writeJSON(key, val) {
        try {
            localStorage.setItem(key, JSON.stringify(val));
        } catch { /* quota excedida ou modo privado */ }
    }

    function defaultStats() {
        return {
            games: 0,
            totalWords: 0,
            totalScore: 0,
            bestClassic: 0,
            bestSurv: 0,
            bestSurvRound: 0,
            bestChain: 0,
            bestEclipse: 0,
            bestEclipseTurn: 0,
            longestWord: '',
            longestDisplay: '',
            dailyStreak: 0,
            dailyBestStreak: 0,
            lastDailyDate: '',
            dictSize: 71824,
        };
    }

    function getStats() {
        const s = Object.assign(defaultStats(), readJSON(STATS_KEY, {}));
        // Sincroniza recorde legado de sobrevivência caso já existisse antes do tópico 7
        const legSurv = Number(localStorage.getItem('wordie-best-surv') || 0);
        const legRound = Number(localStorage.getItem('wordie-best-surv-round') || 0);
        if (legSurv > s.bestSurv) s.bestSurv = legSurv;
        if (legRound > s.bestSurvRound) s.bestSurvRound = legRound;
        return s;
    }

    function getActiveDailyStreak(stats = getStats(), today = todayKey()) {
        if (!stats.lastDailyDate || !stats.dailyStreak) return 0;
        if (stats.lastDailyDate === today || stats.lastDailyDate === yesterdayKey(today)) {
            return stats.dailyStreak;
        }
        return 0;
    }

    function getDailyResult(dateKey = todayKey()) {
        return readJSON(DAILY_PREFIX + dateKey, null);
    }

    function getVocabSet() {
        try {
            const raw = localStorage.getItem(VOCAB_KEY) || '';
            return new Set(raw ? raw.split(' ').filter(Boolean) : []);
        } catch {
            return new Set();
        }
    }

    function getVocabCount() {
        return getVocabSet().size;
    }

    function addVocabWords(words) {
        if (!words || !words.length) return getVocabCount();
        const set = getVocabSet();
        const before = set.size;
        for (const w of words) if (w) set.add(w);
        if (set.size !== before) {
            try { localStorage.setItem(VOCAB_KEY, [...set].join(' ')); } catch { /* ignora */ }
        }
        return set.size;
    }

    function wordDist(words) {
        const dist = { s34: 0, s5: 0, s6: 0, s7: 0 };
        for (const w of words) {
            const n = w.length;
            if (n <= 4) dist.s34++;
            else if (n === 5) dist.s5++;
            else if (n === 6) dist.s6++;
            else dist.s7++;
        }
        return dist;
    }

    // Calcula nota estilo Persona (C / B / A / S)
    function computeRank({ mode, score, round, maxPts, duration }) {
        if (mode === 'surv') {
            if (score >= 80 || round >= 7) return 'S';
            if (score >= 45 || round >= 5) return 'A';
            if (score >= 20 || round >= 3) return 'B';
            return 'C';
        }
        if (mode === 'eclipse') {
            if (score >= 80 || round >= 20) return 'S';
            if (score >= 45 || round >= 13) return 'A';
            if (score >= 20 || round >= 7) return 'B';
            return 'C';
        }
        if (mode === 'chain') {
            if (score >= 45) return 'S';
            if (score >= 26) return 'A';
            if (score >= 12) return 'B';
            return 'C';
        }
        if (maxPts > 0) {
            const timeFactor = Math.max(0.2, Math.min(1, (duration || 180) / 180));
            const pct = score / (maxPts * timeFactor);
            if (pct >= 0.30) return 'S';
            if (pct >= 0.18) return 'A';
            if (pct >= 0.09) return 'B';
            return 'C';
        }
        if (score >= 50) return 'S';
        if (score >= 28) return 'A';
        if (score >= 12) return 'B';
        return 'C';
    }

    function recordMatch({ mode, score, round = 1, rank = 'C', words = [], displayWords = [], dictSize = 0, dailyDate = '' }) {
        const s = getStats();
        s.games += 1;
        s.totalWords += words.length;
        s.totalScore += score;
        if (dictSize > 0) s.dictSize = dictSize;

        if (mode === 'surv') {
            if (score > s.bestSurv) s.bestSurv = score;
            if (round > s.bestSurvRound) s.bestSurvRound = round;
        } else if (mode === 'chain') {
            if (score > s.bestChain) s.bestChain = score;
        } else if (mode === 'eclipse') {
            if (score > s.bestEclipse) s.bestEclipse = score;
            if (round > s.bestEclipseTurn) s.bestEclipseTurn = round;
        } else {
            if (score > s.bestClassic) s.bestClassic = score;
        }

        for (let i = 0; i < words.length; i++) {
            const w = words[i];
            if (w && w.length > s.longestWord.length) {
                s.longestWord = w;
                s.longestDisplay = displayWords[i] || w;
            }
        }

        const vocabCount = addVocabWords(words);
        let dailyOfficial = null;
        let isFirstDaily = false;

        if (mode === 'daily' && dailyDate) {
            const existing = getDailyResult(dailyDate);
            if (!existing) {
                isFirstDaily = true;
                const longestIdx = words.reduce((best, w, i) => (w.length > (words[best] || '').length ? i : best), 0);
                dailyOfficial = {
                    date: dailyDate,
                    score,
                    words: words.length,
                    rank,
                    dist: wordDist(words),
                    longestLen: words[longestIdx] ? words[longestIdx].length : 0,
                };
                writeJSON(DAILY_PREFIX + dailyDate, dailyOfficial);

                // Atualiza daily streak apenas para o desafio oficial de hoje
                if (dailyDate === todayKey()) {
                    if (s.lastDailyDate === yesterdayKey(dailyDate)) {
                        s.dailyStreak += 1;
                    } else if (s.lastDailyDate !== dailyDate) {
                        s.dailyStreak = 1;
                    }
                    s.lastDailyDate = dailyDate;
                    if (s.dailyStreak > s.dailyBestStreak) s.dailyBestStreak = s.dailyStreak;
                }
            } else {
                dailyOfficial = existing;
            }
        }

        writeJSON(STATS_KEY, s);
        return { stats: s, vocabCount, dailyOfficial, isFirstDaily };
    }

    function bar(count, emoji, maxBlocks = 8) {
        if (!count) return '·';
        const blocks = emoji.repeat(Math.min(count, maxBlocks));
        return count > maxBlocks ? `${blocks}+` : blocks;
    }

    // Texto de compartilhamento sem spoiler para o Desafio do Dia
    function formatDailyShare(result, streak, url) {
        const d = result.dist || { s34: 0, s5: 0, s6: 0, s7: 0 };
        const streakTxt = streak > 0 ? ` · ${streak}d seguidos` : '';
        return [
            `Wordie · Desafio ${formatDateBR(result.date)}`,
            `Rank ${result.rank} · ${result.score} pts · ${result.words} palavras${streakTxt}`,
            `3–4L ${bar(d.s34, '🟦')} (${d.s34})`,
            `5L   ${bar(d.s5, '🟦')} (${d.s5})`,
            `6L   ${bar(d.s6, '💎')} (${d.s6})`,
            `7+L  ${bar(d.s7, '⚡')} (${d.s7})`,
            url,
        ].join('\n');
    }

    global.WordieStats = {
        DAILY_SIZE,
        DAILY_DURATION,
        todayKey,
        yesterdayKey,
        formatDateBR,
        dailySeed,
        getStats,
        getActiveDailyStreak,
        getDailyResult,
        getVocabCount,
        computeRank,
        recordMatch,
        formatDailyShare,
    };
})(typeof window !== 'undefined' ? window : globalThis);
