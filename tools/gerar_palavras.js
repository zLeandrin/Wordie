// Gera palavras.txt a partir de:
//   tools/palavras_base.txt  lista base (uma palavra por linha, sem acento, minuscula)
//   tools/freq_raw.txt       frequencias em portugues ("palavra contagem"), ex.: hermitdave/FrequencyWords pt_br
//   tools/freq_en_raw.txt    idem em ingles (usado para barrar palavras estrangeiras)
//   tools/extras.txt         palavras que SEMPRE valem (opcional)
//   tools/bloqueadas.txt     palavras que NUNCA valem: nomes, siglas... (opcional)
//   tools/acentos.txt        acentos obrigatorios para formas cuja versao sem acento e' nome/ruido (opcional)
// Uso:  node tools/gerar_palavras.js
// Saida: palavras.txt  -> uma palavra por linha, sem acento. Se existe forma acentuada
//        comum, vem depois de um TAB (ex.: "aco<TAB>aço"), usada para o feedback no jogo.
//
// Alem da lista base, gera conjugacoes regulares (-ar/-er/-ir), verbos irregulares comuns,
// flexoes regulares de genero/adverbio (-mente) e plurais validados pelas frequencias.
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').split(/\r?\n/);
const exists = (f) => fs.existsSync(path.join(__dirname, f));
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const base = read('palavras_base.txt').filter(Boolean);
const baseSet = new Set(base);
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
    if (type === 'ar' && ending[0] === 'e') {
        if (stem.endsWith('c')) return [stem, stem.slice(0, -1) + 'qu']; // tocar -> toque; abracar -> abrace
        if (stem.endsWith('g')) return [stem + 'u'];                     // pagar -> pague
    }
    if (type !== 'ar' && (ending[0] === 'o' || ending[0] === 'a')) {
        if (stem.endsWith('g')) return [stem.slice(0, -1) + 'j'];        // proteger -> proteja
        if (stem.endsWith('gu')) return [stem.slice(0, -2) + 'g'];       // distinguir -> distinga
    }
    return [stem];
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

