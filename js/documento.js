/* v:20261224-100433 */
/* js/documento.js: o que o cliente recebe (publico), telefone, Pix, QR, PDF e imagem. Sem biblioteca, funciona offline. */
(() => { 'use strict';
const brl = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ');   // troca o espaço rígido por espaço comum
const letra = i => 'ABCDEF'[i];
const semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* ---------- Telefone para o link do WhatsApp ---------- */
const BR = /^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])(9\d{8}|[2-5]\d{7})$/;   // só DDD que existe
// devolve só dígitos com 55 na frente, ou '' se faltar o DDD / o número não existir
function foneWa(v, dddLoja = '') {
  const s = String(v || '').trim();
  let d = s.replace(/\D/g, '');
  const fora = /^\(?\+/.test(s) || (d.startsWith('00') && !BR.test(d.slice(2)));   // com "+" ou "00": o número já traz o país
  if (fora) d = d.replace(/^00/, '');
  if (fora && !d.startsWith('55')) return d.length > 7 ? d : '';   // número de fora do Brasil
  if (fora || (/^0*55/.test(d) && /^0*\d{12,13}$/.test(d) && !/^0\d{11}$/.test(d))) d = d.replace(/^0*55/, '');
  else if (/^0[1-9]\d{11,12}$/.test(d)) d = d.slice(3);   // 0, operadora, DDD e número
  d = d.replace(/^0+/, '');
  if ((d.length === 8 || d.length === 9) && dddLoja) d = dddLoja + d;
  if (d.length === 10 && /[6-9]/.test(d[2])) d = d.slice(0, 2) + '9' + d.slice(2);   // celular antigo, sem o 9
  return BR.test(d) ? '55' + d : '';
}
const foneBonito = v => { const f = foneWa(v), d = f.slice(2); return f.startsWith('55') ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : v || ''; };
// api.whatsapp.com/send e não wa.me: o redirecionamento do wa.me troca emoji por "?"
const linkZap = (fone, texto) => `https://api.whatsapp.com/send?${fone ? `phone=${fone}&` : ''}text=${encodeURIComponent(texto.toWellFormed?.() ?? texto)}`;   // meio emoji derrubaria o encodeURIComponent

/* ---------- Pix copia e cola (BR Code estático) ---------- */
const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
function crc16(s) {   // CRC-16/CCITT-FALSE: polinômio 0x1021, início 0xFFFF
  let c = 0xFFFF;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xFFFF;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
function pixCode({ chave, nome, cidade, valor, txid }) {
  const p = tlv('00', '01')
    + tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', chave))
    + tlv('52', '0000') + tlv('53', '986')
    + (valor ? tlv('54', valor.toFixed(2)) : '')
    + tlv('58', 'BR')
    + tlv('59', semAcento(nome).slice(0, 25).trim()) + tlv('60', semAcento(cidade).slice(0, 15).trim())
    + tlv('62', tlv('05', (txid || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 25) || '***'))
    + '6304';
  return p + crc16(p);
}
// lê o código de volta: serve para o app conferir o que ele mesmo gerou antes de mostrar
function pixLer(s) {
  const lerTlv = t => { const o = {}; for (let i = 0; i < t.length;) { const n = +t.slice(i + 2, i + 4); o[t.slice(i, i + 2)] = t.slice(i + 4, i + 4 + n); i += 4 + n; } return o; };
  if (crc16(s.slice(0, -4)) !== s.slice(-4)) return null;
  const o = lerTlv(s), c = lerTlv(o['26'] || '');
  return { chave: c['01'], valor: o['54'] ? +o['54'] : 0, nome: o['59'], cidade: o['60'], txid: lerTlv(o['62'] || '')['05'] };
}
const dvs = (s, pesos) => { const r = pesos.reduce((a, p, i) => a + p * (s.charCodeAt(i) - 48), 0) % 11; return r < 2 ? 0 : 11 - r; };
// normaliza e valida a chave digitada em Config; devolve '' se estiver errada
function chavePix(tipo, v) {
  const s = String(v || '').trim();
  if (tipo === 'celular') { const f = foneWa(s); return f.length === 13 ? '+' + f : ''; }
  if (tipo === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 77 ? s.toLowerCase() : '';
  if (tipo === 'aleatoria') return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s) ? s.toLowerCase() : '';
  const d = s.toUpperCase().replace(/[^0-9A-Z]/g, ''), seq = (a, b) => Array.from({ length: a - b + 1 }, (_, i) => a - i);
  if (tipo === 'cpf') return /^\d{11}$/.test(d) && !/^(\d)\1+$/.test(d) && dvs(d, seq(10, 2)) === +d[9] && dvs(d, seq(11, 2)) === +d[10] ? d : '';
  if (tipo === 'cnpj') return /^[0-9A-Z]{12}\d\d$/.test(d) && !/^(\d)\1+$/.test(d)   // aceita o CNPJ com letras (2026)
    && dvs(d, [...seq(5, 2), ...seq(9, 2)]) === +d[12] && dvs(d, [...seq(6, 2), ...seq(9, 2)]) === +d[13] ? d : '';
  return '';
}

/* ---------- QR Code: modo byte, correção M, versões 1 a 20 (até 666 caracteres) ---------- */
const QR_ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];   // correção por bloco (nível M)
const QR_BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];                  // número de blocos (nível M)
function qrMatriz(texto, mascara) {
  const dados = new TextEncoder().encode(texto);
  const bruto = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const n = (v / 7 | 0) + 2; r -= (25 * n - 10) * n - 55; if (v > 6) r -= 36; } return r >> 3; };
  let v = 1;
  const cabe = v => bruto(v) - QR_ECC[v] * QR_BLK[v];
  while (v <= 20 && 4 + (v < 10 ? 8 : 16) + dados.length * 8 > cabe(v) * 8) v++;
  if (v > 20) throw new Error('Texto longo demais para o QR');
  // 1) bits: modo, tamanho, dados, fim e preenchimento
  const bits = [], poe = (x, n) => { while (n--) bits.push(x >> n & 1); };
  poe(4, 4); poe(dados.length, v < 10 ? 8 : 16); dados.forEach(b => poe(b, 8));
  poe(0, Math.min(4, cabe(v) * 8 - bits.length)); poe(0, -bits.length & 7);
  for (let p = 0xEC; bits.length < cabe(v) * 8; p ^= 0xEC ^ 0x11) poe(p, 8);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  // 2) correção de erros (Reed-Solomon em GF(256)) e intercalação dos blocos
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) z = (z << 1 ^ (z >> 7) * 0x11D) ^ (y >> i & 1) * x; return z; };
  const nE = QR_ECC[v], nB = QR_BLK[v];
  let g = Array(nE - 1).fill(0).concat(1), raiz = 1;
  for (let i = 0; i < nE; i++) { g = g.map((c, j) => mul(c, raiz) ^ (g[j + 1] || 0)); raiz = mul(raiz, 2); }
  const curto = Math.floor(cw.length / nB), nCurtos = nB - cw.length % nB, blocos = [];
  for (let i = 0, k = 0; i < nB; i++) {
    const d = cw.slice(k, k += curto + (i >= nCurtos ? 1 : 0));
    let r = Array(nE).fill(0);
    for (const b of d) { const f = b ^ r.shift(); r.push(0); r = r.map((c, j) => c ^ mul(g[j], f)); }
    blocos.push({ d, r });
  }
  const fim = [];
  for (let i = 0; i <= curto; i++) blocos.forEach(b => { if (i < b.d.length) fim.push(b.d[i]); });
  for (let i = 0; i < nE; i++) blocos.forEach(b => fim.push(b.r[i]));
  // 3) desenho: localizadores, alinhamento, sincronismo
  const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(0)), fixo = m.map(l => l.slice());
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = c ? 1 : 0; fixo[y][x] = 1; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  if (v > 1) {
    const k = (v / 7 | 0) + 2, passo = Math.floor((v * 8 + k * 3 + 5) / (k * 4 - 4)) * 2, pos = [6];
    for (let i = 0, p = n - 7; i < k - 1; i++, p -= passo) pos.splice(1, 0, p);
    pos.forEach((cx, i) => pos.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === k - 1) || (i === k - 1 && j === 0)) return;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }));
  }
  const formato = k => {
    let r = k; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537;   // nível M = 00, então dado = máscara
    const b = (k << 10 | r) ^ 0x5412, bit = i => b >> i & 1;
    for (let i = 0; i < 6; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, 1);
  };
  formato(0);
  if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1F25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, c = i / 3 | 0; set(a, c, b >> i & 1); set(c, a, b >> i & 1); } }
  // 4) dados em zigue-zague
  let i = 0;
  for (let d = n - 1; d > 0; d -= 2) {
    if (d === 6) d = 5;
    for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) {
      const x = d - j, y = (d + 1 & 2) === 0 ? n - 1 - k : k;
      if (!fixo[y][x] && i < fim.length * 8) { m[y][x] = fim[i >> 3] >> (7 - (i & 7)) & 1; i++; }
    }
  }
  // 5) máscara: a de menor penalidade
  const regra = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => ((x / 3 | 0) + (y / 2 | 0)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const aplica = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixo[y][x] && regra[k](x, y) === 0) m[y][x] ^= 1; };
  const nota = () => {
    let p = 0, pretos = 0;
    const linhas = [...m, ...m.map((_, x) => m.map(l => l[x]))];
    for (const l of linhas) { const s = l.join(''); for (const t of s.match(/0{5,}|1{5,}/g) || []) p += t.length - 2; for (let i = 0; i + 11 <= n; i++) { const t = s.substr(i, 11); if (t === '10111010000' || t === '00001011101') p += 40; } }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { pretos += m[y][x]; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3; }
    return p + Math.floor(Math.abs(pretos * 20 - n * n * 10) / (n * n)) * 10;
  };
  let melhor = mascara;
  if (melhor === undefined) { let menor = Infinity; for (let k = 0; k < 8; k++) { aplica(k); formato(k); const p = nota(); if (p < menor) { menor = p; melhor = k; } aplica(k); } }
  aplica(melhor); formato(melhor);
  return m;
}
// faixas horizontais pretas [x, y, largura]: menos retângulos para o canvas e para o PDF
const qrFaixas = m => m.flatMap((l, y) => { const f = []; for (let x = 0; x < l.length; x++) if (l[x]) { let w = 1; while (l[x + w]) w++; f.push([x, y, w]); x += w; } return f; });

