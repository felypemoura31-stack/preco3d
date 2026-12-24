/* v:20261224-093049 */
/* js/dados.js: abrir, salvar, desfazer, fotos, cópias, lixeira e arquivo de troca.
   Regra de ouro: na dúvida, não grava por cima. Provas: ferramentas/base_dados.js e base_migracao.js */
const KEY = 'preco3d.v1', J = JSON.stringify;
const ORIGINAL = 'antes da versão nova', ULTIMA = '(última gravação)', BASE_ANTIGA = '(aba antiga)';   // entre parênteses: uso interno, não aparecem em copias()
let S;   // numa linha só: migrar() lê S enquanto roda, e "let S = migrar()" quebraria
let antes, gravado = null, estragado = false, pode = false;
let antigo = null;   // último texto da versão antiga que já foi absorvido: { reg: Map, calc }

let absorvido = null;   // rascunho que veio da calculadora antiga: { id, cara }

// ---------- IndexedDB: três gavetas de chave e valor ----------
let banco = null;
function abrirBanco() {
  return new Promise((ok, erro) => {
    const r = indexedDB.open('preco3d', 1); setTimeout(() => erro(new Error('IndexedDB não respondeu')), 5000);
    r.onupgradeneeded = () => { r.result.createObjectStore('fotos'); r.result.createObjectStore('copias'); r.result.createObjectStore('lixeira', { autoIncrement: true }); };
    r.onsuccess = () => { r.result.onclose = r.result.onversionchange = () => { r.result.close(); banco = null; }; ok(r.result); };
    r.onerror = () => erro(r.error);
  });
}
async function bd(gaveta, modo, f) {
  const d = await (banco ||= abrirBanco().catch(e => { banco = null; throw e; }));
  return new Promise((ok, erro) => { const t = d.transaction(gaveta, modo, { durability: 'strict' }), q = f(t.objectStore(gaveta)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => erro(t.error); });
}
const ler = (g, k) => bd(g, 'readonly', s => s.get(k));
const guardar = (g, k, v) => bd(g, 'readwrite', s => k === undefined ? s.add(v) : s.put(v, k));
const chaves = g => bd(g, 'readonly', s => s.getAllKeys());
const tirar = (g, k) => bd(g, 'readwrite', s => s.delete(k));

// ---------- Cópias inteiras do texto ----------
const guardaCopia = (chave, txt) => guardar('copias', chave, { em: new Date().toISOString(), txt });
const lerCopia = async chave => (await ler('copias', chave))?.txt;
const agora = () => new Date().toLocaleString('sv');   // "2026-12-23 21:45:10", no horário daqui
async function copiaIntegral(txt) {   // volta só depois de ler e comparar
  let chave = ORIGINAL; const tem = await lerCopia(chave);
  if (tem === txt) return;
  if (tem) chave += ' ' + agora();     // já houve uma migração aqui: a primeira cópia não é trocada
  await guardaCopia(chave, txt);
  if (await lerCopia(chave) !== txt) throw new Error('A cópia não conferiu.');
}
let diaCopiado = '';
async function copiaDoDia(txt) {       // o texto que estava no disco antes da primeira mudança do dia; ficam 14 dias
  const d = diaCopiado = agora().slice(0, 10), ks = await chaves('copias');
  if (ks.includes(d)) return;
  await guardaCopia(d, txt);
  for (const k of ks.filter(k => /^\d{4}-/.test(k)).sort().slice(0, -13)) await tirar('copias', k);
}
async function copias() {   // [{ chave, em, n }], mais nova primeiro
  const [ks, vs] = await Promise.all([chaves('copias'), bd('copias', 'readonly', s => s.getAll())]);
  return ks.map((chave, i) => { let n = null; try { n = JSON.parse(vs[i].txt).history.filter(h => !h.rasc).length; } catch {} return { chave, em: vs[i].em, n }; })
    .filter(c => c.n !== null && !/^texto /.test(c.chave) && (c.chave[0] !== '(' || (estragado && c.chave === ULTIMA)))
    .sort((a, b) => (b.chave === ULTIMA) - (a.chave === ULTIMA) || (a.em < b.em ? 1 : -1));
}

// ---------- Abrir ----------
let bruto = null, velho = false, voltou = null, preparando = false;   // voltou: a versão antiga gravou por cima de dados da nova
try {
  bruto = gravado = localStorage.getItem(KEY);
  const d = bruto === null ? null : JSON.parse(bruto);
  if (bruto !== null && (!d || typeof d !== 'object' || Array.isArray(d))) throw new Error('não são os dados do app');
  S = migrar(d); velho = !!d && !(d.v >= 2); voltou = d && !velho && d.calc ? d : null;
  if (velho) { antigo = lerAntigo(d); const h = S.history[0]; if (h?.rasc && !d.history?.some(x => x.id === h.id)) absorvido = { id: h.id, cara: caraCalc(h.calc) }; }
} catch (e) {   // enquanto estragado for true, nada é gravado: o texto original fica intacto
  console.warn('Dados não abriram:', e.message); estragado = true; S = migrar(null);
}
antes = retrato(voltou || S);
setTimeout(() => { if (!pode && !estragado) { preparando = true; fecharFolha(true); redesenhar(); } }, 300);   // o que ele digitasse agora ainda não seria gravado

// O que precisa acontecer antes da primeira gravação. A tela já aparece; salvar() espera isto acabar.
const abertura = (async () => {
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));   // os outros scripts precisam existir
  if (estragado) return;
  if (velho || bruto === null) try {
    const ult = await lerCopia(ULTIMA);
    if (velho) await copiaIntegral(bruto);
    if (ult) {   // já se usou a versão nova aqui, e uma aba da versão antiga gravou por cima: vale o último texto novo mais o que a antiga mudou
      const base = await lerCopia(BASE_ANTIGA) || await lerCopia(ORIGINAL), novo = migrar(JSON.parse(ult));
      Object.assign(S, novo); antes = retrato(S); absorvido = null;
      if (velho) { antigo = lerAntigo(JSON.parse(base || '{}')); absorveAntigo(JSON.parse(bruto)); }
      velho = true;
    }
  } catch (e) { console.warn('Sem cópia antes da versão nova:', e.message); }   // sem IndexedDB: segue, porque a migração só soma campos
  if (voltou) { const ult = await lerCopia(ULTIMA).catch(() => 0); if (ult) antes = retrato(JSON.parse(ult)); }   // o que a antiga mudou, criou ou apagou ganha data
  pode = true; if (preparando) { preparando = false; redesenhar(); }
  const n = await migrarFotos().catch(e => { console.warn('Fotos continuam embutidas:', e.message); return 0; });
  if (velho || voltou || n) { salvarJa(); redesenhar(); }
})();