// ---------- verbos irregulares e radicais curtos ----------
const persInf = (inf) => [inf, inf + 'es', inf + 'mos', inf + 'em'];
const IRR_VERBS = [
    // ser
    ...persInf('ser'),
    'sou','es','somos','sao','era','eras','eramos','eram','fui','foste','foi','fomos','foram','fora','foras','foramos',
    'serei','seras','sera','seremos','sereis','serao','seria','serias','seriamos','seriam',
    'seja','sejas','sejamos','sejam','fosse','fosses','fossemos','fossem','for','fores','formos','forem','sendo','sido',
    // estar
    ...persInf('estar'),
    'estou','estas','esta','estamos','estao','estava','estavas','estavamos','estavam',
    'estive','estiveste','esteve','estivemos','estiveram','estivera',
    'estarei','estaras','estara','estaremos','estarao','estaria','estariam',
    'esteja','estejas','estejamos','estejam','estivesse','estivesses','estivessemos','estivessem',
    'estiver','estiveres','estivermos','estiverem','estando','estado',
    // ter + compostos
    ...['','man','con','ob','de','re','entre'].flatMap((p) => [
        ...persInf(p + 'ter'),
        p+'tenho',p+'tens',p+'tem',p+'temos',p+'teem',p+'tinha',p+'tinhas',p+'tinhamos',p+'tinham',
        p+'tive',p+'tiveste',p+'teve',p+'tivemos',p+'tiveram',p+'tivera',
        p+'terei',p+'teras',p+'tera',p+'teremos',p+'terao',p+'teria',p+'teriamos',p+'teriam',
        p+'tenha',p+'tenhas',p+'tenhamos',p+'tenham',p+'tivesse',p+'tivesses',p+'tivessemos',p+'tivessem',
        p+'tiver',p+'tiveres',p+'tivermos',p+'tiverem',p+'tendo',p+'tido',p+'tida',p+'tidos',p+'tidas',
    ]),
    // haver
    ...persInf('haver'),
    'hei','has','ha','havemos','hao','havia','havias','haviamos','haviam','houve','houveste','houvemos','houveram','houvera',
    'haverei','havera','haveremos','haverao','haveria','haveriam','haja','hajas','hajamos','hajam',
    'houvesse','houvessemos','houvessem','houver','houvermos','houverem','havendo','havido',
    // ir
    ...persInf('ir'),
    'vou','vais','vai','vamos','vao','ia','ias','iamos','iam','irei','iras','ira','iremos','irao',
    'iria','irias','iriamos','iriam','va','vas','indo','ido',
    // vir + compostos
    ...['','con','inter','pro','ad'].flatMap((p) => [
        ...persInf(p + 'vir'),
        p+'venho',p+'vens',p+'vem',p+'vimos',p+'veem',p+'vinha',p+'vinhas',p+'vinhamos',p+'vinham',
        p+'vim',p+'vieste',p+'veio',p+'viemos',p+'vieram',p+'viera',
        p+'virei',p+'viras',p+'vira',p+'viremos',p+'virao',p+'viria',p+'viriam',
        p+'venha',p+'venhas',p+'venhamos',p+'venham',p+'viesse',p+'viesses',p+'viessemos',p+'viessem',
        p+'vier',p+'vieres',p+'viermos',p+'vierem',p+'vindo',p+'vinda',p+'vindos',p+'vindas',
    ]),
    // fazer + compostos
    ...['','des','re','satis'].flatMap((p) => [
        ...persInf(p + 'fazer'),
        p+'faco',p+'fazes',p+'faz',p+'fazemos',p+'fazem',p+'fazia',p+'fazias',p+'faziamos',p+'faziam',
        p+'fiz',p+'fizeste',p+'fez',p+'fizemos',p+'fizeram',p+'fizera',
        p+'farei',p+'faras',p+'fara',p+'faremos',p+'farao',p+'faria',p+'farias',p+'fariamos',p+'fariam',
        p+'faca',p+'facas',p+'facamos',p+'facam',p+'fizesse',p+'fizesses',p+'fizessemos',p+'fizessem',
        p+'fizer',p+'fizeres',p+'fizermos',p+'fizerem',p+'fazendo',p+'feito',p+'feita',p+'feitos',p+'feitas',
    ]),
    // dizer + compostos
    ...['','pre','contra','ben','mal'].flatMap((p) => [
        ...persInf(p + 'dizer'),
        p+'digo',p+'dizes',p+'diz',p+'dizemos',p+'dizem',p+'dizia',p+'dizias',p+'diziamos',p+'diziam',
        p+'disse',p+'disseste',p+'dissemos',p+'disseram',p+'dissera',
        p+'direi',p+'diras',p+'dira',p+'diremos',p+'dirao',p+'diria',p+'dirias',p+'diriamos',p+'diriam',
        p+'diga',p+'digas',p+'digamos',p+'digam',p+'dissesse',p+'dissesses',p+'dissessemos',p+'dissessem',
        p+'disser',p+'disseres',p+'dissermos',p+'disserem',p+'dizendo',p+'dito',p+'dita',p+'ditos',p+'ditas',
    ]),
    // poder
    ...persInf('poder'),
    'posso','podes','pode','podemos','podem','podia','podias','podiamos','podiam',
    'pude','pudeste','pudemos','puderam','pudera','poderei','podera','poderemos','poderao',
    'poderia','poderiamos','poderiam','possa','possas','possamos','possam',
    'pudesse','pudesses','pudessemos','pudessem','puder','puderes','pudermos','puderem','podendo','podido',
    // querer, requerer
    ...persInf('querer'),
    'quero','queres','quer','queremos','querem','queria','querias','queriamos','queriam',
    'quis','quiseste','quisemos','quiseram','quisera','quererei','querera','quereremos','quererao',
    'quereria','quereriam','queira','queiras','queiramos','queiram',
    'quisesse','quisesses','quisessemos','quisessem','quiser','quiseres','quisermos','quiserem','querendo','querido',
    ...persInf('requerer'),
    'requeiro','requeres','requer','requeremos','requerem','requeria','requeri','requereu','requereram','requeira','requeiram','requerendo','requerido',
    // saber
    ...persInf('saber'),
    'sei','sabes','sabe','sabemos','sabem','sabia','sabias','sabiamos','sabiam',
    'soube','soubeste','soubemos','souberam','soubera','saberei','sabera','saberemos','saberao',
    'saberia','saberiamos','saberiam','saiba','saibas','saibamos','saibam',
    'soubesse','soubesses','soubessemos','soubessem','souber','souberes','soubermos','souberem','sabendo','sabido',
    // ver + compostos
    ...['','pre','re'].flatMap((p) => [
        ...persInf(p + 'ver'),
        p+'vejo',p+'ves',p+'ve',p+'vemos',p+'veem',p+'via',p+'vias',p+'viamos',p+'viam',
        p+'vi',p+'viste',p+'viu',p+'vimos',p+'viram',p+'vira',
        p+'verei',p+'veras',p+'vera',p+'veremos',p+'verao',p+'veria',p+'veriam',
        p+'veja',p+'vejas',p+'vejamos',p+'vejam',p+'visse',p+'visses',p+'vissemos',p+'vissem',
        p+'vir',p+'vires',p+'virmos',p+'virem',p+'vendo',p+'visto',p+'vista',p+'vistos',p+'vistas',
    ]),
    // dar
    ...persInf('dar'),
    'dou','das','da','damos','dao','dava','davas','davamos','davam','dei','deste','deu','demos','deram','dera',
    'darei','daras','dara','daremos','darao','daria','dariamos','dariam',
    'de','des','deem','desse','desses','dessemos','dessem','der','deres','dermos','derem',
    'dando','dado','dada','dados','dadas',
    // por + compostos
    ...['','pro','dis','im','com','ex','su','re','o'].flatMap((p) => [
        ...persInf(p + 'por'),
        p+'ponho',p+'poes',p+'poe',p+'pomos',p+'poem',p+'punha',p+'punhas',p+'punhamos',p+'punham',
        p+'pus',p+'puseste',p+'pos',p+'pusemos',p+'puseram',p+'pusera',
        p+'porei',p+'poras',p+'pora',p+'poremos',p+'porao',p+'poria',p+'poriam',
        p+'ponha',p+'ponhas',p+'ponhamos',p+'ponham',p+'pusesse',p+'pusesses',p+'pusessemos',p+'pusessem',
        p+'puser',p+'puseres',p+'pusermos',p+'puserem',p+'pondo',p+'posto',p+'posta',p+'postos',p+'postas',
    ]),
    // ler, crer, rir, sorrir
    ...persInf('ler'),
    'leio','les','le','lemos','leem','lia','li','leste','leu','leram','lerei','lera','leria',
    'leia','leias','leiamos','leiam','lesse','lendo','lido','lida','lidos','lidas',
    ...persInf('crer'),
    'creio','cres','cre','cremos','creem','cria','cri','creu','creram','crerei','crera','creria',
    'creia','creias','creiamos','creiam','cresse','crendo','crido',
    ...['','sor'].flatMap((p) => [
        ...persInf(p + 'rir'),
        p+'rio',p+'ris',p+'ri',p+'rimos',p+'riem',p+'ria',p+'ri',p+'riste',p+'riu',p+'riram',p+'rira',
        p+'rirei',p+'riria',p+'riamos',p+'riam',p+'risse',p+'rindo',p+'rido',
    ]),
    // trazer
    ...persInf('trazer'),
    'trago','trazes','traz','trazemos','trazem','trazia','trouxe','trouxeste','trouxemos','trouxeram',
    'trarei','traras','trara','traremos','trarao','traria','trariam',
    'traga','tragas','tragamos','tragam','trouxesse','trouxessem','trouxer','trouxerem','trazendo','trazido',
    // caber, valer, perder, pedir, medir, ouvir, odiar
    ...persInf('caber'),
    'caibo','cabes','cabe','cabemos','cabem','cabia','coube','coubemos','couberam',
    'caberei','cabera','caberia','caiba','caibam','coubesse','couber','cabendo','cabido',
    ...persInf('valer'),
    'valho','vales','vale','valemos','valem','valia','vali','valeu','valeram',
    'valerei','valera','valeria','valha','valhas','valhamos','valham','valesse','valendo','valido',
    ...persInf('perder'),
    'perco','perdes','perde','perdemos','perdem','perdia','perdi','perdeu','perderam',
    'perderei','perdera','perderia','perca','percas','percamos','percam','perdesse','perdendo','perdido','perdida','perdidos','perdidas',
    ...['','des','im','ex'].flatMap((p) => [
        ...persInf(p + 'pedir'),
        p+'peco',p+'pedes',p+'pede',p+'pedimos',p+'pedem',p+'pedia',p+'pedi',p+'pediu',p+'pediram',
        p+'pedirei',p+'pedira',p+'pediria',p+'peca',p+'pecas',p+'pecamos',p+'pecam',p+'pedisse',
        p+'pedindo',p+'pedido',p+'pedida',p+'pedidos',p+'pedidas',
    ]),
    ...persInf('medir'),
    'meco','medes','mede','medimos','medem','media','medi','mediu','mediram','meca','mecas','mecamos','mecam','medindo','medido',
    ...persInf('ouvir'),
    'ouco','ouves','ouve','ouvimos','ouvem','ouvia','ouvi','ouviu','ouviram','ouvirei','ouvira','ouviria',
    'ouca','oucas','oucamos','oucam','ouvisse','ouvindo','ouvido','ouvida','ouvidos','ouvidas',
    ...persInf('odiar'),
    'odeio','odeias','odeia','odiamos','odeiam','odiava','odiei','odiou','odiaram','odiarei','odiara','odiaria',
    'odeie','odeies','odeiem','odiasse','odiando','odiado','odiada','odiados','odiadas',
    // sair, cair, atrair..., construir/destruir, -duzir
    ...['s','c'].flatMap((p) => [
        ...persInf(p + 'air'),
        p+'aio',p+'ais',p+'ai',p+'aimos',p+'aem',p+'aia',p+'ai',p+'aiste',p+'aiu',p+'airam',
        p+'airei',p+'aira',p+'airia',p+'aia',p+'aiam',p+'aisse',p+'aindo',p+'aido',
    ]),
    ...['a','dis','con','ex','re','sub'].flatMap((p) => [
        ...persInf(p + 'trair'),
        p+'traio',p+'trais',p+'trai',p+'traimos',p+'traem',p+'traia',p+'trai',p+'traiu',p+'trairam',
        p+'trairei',p+'traia',p+'traiam',p+'traisse',p+'traindo',p+'traido',p+'traida',p+'traidos',p+'traidas',
    ]),
    ...['con','de'].flatMap((p) => [
        ...persInf(p + 'struir'),
        p+'struo',p+'strois',p+'stroi',p+'struimos',p+'stroem',p+'struia',p+'strui',p+'struiu',p+'struiram',
        p+'strua',p+'struam',p+'struindo',p+'struido',p+'struida',p+'struidos',p+'struidas',
    ]),
    ...['pro','con','tra','re','se','intro','in','de'].flatMap((p) => [
        ...persInf(p + 'duzir'),
        p+'duzo',p+'duzes',p+'duz',p+'duzimos',p+'duzem',p+'duzia',p+'duzi',p+'duziu',p+'duziram',
        p+'duzirei',p+'duza',p+'duzam',p+'duzisse',p+'duzindo',p+'duzido',p+'duzida',p+'duzidos',p+'duzidas',
    ]),
    // alternancia vocalica em -ir
    ...['','con','per','pros'].flatMap((p) => [
        ...persInf(p + 'seguir'),
        p+'sigo',p+'segues',p+'segue',p+'seguimos',p+'seguem',p+'seguia',p+'segui',p+'seguiu',p+'seguiram',
        p+'siga',p+'sigas',p+'sigamos',p+'sigam',p+'seguisse',p+'seguindo',p+'seguido',p+'seguida',
    ]),
    ...['','con','pres','res'].flatMap((p) => [
        ...persInf(p + 'sentir'),
        p+'sinto',p+'sentes',p+'sente',p+'sentimos',p+'sentem',p+'sentia',p+'senti',p+'sentiu',p+'sentiram',
        p+'sinta',p+'sintas',p+'sintamos',p+'sintam',p+'sentisse',p+'sentindo',p+'sentido',p+'sentida',
    ]),
    'minto','mentes','mente','minta','mintas','mintamos','mintam',
    'sirvo','serves','serve','sirva','sirvas','sirvamos','sirvam',
    ...['pre','re','con','di','in','trans'].flatMap((p) => [
        ...persInf(p + 'ferir'),
        p+'firo',p+'feres',p+'fere',p+'ferimos',p+'ferem',p+'feria',p+'feri',p+'feriu',p+'feriram',
        p+'fira',p+'firas',p+'firamos',p+'firam',p+'ferindo',p+'ferido',p+'ferida',
    ]),
    'firo','fira','firas','firam',
    'sugiro','sugira','sugiras','sugiram',
    ...['','in','re'].flatMap((p) => [
        ...persInf(p + 'vestir'),
        p+'visto',p+'vestes',p+'veste',p+'vestimos',p+'vestem',p+'vista',p+'vistas',p+'vistam',p+'vestindo',p+'vestido',
    ]),
    'repito','repita','repitas','repitam',
    'compito','compita','compitas','compitam',
    'divirto','divirta','divirtas','divirtam',
    'durmo','durma','durmas','durmamos','durmam',
    ...['','des','en','re'].flatMap((p) => [
        ...persInf(p + 'cobrir'),
        p+'cubro',p+'cobres',p+'cobre',p+'cobrimos',p+'cobrem',p+'cobria',p+'cobri',p+'cobriu',p+'cobriram',
        p+'cubra',p+'cubras',p+'cubramos',p+'cubram',p+'cobrisse',p+'cobrindo',
        p+'coberto',p+'coberta',p+'cobertos',p+'cobertas',
    ]),
    'subo','sobes','sobe','suba','subas','subam',
    ...['','con','as','pre','re'].flatMap((p) => [
        ...persInf(p + 'sumir'),
        p+'sumo',p+'somes',p+'some',p+'sumimos',p+'sumem',p+'suma',p+'sumas',p+'sumam',p+'sumindo',p+'sumido',
    ]),
    'fujo','foges','foge','fuja','fujas','fujam',
];
for (const w of IRR_VERBS) words.add(w);

