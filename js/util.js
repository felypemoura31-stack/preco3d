/* v:20261224-090526 */
/* js/util.js: o que todos usam e não depende de tela nem de dados. */
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; };   // número guardado (dado antigo tem "96,2")
const cent = n => Math.round(n * 100) / 100;
const brl = n => (isFinite(n) ? n : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const soma = (lista, f = x => x) => lista.reduce((a, x) => a + f(x), 0);
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Número digitado por gente. null se não houver número. fino = campos com 3 casas (kWh, densidade): ponto sozinho é sempre decimal
function lerNum(txt, fino) {
  let s = String(txt ?? '').replace(/[^\d.,-]/g, '');
  const v = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (v >= 0 && p >= 0) s = v > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');   // o último separador é o decimal
  else if (v >= 0) s = s.replace(',', '.');
  else if (!fino && /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');                  // 1.500 = mil e quinhentos
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}
const mostraNum = (n, casas = 2) => n === '' || n == null ? '' : num(n).toLocaleString('pt-BR', { maximumFractionDigits: casas });
const tempo = h => { const m = Math.round((h || 0) * 60), H = Math.floor(m / 60); return !H ? m + 'min' : m % 60 ? `${H}h ${m % 60}min` : H + 'h'; };
const gr = g => mostraNum(g || 0, 1) + ' g';

const doisD = n => String(n).padStart(2, '0');
const mesDe = d => { d = new Date(d); return d.getFullYear() + '-' + doisD(d.getMonth() + 1); };   // fuso do aparelho: iso.slice joga a noite do dia 31 no mês seguinte
const dia = iso => { const d = new Date(iso); return isNaN(d) ? '' : doisD(d.getDate()) + '/' + doisD(d.getMonth() + 1); };
const diaHora = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${dia(d)}, ${doisD(d.getHours())}:${doisD(d.getMinutes())}`; };
function haDias(iso) {
  const zero = d => new Date(d).setHours(0, 0, 0, 0), n = Math.round((zero(Date.now()) - zero(iso)) / 864e5);
  return isNaN(n) ? '' : n < 0 ? dia(iso) : n === 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`;
}

const CORES = [['Preto', '#111111'], ['Branco', '#FFFFFF'], ['Cinza', '#8A8D8F'], ['Prata', '#C0C0C0'], ['Vermelho', '#D32F2F'], ['Laranja', '#F57C00'], ['Amarelo', '#FDD835'], ['Verde', '#2E7D32'], ['Azul', '#1565C0'], ['Roxo', '#6A1B9A'], ['Rosa', '#EC6FA5'], ['Marrom', '#6D4C41'],
  ['Verde oliva', '#556B2F'], ['Verde limão', '#9CCC34'], ['Azul claro', '#81C4E8'], ['Azul marinho', '#14284B'], ['Grafite', '#3A3A3A'], ['Vinho', '#6D1B2D'], ['Dourado', '#C9A227'], ['Bege', '#E6D5B8'], ['Pele', '#E8B998'], ['Ciano', '#00ACC1'], ['Lilás', '#B39DDB'], ['Pink', '#D81B60'], ['Natural', '#F1EFE4']];
function distCor(a, b) {   // distância que imita o olho; mais de 100 já é outra cor
  const [r, g, z, R, G, Z] = [a, b].flatMap(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), m = (r + R) / 2;
  return Math.sqrt((2 + m / 256) * (r - R) ** 2 + 4 * (g - G) ** 2 + (2 + (255 - m) / 256) * (z - Z) ** 2);
}
function nomeCor(hex) {
  if (!/^#[\da-f]{6}/i.test(hex || '')) return '';
  const [nome, d] = CORES.map(([n, h]) => [n, distCor(hex, h)]).sort((a, b) => a[1] - b[1])[0];
  return d > 100 ? '' : nome;
}

class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const cru = s => new Html(String(s));
const seguro = v => v == null || v === false ? '' : v instanceof Html ? v.s : Array.isArray(v) ? v.map(seguro).join('')
  : String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const html = (t, ...v) => new Html(t.reduce((a, s, i) => a + seguro(v[i - 1]) + s));   // atributo sempre entre aspas: é o que torna o escape suficiente

const esperar = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function baixar(file) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
async function compartilhar(files, texto) {   // 'foi' | 'cancelou' | 'sem'
  const d = files && files.length ? { files } : { text: texto };
  if (!navigator.canShare || !navigator.canShare(d)) return 'sem';
  if (files && files.length && texto) {
    await navigator.clipboard?.writeText(texto).catch(() => {});       // o WhatsApp descarta a legenda: assim dá para colar
    if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) d.text = texto;   // o iPhone manda o texto no lugar do arquivo
  }
  try { await navigator.share(d); return 'foi'; } catch (e) { return e.name === 'AbortError' ? 'cancelou' : 'sem'; }
}