// ---------- Salvar ----------
let espera = 0, pediuGuarda = false;
function salvar() { const solto = soltaFixado(); if (solto) avisar(solto); confereDesfazer(); clearTimeout(espera); espera = setTimeout(() => abertura.then(salvarJa), 250); }
function marcar() { const c = carimbar(S, antes); antes = c.antes; jogaFora(c.lixo); }
function salvarJa() {
  if (estragado || !pode) return false;   // ainda abrindo: a espera marcada por salvar() continua valendo
  clearTimeout(espera); espera = 0;
  atualizaRasc(); marcar(); confereDesfazer();
  let t;
  try {
    const disco = localStorage.getItem(KEY);
    if (disco && disco !== gravado) absorver(disco);   // outra aba gravou: junta, não passa por cima
    t = J(S);
    if (t === gravado && disco) return true;
    if (gravado && !(velho && gravado === bruto) && diaCopiado !== agora().slice(0, 10)) copiaDoDia(gravado).catch(() => {});
    localStorage.setItem(KEY, t);
  } catch (e) {
    console.warn('Não coube:', e.message);
    guardaCopia('não coube', t || J(S)).catch(() => {});
    avisar('Sem espaço neste aparelho. O que você mudar agora não será guardado.', { rotulo: 'Baixar cópia', fn: async () => baixar(await montarArquivo()), fixo: 'espaco' });
    return false;
  }
  gravado = t; tirarAviso('espaco');
  guardaCopia(ULTIMA, t).catch(() => {});
  if (!pediuGuarda) { pediuGuarda = true; navigator.storage?.persist?.().catch(() => {}); }
  return true;
}
const antesDeSair = () => { if (espera) salvarJa(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) antesDeSair(); });
addEventListener('pagehide', antesDeSair);