// ---------- frequencias ----------
const freq = new Map();          // palavra sem acento -> contagem total
const variants = new Map();      // palavra sem acento -> Map(forma original -> contagem)
const ptChars = /^[a-záéíóúâêôãõç]+$/;
const modOrtho = (w) => w
    .replace(/ü/g, 'u')
    .replace(/([éó])ia(s?)$/, (_, v, s) => (v === 'é' ? 'e' : 'o') + 'ia' + s)
    .replace(/ôo(s?)$/, 'oo$1')
    .replace(/êem$/, 'eem');

for (const l of read('freq_raw.txt')) {
    const [w, c] = l.split(' ');
    if (!w || !/^[a-z\u00e0-\u00fc]+$/.test(w)) continue;
    const x = norm(w), n = Number(c);
    if (!/^[a-z]+$/.test(x)) continue;
    freq.set(x, (freq.get(x) || 0) + n);
    const cleanW = modOrtho(w);
    if (ptChars.test(cleanW)) {
        if (!variants.has(x)) variants.set(x, new Map());
        variants.get(x).set(cleanW, (variants.get(x).get(cleanW) || 0) + n);
    }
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
const accentsOverride = new Map();
for (const acc of listFile('acentos.txt')) accentsOverride.set(norm(acc), acc);

// limiar de frequencia por tamanho (palavras curtas sao mais ambiguas: siglas, nomes...)
const minFreq = (n) => (n <= 4 ? 400 : n === 5 ? 100 : n <= 7 ? 30 : 5);
// palavra mais comum em ingles do que em portugues sai (mais folga para palavras longas)
const okLang = (w) => (en.get(w) || 0) <= (freq.get(w) || 0) * (w.length <= 4 ? 1 : 3);
const acceptedBase = (w) =>
    w.length >= 3 && w.length <= 16 && !blocked.has(w) &&
    (extras.has(w) || ((freq.get(w) || 0) >= minFreq(w.length) && okLang(w)));

const pass1 = new Set([...words, ...[...extras].filter((w) => /^[a-z]{3,16}$/.test(w))].filter(acceptedBase));

// ---------- genero (-o/-a, -um/-uma, -or/-ora) e adverbios (-mente) de palavras aceitas ----------
const singularSources = new Set();
for (const w of pass1) if (baseSet.has(w) || extras.has(w)) singularSources.add(w);

for (const w of [...singularSources]) {
    const fems = [];
    if (w.endsWith('o') && !w.endsWith('ao')) fems.push(w.slice(0, -1) + 'a');
    if (w.endsWith('um')) fems.push(w + 'a');
    if (w.endsWith('or')) fems.push(w + 'a');
    for (const c of fems) {
        if (!pass1.has(c) && acceptedBase(c) && (freq.get(c) || 0) >= 100) {
            pass1.add(c);
            singularSources.add(c);
        }
    }
    const advs = [];
    if (w.endsWith('o') && !w.endsWith('ao')) advs.push(w.slice(0, -1) + 'amente');
    if (/[elrz]$/.test(w)) advs.push(w + 'mente');
    for (const c of advs) {
        if (c.length <= 16 && !blocked.has(c) && !pass1.has(c) && (freq.get(c) || 0) >= 50 && okLang(c)) {
            pass1.add(c);
        }
    }
}

// ---------- pluralizacao ----------
const INVARIABLES = new Set([
    'nao','sim','com','sem','por','para','ate','entre','onde','aqui','ali','dali','agora','ontem','hoje',
    'amanha','quase','sempre','nunca','jamais','talvez','tudo','nada','algo','alguem','ninguem','quem',
    'que','isto','isso','aquilo','mim','num','dum','mil','cada','cima','mas','nem','sob','qual','cujo',
    'lhes','nos','vos','consigo','atras','atraves','opa','eita','eca','epa','uau','ufa','alo','ola','etc',
]);
const hasAccent = (w) => {
    if (accentsOverride.has(w)) return true;
    const v = variants.get(w);
    if (!v) return false;
    const sorted = [...v.entries()].sort((a, b) => b[1] - a[1]);
    return sorted[0][0] !== w;
};
function candidatePlurals(w) {
    if (INVARIABLES.has(w)) return [];
    if (/(ou|ei|iu)$/.test(w)) return [];
    const cands = [];
    if (/[aeiou]$/.test(w) && !/ao$/.test(w)) cands.push(w + 's');
    if (/ao$/.test(w)) {
        if (/(cao|sao)$/.test(w)) {
            cands.push(w.slice(0, -2) + 'oes');
        } else {
            cands.push(w + 's');
            if (w.length > 4) {
                cands.push(w.slice(0, -2) + 'oes');
                cands.push(w.slice(0, -2) + 'aes');
            } else {
                if (w === 'cao' || w === 'pao') cands.push(w.slice(0, -2) + 'aes');
                if (w === 'nao') cands.push('noes');
            }
        }
    }
    if (/[rz]$/.test(w)) cands.push(w + 'es');
    if (/m$/.test(w)) cands.push(w.slice(0, -1) + 'ns');
    if (/al$/.test(w)) cands.push(w.slice(0, -1) + 'is');
    if (/^(mal|cal|consul)$/.test(w)) cands.push(w + 'es');
    if (/el$/.test(w)) cands.push(w.slice(0, -2) + 'eis');
    if (/ol$/.test(w)) cands.push(w.slice(0, -2) + 'ois');
    if (/ul$/.test(w)) cands.push(w.slice(0, -2) + 'uis');
    if (/il$/.test(w)) cands.push(hasAccent(w) ? w.slice(0, -2) + 'eis' : w.slice(0, -1) + 's');
    if (/s$/.test(w)) cands.push(w + 'es');
    return cands;
}

const pluralMinFreq = (n) => (n <= 4 ? 30 : n === 5 ? 25 : n <= 7 ? 15 : 5);
const okPluralLang = (w) => {
    const pf = freq.get(w) || 0;
    const ef = en.get(w) || 0;
    if (ef <= pf * (w.length <= 4 ? 1 : 3)) return true;
    return pf >= 200 && ef <= pf * 12;
};

const final = new Set(pass1);
for (const w of pass1) {
    const inSources = singularSources.has(w);
    for (const p of candidatePlurals(w)) {
        if (p.length < 3 || p.length > 16 || blocked.has(p) || final.has(p)) continue;
        if (!inSources && !baseSet.has(p)) continue;
        if ((freq.get(p) || 0) >= pluralMinFreq(p.length) && okPluralLang(p)) final.add(p);
    }
}

const out = [...final].sort().map((w) => {
    if (accentsOverride.has(w)) return `${w}\t${accentsOverride.get(w)}`;
    // forma acentuada: so mostra se a forma mais usada tem acento e a sem acento nao e' uma alternativa real
    const v = variants.get(w);
    if (!v) return w;
    const sorted = [...v.entries()].sort((a, b) => b[1] - a[1]);
    const best = sorted[0];
    if (best[0] === w) return w;
    const plain = v.get(w) || 0;
    return plain >= best[1] * 0.25 ? w : `${w}\t${best[0]}`;
});
fs.writeFileSync(path.join(__dirname, '..', 'palavras.txt'), out.join('\n'));
console.log(`verbos: ${verbs} | palavras: ${out.length} | com acento: ${out.filter((x) => x.includes('\t')).length}`);