/* ---------- PDF de verdade, escrito à mão ---------- */
// larguras da Helvetica (AFM) para os códigos 32 a 126; letra com acento tem a mesma largura da letra sem acento
const LARG = {
  n: '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number),
  b: '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number)
};
const WIN = { '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153, 'Š': 138, 'Œ': 140, 'Ž': 142, 'š': 154, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
const TROCA = { 'ł': 'l', 'Ł': 'L', '≥': '>=', '≤': '<=', '→': '->', '−': '-' };   // não existem na Helvetica do PDF
const paraWin = s => [...String(s)].map(c => { const k = c.codePointAt(0); return c === 'π' || k < 256 && (k < 128 || k > 159) ? c : WIN[c] ? String.fromCharCode(WIN[c]) : TROCA[c] || semAcento(c).replace(/[^\x20-\x7e]/g, ''); }).join('');   // emoji some, acento fica; π fica e sai na fonte Symbol
const LARG_SIMB = { 138: 667, 140: 1000, 142: 611, 154: 556, 156: 944, 158: 500, 159: 667, 128: 556, 133: 1000, 145: 222, 146: 222, 147: 333, 148: 333, 149: 350, 151: 1000, 153: 1000, 160: 278, 170: 370, 176: 400, 178: 333, 179: 333, 183: 278, 186: 365, 215: 584, 960: 549 };
const largura = (s, tam, b) => [...paraWin(s)].reduce((a, c) => a + (LARG_SIMB[c.charCodeAt(0)] || LARG[b ? 'b' : 'n'][semAcento(c).charCodeAt(0) - 32] || 556), 0) * tam / 1000;
function quebra(s, larg, tam, b) {
  const linhas = [];
  for (const par of String(s).split('\n')) {
    let l = '';
    for (const p of par.split(' ')) {
      if (l && largura(l + ' ' + p, tam, b) > larg) { linhas.push(l); l = p; } else l = l ? l + ' ' + p : p;
      while (largura(l, tam, b) > larg && l.length > 1) { let k = l.length; while (k > 1 && largura(l.slice(0, k), tam, b) > larg) k--; linhas.push(l.slice(0, k)); l = l.slice(k); }   // palavra maior que a linha (código Pix)
    }
    linhas.push(l);
  }
  return linhas;
}
const MM = 72 / 25.4, A4 = [595.28, 841.89];
// coordenadas em milímetros, a partir do canto de cima à esquerda; texto em pontos
function novoPdf(titulo) {
  const paginas = [], imagens = [];
  let pg;
  const X = x => (x * MM).toFixed(2), Y = y => (A4[1] - y * MM).toFixed(2);
  const cor = c => [1, 3, 5].map(i => (parseInt(c.substr(i, 2), 16) / 255).toFixed(3)).join(' ');
  const d = {
    quantas: () => paginas.length,
    pagina() { paginas.push(pg = { c: [], links: [] }); return d; },
    ret(x, y, w, h, c = '#000000') { pg.c.push(`${cor(c)} rg ${X(x)} ${Y(y + h)} ${X(w)} ${X(h)} re f`); },
    linha(x, y, w, c = '#cccccc', e = 0.25) { d.ret(x, y, w, e, c); },
    texto(x, y, s, tam = 10, { b = 0, c = '#000000', al = 'e' } = {}) {   // y = linha de base
      const w = largura(s, tam, b) / MM, px = al === 'd' ? x - w : al === 'c' ? x - w / 2 : x;
      const partes = paraWin(s).split(/(π)/).filter(Boolean).map(t => t !== 'π' ? `/${b ? 'B' : 'N'} ${tam} Tf (${t.replace(/[\\()]/g, '\\$&')}) Tj`
        : b ? `/S ${tam} Tf 2 Tr ${(tam * 0.05).toFixed(2)} w (p) Tj 0 Tr` : `/S ${tam} Tf (p) Tj`);   // Symbol não tem negrito: engrossa o contorno
      pg.c.push(`BT ${cor(c)} rg ${cor(c)} RG ${X(px)} ${Y(y)} Td ${partes.join(' ')} ET`);
    },
    paragrafo(x, y, w, s, tam = 9, o = {}) { for (const l of quebra(s, w * MM, tam, o.b)) { d.texto(x, y, l, tam, o); y += tam * 0.47; } return y; },
    // jpeg: { bytes, w, h }; encaixa inteira na caixa, sem cortar
    foto(x, y, w, h, j) {
      let i = imagens.indexOf(j); if (i < 0) i = imagens.push(j) - 1;
      const k = Math.min(w / j.w, h / j.h), lw = j.w * k, lh = j.h * k;
      pg.c.push(`q ${X(lw)} 0 0 ${X(lh)} ${X(x + (w - lw) / 2)} ${Y(y + (h + lh) / 2)} cm /I${i} Do Q`);
    },
    qr(x, y, lado, texto) { const m = qrMatriz(texto), u = lado / m.length; pg.c.push('0 g'); qrFaixas(m).forEach(([a, b, w]) => pg.c.push(`${X(x + a * u)} ${Y(y + (b + 1) * u)} ${X(w * u)} ${X(u)} re`)); pg.c.push('f'); },
    link(x, y, w, h, url) { pg.links.push({ r: [X(x), Y(y + h), X(x + w), Y(y)], url }); },
    blob() {
      const partes = [], pos = [];
      let tam = 0;
      const add = p => { const u = typeof p === 'string' ? Uint8Array.from(p, c => c.charCodeAt(0)) : p; partes.push(u); tam += u.length; };
      const obj = (n, corpo, bin) => { pos[n] = tam; add(`${n} 0 obj\n`); add(corpo); if (bin) { add('\nstream\n'); add(bin); add('\nendstream'); } add('\nendobj\n'); };
      const iImg = 7, iPag = iImg + imagens.length, hex = s => '<FEFF' + [...s].flatMap(c => c.length > 1 ? [c.charCodeAt(0), c.charCodeAt(1)] : [c.charCodeAt(0)]).map(k => k.toString(16).padStart(4, '0')).join('') + '>';
      add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
      obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(pt-BR)/ViewerPreferences<</DisplayDocTitle true>>>>');
      obj(2, `<</Type/Pages/Count ${paginas.length}/Kids[${paginas.map((_, i) => `${iPag + i * 2} 0 R`).join(' ')}]>>`);
      obj(3, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>');
      obj(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
      obj(5, `<</Title ${hex(titulo)}>>`);
      obj(6, '<</Type/Font/Subtype/Type1/BaseFont/Symbol>>');
      imagens.forEach((j, i) => obj(iImg + i, `<</Type/XObject/Subtype/Image/Width ${j.w}/Height ${j.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.bytes.length}>>`, j.bytes));
      paginas.forEach((p, i) => {
        const c = p.c.join('\n');
        obj(iPag + i * 2, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${A4.join(' ')}]/Resources<</Font<</N 3 0 R/B 4 0 R/S 6 0 R>>/XObject<<${imagens.map((_, k) => `/I${k} ${iImg + k} 0 R`).join('')}>>>>/Contents ${iPag + i * 2 + 1} 0 R/Annots[${p.links.map(l => `<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${l.r.join(' ')}]/A<</S/URI/URI(${l.url.replace(/[\\()]/g, '\\$&')})>>>>`).join('')}]>>`);
        obj(iPag + i * 2 + 1, `<</Length ${c.length}>>`, c);
      });
      const n = iPag + paginas.length * 2, x = tam;
      add(`xref\n0 ${n}\n0000000000 65535 f \n` + Array.from({ length: n - 1 }, (_, i) => String(pos[i + 1]).padStart(10, '0') + ' 00000 n \n').join(''));
      add(`trailer\n<</Size ${n}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${x}\n%%EOF`);
      return new Blob(partes, { type: 'application/pdf' });
    }
  };
  return d.pagina();
}

/* ---------- A única ponte entre o cálculo e o cliente ----------
   Mensagem, imagem e PDF só recebem o que sai daqui. Nunca copie peso, custo, lucro, taxa, ajuste nem preço de insumo. */
const dBR = d => d.toLocaleDateString('pt-BR');
const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
const numero = id => String(id || '').slice(-4).toUpperCase();
const hoje = () => new Date(new Date().setHours(12, 0, 0, 0));
const maisDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const nomes = m => [...new Set((m || []).map(x => corta(x.name, 80)).filter(Boolean))];
const corta = (s, n = 200) => { s = [...String(s ?? '').trim()]; return s.length > n ? s.slice(0, n - 1).join('').trimEnd() + '…' : s.join(''); };   // texto gigante passaria do pé da folha
const pessoa = (nome, fone, email, endereco) => { nome = corta(nome); return { nome, chama: nome.split(/\s+/)[0], fone: corta(fone, 80), email: corta(email), endereco: corta(endereco, 400) }; };
const refsFotos = c => [...c.plates.map(p => p.photo), ...(c.photos || [])].filter(Boolean);

function publico(h) {   // as fotos têm de estar na memória: antes, trazerFotos(refsFotos(h.calc))
  const c = h.calc, r = compute(c), varias = r.plates.length > 1, data = hoje(), dias = k => Math.floor(num(c[k] || S.loja[k])) || '';
  const total = cent(r.total), frete = cent(r.frete), descontos = r.discList.map(d => ({ nome: corta(d.name, 80), pct: d.pct, valor: cent(d.value * r.qty) }));
  // subtotal, descontos e frete fecham no total: a sobra de centavo fica no último desconto ou, sem desconto, no subtotal
  const sub = descontos.length ? cent(r.gross * r.qty) : cent(total - frete);
  if (descontos.length) descontos.at(-1).valor = cent(sub + frete - total - soma(descontos.slice(0, -1), d => d.valor));
  const unit = r.qty === 1 ? sub : cent(r.target ? r.unit : r.gross), precos = precosCliente({ ...r, target: 1, unit });
  const placas = varias ? r.plates.map((p, i) => ({ nome: corta(p.name), foto: foto(c.plates[i].photo), material: lista(nomes(p.mats)), horas: p.hours, porPeca: p.rende > 1, preco: precos[i] })) : [];
  const validade = dias('validade'), outras = [...(varias ? [] : [c.plates[0].photo]), ...(c.photos || [])].map(foto).filter(Boolean);
  const p = {
    n: numero(h.id), data, loja: S.loja, prazo: dias('prazo'), validade: validade && maisDias(data, validade),
    cliente: pessoa(c.cname, c.phone, c.email, c.addr),
    peca: corta(c.name) || 'Peça sob encomenda', dims: corta(c.dims), qtd: r.qty, material: nomes(r.mats), horas: r.hours, porPeca: r.plates[0].rende > 1,
    inclui: r.insumos.map(x => ({ nome: corta(x.name, 80), q: x.q, pp: x.pp })), placas,
    unit, sub, descontos, frete, total, entrada: 0, resto: total, pago: 0,
    fotos: outras.slice(0, Math.max(0, 8 - placas.length)),   // foto de placa entra sempre
    estimado: temEstimativa(c)
  };
  usar('publico', p, h);
  return p;
}
function publicoPedido(o) {   // o mesmo formato, para as mensagens de pedido
  const total = cent(vl(o)), qtd = o.qty || 1;
  return {
    n: numero(o.budgetId || o.id), data: hoje(), loja: S.loja, prazo: '', validade: '', cliente: pessoa(o.client, o.fone),
    peca: corta(o.name) || 'Peça sob encomenda', dims: '', qtd, material: nomes((o.placas || []).flatMap(p => p.mats || [])), inclui: [], placas: [], fotos: [],
    unit: cent(total / qtd), sub: total, descontos: [], frete: 0, total, entrada: o.entrada || 0, resto: cent(aReceber(o)), pago: cent(recebido(o)), entregue: o.entregueEm ? dia(o.entregueEm) : '', estimado: false
  };
}

/* ---------- PDF A4 ---------- */
const carrega = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
async function jpeg(src) {
  const img = await carrega(src), cv = document.createElement('canvas'), k = Math.min(1, 1000 / Math.max(img.width, img.height));
  cv.width = Math.max(1, img.width * k); cv.height = Math.max(1, img.height * k);
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height);
  const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
  return { bytes: new Uint8Array(await b.arrayBuffer()), w: cv.width, h: cv.height };
}
// 24 x 3,66 não é 87,80: quando a divisão não fecha, o unitário é declarado aproximado e vale o subtotal
const fecha = p => cent(p.unit * p.qtd) === p.sub;
const unitario = p => (fecha(p) ? '' : 'cerca de ') + brl(p.unit);
const cadaDe = o => (o.aprox ? 'cerca de ' : '') + brl(o.cada);
const abre = (f, src) => f(src).catch(() => null);   // foto que não abre fica de fora; o orçamento sai assim mesmo

async function pdfOrcamento(p) {
  const logo = await abre(jpeg, 'logo.png');
  const fotos = (await Promise.all([...p.placas.filter(x => x.foto).map(x => [x.foto, x.nome]), ...p.fotos.map(f => [f, ''])].map(async ([f, n]) => [await abre(jpeg, f), n]))).filter(([f]) => f);
  for (const alto of [44, 36, 28, 20]) { const d = desenhaPdf(p, logo, fotos, alto); if (d.quantas() === 1) return d.blob(); }   // encolhe as fotos até caber em uma página
  return desenhaPdf(p, logo, fotos, 44).blob();
}
function desenhaPdf(p, logo, fotos, alto) {
  const d = novoPdf(p.peca), E = 12, D = 198, W = D - E, CZ = '#666666', FIM = 287;
  let y;
  const nova = h => { if (y + h > FIM) { d.pagina(); y = 16; } };
  const moldura = (x, y, w, h) => { d.ret(x, y, w, h, '#d5d5d5'); d.ret(x + 0.25, y + 0.25, w - 0.5, h - 0.5, '#ffffff'); };
  const zap = foneWa(p.loja.fone), aprova = o => linkZap(zap, `Oi! Pode fazer o orçamento nº ${p.n}: ${p.peca}${o ? `, ${o.nome}` : ''}, ${brl(o ? o.total : p.total)}.`);
  // cabeçalho
  d.ret(E, 10, W, 24);
  if (logo) { d.ret(E + 3, 12.5, 23, 19, '#ffffff'); d.foto(E + 4, 13.5, 21, 17, logo); }
  const xt = logo ? E + 31 : E + 5;
  d.texto(xt, 21.5, 'ORÇAMENTO', 21, { b: 1, c: '#ffffff' });
  d.texto(xt, 28.5, `nº ${p.n}  ·  ${dBR(p.data)}`, 10, { c: '#ffffff' });
  if (p.validade) { d.texto(D - 5, 18.5, 'Preço válido até', 9, { c: '#ffffff', al: 'd' }); d.texto(D - 5, 26, dBR(p.validade), 15, { b: 1, c: '#ffffff', al: 'd' }); }
  // para quem, de quem
  const c = p.cliente, dados = [[c.fone && foneBonito(c.fone), c.email].filter(Boolean).join('  ·  '), c.endereco].filter(Boolean).join('\n');
  const contato = [p.loja.fone && 'WhatsApp ' + foneBonito(p.loja.fone), p.loja.insta, p.loja.cidade].filter(Boolean).join('  ·  ');
  const parte = (x, w, rotulo, nome, resto, al) => {
    if (!nome && !resto) return 41;
    d.texto(x, 41, rotulo, 8.5, { c: CZ, al });
    const yy = nome ? d.paragrafo(x, 46, w, nome, 12, { b: 1, al }) : 46;
    return resto ? d.paragrafo(x, yy - 0.6, w, resto, 9, { al }) : yy;
  };
  y = Math.max(parte(E, 95, 'Para', c.nome, dados), parte(D, 84, 'De', corta(p.loja.nome), corta(contato, 400), 'd')) + 6;
  // a peça e as fotos: uma por placa, com o nome; sem cortar a peça
  const inclui = [[p.inclui.filter(i => !i.pp), p.qtd > 1 ? ' por unidade' : ''], [p.inclui.filter(i => i.pp), ' no pedido']].filter(([l]) => l.length).map(([l, fim]) => lista(l.map(i => `${mostraNum(i.q)} ${i.nome}`)) + fim).join('; ');
  const texto = (x, w) => {
    y = d.paragrafo(x, y, w, p.peca, 17, { b: 1 }) - 1;
    y = d.paragrafo(x, y, w, [!p.opcoes && plural(p.qtd, 'unidade', 'unidades'), lista(p.material), p.dims].filter(Boolean).join('  ·  '), 10.5);
    if (inclui) y = d.paragrafo(x, y + 0.5, w, 'Inclui: ' + inclui, 9.5, { c: CZ });
  };
  if (fotos.length === 1) {
    const y0 = y - 6, h = alto * 1.3; moldura(E, y0, 84, h); d.foto(E + 1, y0 + 1, 82, h - 2, fotos[0][0]);
    const fim = fotos[0][1] ? d.paragrafo(E + 42, y0 + h + 4, 84, fotos[0][1], 8.5, { al: 'c' }) : y0 + h + 3;
    y = y0 + 7; texto(E + 90, W - 90); y = Math.max(y, fim) + 3;
  } else {
    texto(E, W); y += 1;
    const col = Math.min(4, fotos.length) || 1, lw = (W - (col - 1) * 3) / col, ah = Math.min(alto, lw * 0.75);
    for (let i = 0; i < fotos.length; i += col) {
      const fila = fotos.slice(i, i + col), nomes = fila.map(([, n]) => n ? quebra(n, lw * MM, 8.5).slice(0, 2) : []), h = ah + 3 + 4 * Math.max(...nomes.map(n => n.length));
      nova(h);
      fila.forEach(([f], j) => { const x = E + j * (lw + 3); moldura(x, y, lw, ah); d.foto(x + 1, y + 1, lw - 2, ah - 2, f); nomes[j].forEach((l, k) => d.texto(x + lw / 2, y + ah + 4 + 4 * k, l, 8.5, { al: 'c' })); });
      y += h;
    }
    y += 2;
  }
  // tabela: a célula que não cabe quebra em mais linhas
  const cabeca = cols => { nova(18); d.ret(E, y, W, 7); y += 4.9; cols.forEach(([x, , s, al]) => d.texto(x, y, s, 9, { al, b: 1, c: '#ffffff' })); y += 7.3; };
  const fileira = (cols, v) => {
    const l = v.map((s, i) => quebra(s, cols[i][1] * MM, 9.5)), h = 4.4 * (Math.max(...l.map(a => a.length)) - 1);
    nova(h + 3); l.forEach((a, i) => a.forEach((s, k) => d.texto(cols[i][0], y + 4.4 * k, s, 9.5, { al: cols[i][3] }))); y += h; d.linha(E, y + 2, W); y += 6.6;
  };
  const tempoDe = (x, cada) => tempo(x.horas) + (x.porPeca || cada ? ' por peça' : '');   // cada: várias unidades numa linha só
  if (p.placas.length) {
    const cols = [[E + 2, 74, p.opcoes ? p.qtd > 1 ? `Placa (por unidade, levando ${p.qtd})` : 'Placa (levando 1 unidade)' : p.qtd > 1 ? 'Placa (por unidade)' : 'Placa'], [E + 78, 42, 'Material'], [E + 154, 32, 'Tempo de impressão', 'd'], [D - 2, 28, 'Preço', 'd']];
    cabeca(cols); for (const x of p.placas) fileira(cols, [x.nome, x.material || '-', tempoDe(x), brl(x.preco)]);
  }
  if (p.opcoes) {
    if (p.placas.length) y += 3;
    nova(27); cabeca([[E + 2, 0, 'Escolha uma opção'], [E + 118, 0, 'Cada', 'd'], [E + 148, 0, 'Total', 'd']]); y += 1;
    for (const [i, o] of p.opcoes.entries()) {
      nova(13); d.texto(E + 2, y, `${letra(i)}) ${o.nome}`, 11.5, { b: 1 }); if (o.desc) d.texto(E + 2, y + 4.8, quebra(o.desc, 88 * MM, 9)[0], 9, { c: CZ });
      if (o.cada) d.texto(E + 118, y, cadaDe(o), 10, { al: 'd' }); d.texto(E + 148, y, brl(o.total), 12.5, { b: 1, al: 'd' });
      if (zap) { d.ret(D - 32, y - 5, 32, 9); d.texto(D - 16, y + 0.8, 'QUERO ESTA', 9, { b: 1, c: '#ffffff', al: 'c' }); d.link(D - 32, y - 5, 32, 9, aprova(o)); }
      d.linha(E, y + 7.5, W); y += 14;
    }
  } else if (!p.placas.length) {
    const cols = [[E + 2, 58, 'Descrição'], [E + 96, 34, 'Tempo de impressão', 'd'], [E + 117, 19, 'Quantidade', 'd'], [E + 154, 36, 'Preço unitário', 'd'], [D - 2, 28, 'Subtotal', 'd']];
    cabeca(cols); fileira(cols, [p.peca, tempoDe(p, p.qtd > 1), p.qtd.toLocaleString('pt-BR'), unitario(p), brl(p.sub)]);
  }
  // totais
  const xs = E + 92, contas = [];
  if (p.descontos.length || p.frete || (p.placas.length && p.qtd > 1)) contas.push([p.qtd > 1 ? `Subtotal (${fecha(p) ? `${p.qtd.toLocaleString('pt-BR')} x ${brl(p.unit)}` : plural(p.qtd, 'unidade', 'unidades')})` : 'Subtotal', brl(p.sub)]);
  p.descontos.forEach(x => contas.push([`Desconto: ${x.nome} (${mostraNum(x.pct)}%)`, '- ' + brl(x.valor)]));
  if (p.frete) contas.push(['Frete', brl(p.frete)]);
  if (!p.opcoes) {
    const linhas = contas.map(([a, b]) => [quebra(a, 62 * MM, 9.5), b]);
    nova(soma(linhas, ([a]) => 1.2 + 4.4 * a.length) + 12);
    for (const [a, b] of linhas) { d.texto(D - 2, y, b, 9.5, { al: 'd' }); a.forEach(l => { d.texto(xs, y, l, 9.5); y += 4.4; }); y += 1.2; }
    d.ret(xs - 4, y - 2, W - 88, 13); d.texto(xs, y + 6.3, 'TOTAL', 12, { b: 1, c: '#ffffff' }); d.texto(D - 3, y + 6.8, brl(p.total), 19, { b: 1, c: '#ffffff', al: 'd' }); y += 18;
  } else y += 6;
  // condições: só o que ele escreveu em Minha loja
  const cod = p.pix && p.entrada && !p.opcoes ? p.pix : '', wEsq = cod ? 122 : W;
  if (cod) nova(56);
  const yq = y, pagina = d.quantas();
  const item = (a, b) => { if (!b) return; quebra(b, (wEsq - 27) * MM, 9.5).forEach((l, i) => { nova(4.5); if (!i) d.texto(E, y, a, 9.5, { b: 1 }); d.texto(E + 27, y, l, 9.5); y += 4.465; }); y += 1; };
  item('Pagamento', [p.entrada && (p.opcoes ? `${p.loja.entrada}% de entrada para começar e o restante na entrega.` : `${brl(p.entrada)} de entrada para começar e ${brl(p.resto)} na entrega.`), p.loja.pagamento].filter(Boolean).join(' '));
  item('Prazo', p.prazo && `Pronto em até ${plural(p.prazo, 'dia útil', 'dias úteis')}${p.entrada ? ' depois da entrada' : ''}.`);
  item('Garantia', p.loja.garantia);
  item('Retirada', !p.frete && p.loja.retirada);
  if (cod) {
    d.texto(D - 27, yq, `Pix da entrada: ${brl(p.entrada)}`, 9, { b: 1, al: 'c' });
    d.qr(D - 47, yq + 3, 40, cod);
    d.texto(D - 27, yq + 47.5, 'Aponte a câmera do app do banco.', 8, { c: CZ, al: 'c' }); d.texto(D - 27, yq + 51.5, 'O código copia e cola vai na conversa.', 8, { c: CZ, al: 'c' });
    if (d.quantas() === pagina) y = Math.max(y, yq + 56);
  }
  const obs = [...(p.loja.obs || []), p.estimado && 'Valor aproximado. Confirmo antes de imprimir.'].map(s => String(s || '').trim()).filter(Boolean);
  if (obs.length) {
    y += 2; nova(14); d.texto(E, y, 'Observações', 9.5, { b: 1 }); d.ret(E, y + 1.6, W, 0.4); y += 6.4;
    for (const s of obs) { for (const l of quebra(s, W * MM, 8.5)) { nova(4); d.texto(E, y, l, 8.5); y += 3.995; } y += 0.4; }
  }
  // botão que abre a conversa com o "sim" já escrito
  if (zap) {
    nova(20); y += 2;
    if (!p.opcoes) { d.ret(E + 48, y, W - 96, 12); d.texto(E + W / 2, y + 7.6, 'APROVAR PELO WHATSAPP', 12, { b: 1, c: '#ffffff', al: 'c' }); d.link(E + 48, y, W - 96, 12, aprova()); y += 16.5; }
    d.texto(E + W / 2, y, 'Toque no botão para responder, ou me chame no ' + foneBonito(p.loja.fone), 8.5, { c: CZ, al: 'c' });
  }
  return d;
}

/* ---------- Imagem 1080 x 1350 para a conversa ---------- */
async function cartao(p) {
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const x = cv.getContext('2d'), F = (t, b) => { x.font = `${b ? 700 : 400} ${t}px system-ui,"Segoe UI",Roboto,Arial,sans-serif`; };
  const encaixa = (i, a, b, w, h) => { const k = Math.min(w / i.width, h / i.height); x.drawImage(i, a + (w - i.width * k) / 2, b + (h - i.height * k) / 2, i.width * k, i.height * k); };
  const txt = (s, a, b, t, o = {}) => { F(t, o.b); while (o.w && x.measureText(s).width > o.w && t > 24) F(--t, o.b); x.fillStyle = o.c || '#000'; x.textAlign = o.al || 'left'; x.fillText(s, a, b, o.w || 1080); };
  const logo = await abre(carrega, 'logo.png');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = '#000'; x.fillRect(0, 0, 1080, 150);
  if (logo) { x.fillStyle = '#fff'; x.fillRect(40, 20, 130, 110); encaixa(logo, 48, 26, 114, 98); }
  txt('ORÇAMENTO', logo ? 200 : 40, 95, 56, { b: 1, c: '#fff' }); txt('nº ' + p.n, 1040, 93, 40, { c: '#fff', al: 'right' });
  // nome comprido vai para duas linhas
  let nome = [p.peca], tn = 60; F(tn, 1);
  if (x.measureText(p.peca).width > 1000) {
    F(tn = 46, 1); const ps = p.peca.split(' '); let a = ps.shift();
    while (ps.length && x.measureText(a + ' ' + ps[0]).width <= 1000) a += ' ' + ps.shift();
    let b = [...ps.join(' ')]; F(30, 1);
    if (x.measureText(b.join('')).width > 1000) { while (x.measureText(b.join('') + '…').width > 1000) b.pop(); b.push('…'); }
    nome = [a, b.join('')].filter(Boolean);
  }
  const linhas = [p.prazo && ['Fica pronto', `até ${plural(p.prazo, 'dia útil', 'dias úteis')}${p.entrada ? ' depois da entrada' : ''}`], p.entrada && ['Entrada', p.opcoes ? `${p.loja.entrada}% no Pix` : `${brl(p.entrada)} no Pix`],
    p.entrada && !p.opcoes && ['Na entrega', brl(p.resto)], p.validade && ['Preço vale até', dBR(p.validade)], p.estimado && ['Valor aproximado', 'confirmo antes de imprimir']].filter(Boolean);
  // fotos: ficam com o espaço que o texto não usa
  const fotos = (await Promise.all([...p.placas.map(q => q.foto), ...p.fotos].filter(Boolean).slice(0, 4).map(f => abre(carrega, f)))).filter(Boolean), topo = 150;
  const alt = (fotos.length || p.opcoes ? 1 : 0.5) * (756 - 54 * linhas.length - (nome.length - 1) * 54 - (p.opcoes ? Math.min(300, p.opcoes.length * 92) + 48 - 198 : 0));
  const col = fotos.length === 4 ? 2 : fotos.length || 1, lin = fotos.length === 4 ? 2 : 1;
  fotos.forEach((f, i) => encaixa(f, i % col * 1080 / col + 12, topo + Math.floor(i / col) * alt / lin + 12, 1080 / col - 24, alt / lin - 24));
  let y = topo + alt + 78 - 54;
  for (const l of nome) txt(l, 40, y += 54, tn, { b: 1, w: 1000 });
  y += 52;
  txt([!p.opcoes && plural(p.qtd, 'unidade', 'unidades'), lista(p.material), p.opcoes && p.dims, p.placas.length ? plural(p.placas.length, 'placa', 'placas') : ''].filter(Boolean).join(' · '), 40, y, 34, { c: '#555', w: 1000 }); y += 34;
  if (p.opcoes) {
    const h = Math.min(92, 300 / p.opcoes.length);
    for (const [i, o] of p.opcoes.entries()) {
      x.fillStyle = '#000'; x.fillRect(40, y, 1000, h - 10);
      const cada = o.cada ? cadaDe(o) + ' cada' : ''; F(28);
      txt(`${letra(i)}) ${o.nome}`, 70, y + h / 2 + 8, 38, { b: 1, c: '#fff', w: Math.min(460, 630 - x.measureText(cada).width) }); if (cada) txt(cada, 720, y + h / 2 + 6, 28, { c: '#ccc', al: 'right' }); txt(brl(o.total), 1010, y + h / 2 + 12, 48, { b: 1, c: '#fff', al: 'right' }); y += h;
    }
    y += 48;
  } else { x.fillStyle = '#000'; x.fillRect(40, y, 1000, 136); txt('Total', 76, y + 85, 44, { c: '#fff' }); txt(brl(p.total), 1004, y + 98, 84, { b: 1, c: '#fff', al: 'right', w: 780 }); y += 136 + 62; }
  for (const [a, b] of linhas) { txt(a, 40, y, 34, { c: '#555' }); txt(b, 340, y, 34, { b: 1, w: 700 }); y += 54; }
  x.fillStyle = '#ddd'; x.fillRect(40, 1268, 1000, 2);
  txt([corta(p.loja.nome, 60), p.loja.fone && foneBonito(p.loja.fone), p.loja.insta].filter(Boolean).join('   ·   '), 540, 1316, 32, { al: 'center', w: 1000 });
  return new Promise((ok, erro) => cv.toBlob(b => b ? ok(b) : erro(new Error('A imagem não saiu.')), 'image/png'));
}

const arquivo = async (h, faz, ext, type) => {
  await trazerFotos(refsFotos(h.calc));
  const nome = (h.calc.name || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim();
  return new File([await faz(publico(h))], `${corta(nome, 120) || 'Orçamento'}.${ext}`, { type });
};
const imagemDe = h => arquivo(h, cartao, 'png', 'image/png');
const pdfDe = h => arquivo(h, pdfOrcamento, 'pdf', 'application/pdf');

Object.assign(window, { publico, publicoPedido, imagemDe, pdfDe, foneBonito, foneWa, chavePix, pixCode, pixLer, qrMatriz, qrFaixas });
})();