// ---------- Outras abas ----------
const igual = (a, b) => a === b || !!(a && b && typeof a === 'object' && typeof b === 'object' && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => igual(a[k], b[k])));
addEventListener('storage', async e => {
  if (e.key !== KEY || !e.newValue) return;
  if (estragado) return location.reload();   // outra aba consertou
  await abertura;
  const t = localStorage.getItem(KEY); if (!t || t === gravado) return;
  if (!antigo && !/"v":2[,}]/.test(t)) { const b = await lerCopia(BASE_ANTIGA).catch(() => 0) || await lerCopia(ORIGINAL).catch(() => 0); if (b) antigo = lerAntigo(JSON.parse(b)); }
  marcar(); absorver(t); gravado = t;
  if (!igual(JSON.parse(J(S)), JSON.parse(t))) salvar();   // tinha mudança só aqui, ou a outra aba é antiga e apagou campos
  redesenhar();
});
function absorver(t) {   // marcar() já rodou: o que mudou aqui tem data
  let d; try { d = JSON.parse(t); if (!d.history) throw 0; } catch { guardaCopia('texto estranho ' + agora(), t).catch(() => {}); return; }
  if (!(d.v >= 2)) return absorveAntigo(d);
  const r = juntar(S, d); Object.assign(S, r.S); antes = retrato(S); jogaFora(r.lixo); confereDesfazer();
}
/* Aba ainda na versão antiga: ela regrava TUDO a cada letra, sem datas. Entra só o que mudou desde o último texto dela;
   o resto do texto dela é velho e apagaria o que foi feito na versão nova. */
function lerAntigo(d) { return { reg: retrato(d), calc: J(d.calc) }; }
function caraCalc(c) { return J([c.name, c.cname, String(c.qty || 1), String(c.target), c.plates.map(({ id, photo, ...p }) => p)]); }
function absorveAntigo(d) {
  const era = antigo, vem = lerAntigo(d), N = migrar(d), settings = d.settings || {};
  for (const l of LISTAS) {
    const dela = new Set((d[l] || []).map(r => r.id));
    for (const r of N[l]) {
      if (!dela.has(r.id) || era?.reg.get(r.id)?.[1] === vem.reg.get(r.id)[1]) continue;
      const i = S[l].findIndex(x => x.id === r.id);
      if (i >= 0) { if (era) { const x = S[l][i]; if (l === 'orders' && !!x.pago !== !!r.pago) delete x.pagtos; S[l][i] = { ...x, ...r }; } }       // sem base não dá para saber quem é mais novo: fica o daqui
      else if (era || !S.fora[r.id]) l === 'history' ? S[l].unshift(r) : S[l].push(r);
    }
    if (era) S[l] = S[l].filter(r => vem.reg.has(r.id) || era.reg.get(r.id)?.[0] !== l);   // apagado na aba antiga
  }
  for (const h of S.history) if (h.corrige && !S.history.some(o => o.id === h.corrige)) delete h.corrige;
  if (era) { const v = JSON.parse(era.reg.get('cfg')?.[1] || '{}'); for (const k in settings) if (J(v[k]) !== J(settings[k])) S.settings[k] = settings[k]; }
  if (d.calc && vem.calc !== era?.calc) {
    const h = N.history.find(h => h.rasc && !(d.history || []).some(x => x.id === h.id));
    if (h) {
      const c = caraCalc(h.calc), meu = absorvido && S.history.find(x => x.id === absorvido.id);
      if (meu && meu.rasc && caraCalc(meu.calc) === absorvido.cara) Object.assign(meu, h, { id: meu.id }); else if (!S.history.some(x => x.calc && caraCalc(x.calc) === c)) S.history.unshift(h); else return fim();
      absorvido = { id: meu && meu.calc === h.calc ? meu.id : h.id, cara: c };
    }
  }
  fim();
  function fim() { antigo = vem; guardaCopia(BASE_ANTIGA, J(d)).catch(() => {}); marcar(); migrarFotos().catch(() => {}); }
}

