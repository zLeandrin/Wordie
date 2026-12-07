// Teste do modo Sobrevivência (sem navegador): simula acertos, erros, rodadas e crescimento da grade.
// Uso: node tools/teste_surv.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
const el = () => new Proxy(function () {}, {
    get: (t, k) => k === 'classList' ? { toggle() {}, add() {}, remove() {} }
        : k === 'style' ? { setProperty() {} }
        : (k === 'previousElementSibling' || k === 'parentElement') ? el()
        : (k === 'addEventListener' || k === 'appendChild' || k === 'prepend') ? () => {}
        : k === 'dataset' ? {} : undefined,
    set: () => true, apply: () => undefined,
});
const g = {
    document: { getElementById: el, createElement: el },
    location: { search: '?m=surv', origin: '', pathname: '' },
    history: { replaceState() {} }, navigator: {}, URLSearchParams,
    fetch: async () => ({ ok: true, text: async () => fs.readFileSync(path.join(__dirname, '..', 'palavras.txt'), 'utf8') }),
    setTimeout: () => {}, localStorage: { getItem() {}, setItem() {} },
};
const f = new Function(...Object.keys(g), src + `;return {run: async () => {
  await loadDictionary(); buildBoard(code + '~1'); endTime = Date.now() + DURATION * 1000;
  const log = [];
  const left = () => Math.round((endTime - Date.now()) / 1000);
  log.push({ inicio: left(), size: SIZE, round });
  let guard = 0;
  while (round < 8 && guard++ < 400) {
    const words = [...solve()].filter((w) => !found.has(w)).sort((a, b) => a.length - b.length);
    if (!words.length) { streak = 0; nextRound(true); continue; }
    const before = { round, size: SIZE };
    submit(words[0], []);
    if (round !== before.round) log.push({ rodada: round, size: SIZE, tempo: left(), score, streak });
    if (guard === 3) { const t = left(), s = streak; submit('XXXX', []); log.push({ erro: true, streakAntes: s, streakDepois: streak, tempoAntes: t, tempoDepois: left() }); }
  }
  return log; }}`);
f(...Object.values(g)).run().then((r) => console.log(JSON.stringify(r, null, 1)));
