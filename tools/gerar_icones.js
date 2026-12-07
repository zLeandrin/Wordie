// Gera icons/icon.svg e PNGs (180, 192, 512 e 512 maskable) na paleta Persona 3,
// usando apenas modulos nativos do Node (zlib) com supersampling 2x.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const outDir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1b3d"/>
      <stop offset="100%" stop-color="#050b18"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="96" fill="url(#bg)"/>
  <circle cx="410" cy="102" r="130" fill="none" stroke="#00d8ff" stroke-opacity="0.16" stroke-width="6"/>
  <polygon points="108,116 428,116 396,408 76,408" fill="#135ef2"/>
  <polygon points="92,100 412,100 380,392 60,392" fill="#0f2147" stroke="#00d8ff" stroke-width="10"/>
  <polygon points="134,158 182,158 198,286 238,178 274,178 292,286 334,158 380,158 314,340 268,340 246,236 206,340 160,340" fill="#f2f7ff"/>
  <polygon points="334,158 380,158 314,340 268,340" fill="#00d8ff"/>
</svg>
`;
fs.writeFileSync(path.join(outDir, 'icon.svg'), svg);

// ---------- Rasterizador vetorial simples + encoder PNG ----------
const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();
function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td), 0);
    return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
    const raw = Buffer.alloc(h * (1 + w * 4));
    for (let y = 0; y < h; y++) {
        const row = y * (1 + w * 4);
        raw[row] = 0;
        rgba.copy(raw, row + 1, y * w * 4, (y + 1) * w * 4);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8; ihdr[9] = 6;
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', ihdr),
        chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

function inPoly(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
}
function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function nearPolyEdge(x, y, pts, halfW) {
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        if (distSeg(x, y, pts[j][0], pts[j][1], pts[i][0], pts[i][1]) <= halfW) return true;
    }
    return false;
}

const COBALT_BOX = [[108, 116], [428, 116], [396, 408], [76, 408]];
const MAIN_BOX = [[92, 100], [412, 100], [380, 392], [60, 392]];
// W em 4 traços convexos/simples para preenchimento exato
const W_STROKES = [
    [[134, 158], [182, 158], [206, 340], [160, 340]],
    [[206, 340], [160, 340], [234, 178], [272, 178]],
    [[234, 178], [272, 178], [314, 340], [268, 340]],
];
const W_CYAN = [[334, 158], [380, 158], [314, 340], [268, 340]];

function sample512(ux, uy, maskable) {
    // Transforma coordenadas para dar margem extra no ícone maskable
    let x = ux, y = uy;
    if (maskable) {
        x = (ux - 256) * 1.22 + 256;
        y = (uy - 256) * 1.22 + 256;
    }
    // Fundo gradiente meia-noite
    const t = (ux + uy) / 1024;
    let r = Math.round(11 * (1 - t) + 5 * t);
    let g = Math.round(27 * (1 - t) + 11 * t);
    let b = Math.round(61 * (1 - t) + 24 * t);

    // Arco lunar sutil
    const dc = Math.abs(Math.hypot(x - 410, y - 102) - 130);
    if (dc <= 3.5) {
        const a = 0.18;
        r = Math.round(r * (1 - a) + 0 * a);
        g = Math.round(g * (1 - a) + 216 * a);
        b = Math.round(b * (1 - a) + 255 * a);
    }

    if (inPoly(x, y, COBALT_BOX)) { r = 19; g = 94; b = 242; }
    if (inPoly(x, y, MAIN_BOX)) { r = 15; g = 33; b = 71; }
    if (nearPolyEdge(x, y, MAIN_BOX, 5)) { r = 0; g = 216; b = 255; }
    for (const s of W_STROKES) {
        if (inPoly(x, y, s)) { r = 242; g = 247; b = 255; }
    }
    if (inPoly(x, y, W_CYAN)) { r = 0; g = 216; b = 255; }
    return [r, g, b];
}

function renderIcon(size, filename, maskable = false) {
    const rgba = Buffer.alloc(size * size * 4);
    const sub = [0.25, 0.75];
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            let sr = 0, sg = 0, sb = 0;
            for (const sy of sub) {
                for (const sx of sub) {
                    const ux = ((px + sx) / size) * 512;
                    const uy = ((py + sy) / size) * 512;
                    const [r, g, b] = sample512(ux, uy, maskable);
                    sr += r; sg += g; sb += b;
                }
            }
            const o = (py * size + px) * 4;
            rgba[o] = sr >> 2;
            rgba[o + 1] = sg >> 2;
            rgba[o + 2] = sb >> 2;
            rgba[o + 3] = 255;
        }
    }
    fs.writeFileSync(path.join(outDir, filename), encodePNG(size, size, rgba));
}

renderIcon(180, 'apple-touch-icon.png', false);
renderIcon(192, 'icon-192.png', false);
renderIcon(512, 'icon-512.png', false);
renderIcon(512, 'icon-maskable-512.png', true);
console.log('Ícones gerados em icons/:', fs.readdirSync(outDir).join(', '));