// ---------- mexer: muda, salva, redesenha e oferece Desfazer ----------
let mexendo = false, desfazer = null;   // desfazer: { tocou, para, fn } do aviso na tela
function confereDesfazer() {   // um registro que ele tocou mudou de novo: desfazer agora levaria junto o que foi feito depois
  if (!desfazer || desfazer.tocou.every(([id, l]) => { const r = UNICOS[l] ? S[l] || {} : (S[l] || []).find(x => x.id === id); return (r && J(r)) === desfazer.para.get(id)?.[1]; })) return;
  tirarDesfazer(desfazer.fn); desfazer = null;
}
const lugares = () => Object.fromEntries(LISTAS.map(l => [l, new Map((S[l] || []).map((r, i) => [r.id, i]))]));
function repor(de, para, pos) {   // devolve ao que era só os registros que mudaram entre os dois retratos
  const volta = [];
  for (const id of new Set([...de.keys(), ...para.keys()])) {
    const a = de.get(id), b = para.get(id); if (a && b && a[1] === b[1]) continue;
    const l = (a || b)[0];
    if (UNICOS[l]) { S[l] = JSON.parse(a[1]); continue; }
    const i = S[l].findIndex(r => r.id === id);
    if (!a) { if (i >= 0) S[l].splice(i, 1); }
    else if (i >= 0) { const r = S[l][i]; for (const k in r) delete r[k]; Object.assign(r, JSON.parse(a[1])); }   // o mesmo objeto: tela aberta pode estar segurando ele
    else volta.push([pos[l].get(id), l, JSON.parse(a[1])]);
  }
  for (const [i, l, r] of volta.sort((x, y) => x[0] - y[0])) S[l].splice(i, 0, r);
}
function mexer(texto, fn) {
  if (mexendo) return fn();
  atualizaRasc();   // o resumo do rascunho em dia: senão ele pareceria mexido por fn
  const de = retrato(S), pos = lugares(); let r;
  mexendo = true;
  try { r = fn(); } catch (e) { repor(de, retrato(S), pos); throw e; } finally { mexendo = false; }
  const solto = r === false ? '' : soltaFixado(); if (r !== false) atualizaRasc();
  const para = retrato(S);
  if (r === false) { repor(de, para, pos); return false; }
  salvar(); redesenhar();
  const aviso = [typeof r === 'string' ? r : texto, solto].filter(Boolean).join(' ');
  if (aviso) {
    const fn = () => { desfazer = null; repor(de, para, pos); salvar(); redesenhar(); };
    avisar(aviso, { rotulo: 'Desfazer', fn });
    desfazer = { para, fn, tocou: [...new Set([...de.keys(), ...para.keys()])].filter(id => de.get(id)?.[1] !== para.get(id)?.[1]).map(id => [id, (para.get(id) || de.get(id))[0]]) };
  }
  return r;
}

// ---------- Lixeira ----------
function jogaFora(lista) {
  for (const { l, r, m = 'apagado' } of lista) {
    if (l === 'history' && r.rasc && (r.corrige ? S.history.some(o => o.id === r.corrige) : !temConteudo(r.calc))) continue;   // rascunho vazio e correção descartada não são perda; a que saiu junto com o original é
    guardar('lixeira', undefined, { l, r, m, em: new Date().toISOString() }).catch(() => {});
  }
}
async function lixeira() {   // [{ chave, lista, reg, em, motivo }], mais novo primeiro
  const [ks, vs] = await Promise.all([chaves('lixeira'), bd('lixeira', 'readonly', s => s.getAll())]);
  const vivo = x => (S[x.l] || []).find(r => r.id === x.r.id);
  return vs.map((x, i) => ({ ...x, chave: ks[i] })).filter(x => { const v = vivo(x); return !v || (x.m === 'trocado ao juntar' && J(v) !== J(x.r)); })   // o que já voltou não aparece
    .map(({ chave, l, r, em, m }) => ({ chave, lista: l, reg: r, em, motivo: m })).reverse();
}
async function devolver(chave) {
  const x = await ler('lixeira', chave); if (!x) return false;
  if (x.r.corrige && !S.history.some(o => o.id === x.r.corrige)) delete x.r.corrige;   // sem o original, a correção é um orçamento comum
  const i = S[x.l].findIndex(r => r.id === x.r.id);
  if (i >= 0) { jogaFora([{ l: x.l, r: S[x.l][i], m: 'trocado ao juntar' }]); S[x.l][i] = x.r; }
  else { S[x.l].push(x.r); if (x.l === 'history') S.history.sort((a, b) => a.date < b.date ? 1 : -1); if (x.l === 'clients') S.clients.sort((a, b) => a.cname.localeCompare(b.cname, 'pt-BR')); }
  if (salvarJa()) await tirar('lixeira', chave);   // só sai de lá depois de gravado aqui
  redesenhar(); return true;
}
const esvaziarLixeira = () => bd('lixeira', 'readwrite', s => s.clear());

// ---------- Fotos: no orçamento fica a referência 'f:...'; a imagem mora no IndexedDB ----------
const vistas = new Map(), embutida = f => typeof f === 'string' && f.startsWith('data:image/');
const foto = f => embutida(f) ? f : vistas.get(f) || '';
const idFoto = async d => 'f:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(d)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
async function guardarFoto(d) { try { const id = await idFoto(d); await guardar('fotos', id, d); vistas.set(id, d); return id; } catch { return d; } }   // sem IndexedDB: fica embutida
async function trazerFotos(refs) { await Promise.all([...new Set(refs)].filter(f => /^f:/.test(f || '') && !vistas.has(f)).map(async f => { const d = await ler('fotos', f).catch(() => 0); if (d) vistas.set(f, d); })); }
new MutationObserver(async () => {
  const im = $$('img[data-foto]:not([src])'); if (!im.length) return;
  await trazerFotos(im.map(i => i.dataset.foto)); im.forEach(i => { i.src = foto(i.dataset.foto) || 'icon.svg'; });
}).observe(document.documentElement, { childList: true, subtree: true });
function refsDe(o) { const s = new Set(); J(o, (k, v) => { if (typeof v === 'string' && v.startsWith('f:')) s.add(v); return v; }); return s; }

async function migrarFotos() {
  const mapa = new Map(); J(S, (k, v) => { if (embutida(v)) mapa.set(v, ''); return v; });
  if (mapa.size) {
    const txt = localStorage.getItem(KEY);
    if (txt && !(velho && txt === bruto)) { await guardaCopia('antes das fotos', txt); if (await lerCopia('antes das fotos') !== txt) throw new Error('a cópia não conferiu'); }   // 1 e 2. cópia integral, conferida
    for (const d of mapa.keys()) { const id = await idFoto(d); await guardar('fotos', id, d); if (await ler('fotos', id) !== d) throw new Error('a foto não conferiu'); vistas.set(id, d); mapa.set(d, id); }   // 3. grava e confere cada uma
  }
  marcar();
  const troca = o => { for (const k in o) { const v = o[k]; if (typeof v === 'string') { if (mapa.has(v)) o[k] = mapa.get(v); } else if (v && typeof v === 'object') troca(v); } };
  if (mapa.size) troca(S);                                                  // 4. só agora troca
  let n = mapa.size; const doOrc = new Map(S.history.flatMap(h => h.calc?.plates || []).map(p => [p.id, p.photo]));
  for (const o of S.orders) for (const p of o.placas || []) if (!p.foto && /^f:/.test(doOrc.get(p.id) || '')) { p.foto = doOrc.get(p.id); n++; }   // pedido antigo ganha a foto da placa
  antes = retrato(S);   // trocar foto por referência não é edição: não ganha data
  if (n) salvar();
  return n;
}
function encolher(blob, max = 1000) {   // imagem de qualquer tipo que o navegador abra → JPEG
  return new Promise((ok, erro) => {
    const im = new Image(), u = URL.createObjectURL(blob);
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg', 0.8));
    };
    im.onerror = () => { URL.revokeObjectURL(u); erro(new Error('Não consegui abrir essa foto.')); };
    im.src = u;
  });
}

// ---------- Só neste aparelho ----------
function pref(chave, valor) {
  let p = {}; try { p = JSON.parse(localStorage.getItem('preco3d.aqui')) || {}; } catch {}
  if (valor === undefined) return p[chave];
  p[chave] = valor; try { localStorage.setItem('preco3d.aqui', J(p)); } catch {}
}
const aparelho = () => /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) ? 'celular' : 'PC';

// ---------- Arquivo de troca e de cópia: tudo, com as fotos dentro. Extensão .txt porque o Chrome recusa compartilhar .json ----------
async function montarArquivo() {
  atualizaRasc();
  const fotos = {}; for (const f of refsDe(S)) { const x = vistas.get(f) || await ler('fotos', f).catch(() => 0); if (x) fotos[f] = x; }
  return new File([J({ app: 'preco3d', v: 2, em: new Date().toISOString(), de: aparelho(), dados: S, fotos })], `preco3d-${agora().slice(0, 16).replace(' ', '-').replace(':', 'h')}-${aparelho()}.txt`, { type: 'text/plain' });
}
async function conferirArquivo(f) {   // lê arquivo novo ou backup antigo; não muda nada
  const ruim = new Error('Este arquivo não é uma cópia do Preço 3D. Procure por preco3d-backup.json.');
  let x, d; try { x = JSON.parse(await f.text()); d = x.app === 'preco3d' ? x.dados : x; } catch { throw ruim; }
  if (!d || !Array.isArray(d.filaments) || !Array.isArray(d.printers)) throw ruim;
  if ((x.v || 1) > 2 || (d.v || 1) > 2) throw new Error('Este arquivo veio de uma versão mais nova. Atualize o app aqui e tente de novo.');
  salvarJa();   // data a última mudança daqui antes de comparar
  try { d = migrar(d); const { resumo, duvidas } = juntar(S, d); return { resumo, duvidas, dados: d, fotos: x.fotos || {}, de: x.de || 'backup antigo', em: x.em || '' }; } catch { throw ruim; }
}
const trocarTudo = v => { for (const l of LISTAS) S[l] = v[l] || []; for (const l in UNICOS) S[l] = v[l] || {}; };
async function sairDoDefeito(v) {     // o texto com defeito vai para as cópias antes de sair do lugar
  try { await guardaCopia('texto com defeito ' + agora(), bruto); } catch { baixar(new File([bruto], 'preco3d-com-defeito.txt')); }
  Object.assign(S, v); antes = retrato(S); estragado = false; pode = true; diaCopiado = agora().slice(0, 10);
}
async function terminar() { await migrarFotos().catch(() => 0); const ok = salvarJa(); redesenhar(); return ok; }
async function aplicarArquivo(c, { trocar = false } = {}) {
  if (!estragado) { atualizaRasc(); marcar(); await guardaCopia(`antes de ${trocar ? 'trocar' : 'juntar'} ${agora()}`, J(S)).catch(() => { if (trocar) throw new Error('Não consegui guardar uma cópia do que está aqui. Nada foi trocado.'); }); }
  const dados = structuredClone(c.dados), semLugar = new Map();
  for (const id in c.fotos) if (/^f:/.test(id) && embutida(c.fotos[id])) try { if (!await ler('fotos', id)) await guardar('fotos', id, c.fotos[id]); } catch { semLugar.set(id, c.fotos[id]); }
  if (semLugar.size) { const poe = o => { for (const k in o) if (typeof o[k] === 'string') { if (semLugar.has(o[k])) o[k] = semLugar.get(o[k]); } else if (o[k] && typeof o[k] === 'object') poe(o[k]); }; poe(dados); }
  if (estragado) await sairDoDefeito(dados);
  else if (trocar) trocarTudo(dados);
  else { marcar(); const r = juntar(S, dados); Object.assign(S, r.S); antes = retrato(S); jogaFora(r.lixo); }
  return terminar();
}
async function voltarPara(chave) {    // voltar é só uma edição grande: ganha data de agora e vence nos outros aparelhos
  const t = await lerCopia(chave); if (!t) throw new Error('Esta cópia não existe mais.');
  const v = migrar(JSON.parse(t));
  if (estragado) await sairDoDefeito(v); else { atualizaRasc(); await guardaCopia('antes de voltar ' + agora(), J(S)); trocarTudo(v); }
  return terminar();
}
