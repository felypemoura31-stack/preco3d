/* v:20261224-093049 */
/* js/juntar.js: datas de cada mudança (carimbar) e junção de dois aparelhos (juntar). Só dados, sem tela.
   Usa de util.js: semAcento. De calculo.js: acerta, vl, recebido, prender, LISTAS_PRECO. Prova: node provas/juntar.teste.js */
const { LISTAS, UNICOS, FABRICA, retrato, carimbar, juntar } = (() => {
const LISTAS = ['filaments', 'insumos', 'discounts', 'printers', 'clients', 'history', 'orders', 'cash', 'perdas', 'contagens'];   // contagens: estoque (Entrega 2), fora do cadastro para uma contagem no celular não desfazer um preço mudado no PC
const UNICOS = { settings: 'cfg', loja: 'loja', mapa: 'mapa' };   // objetos soltos, juntados campo a campo
const POR_CAMPO = new Set([...Object.keys(UNICOS), 'clients', 'orders']);   // o resto anda inteiro (preço e peso do rolo não se separam)
const FABRICA = { kwh: 1.17, machine: 3.47, labor: 0, fail: 5, maint: 15, finish: 10, density: 1.24, infill: 15, margin: 100, fee: 0 };
const J = JSON.stringify;
const nomeIgual = s => semAcento(s || '').replace(/\s+/g, ' ').trim();
// dois registros com ids diferentes que são a mesma coisa (impressora de fábrica, filamento digitado nos dois, orçamento aprovado nos dois)
const MESMO = {
  filaments: r => J([nomeIgual(r.name), r.material, r.color, r.price, r.weight]), insumos: r => J([nomeIgual(r.name), r.price, r.qty]),
  discounts: r => J([nomeIgual(r.name), r.pct]), printers: r => J([nomeIgual(r.name), r.watts]), clients: r => nomeIgual(r.cname), orders: r => r.budgetId || ''
};

// ---------- carimbar: chamado só dentro de save(). Descobre sozinho o que mudou, foi criado ou apagado ----------
function retrato(S) {
  const m = new Map(Object.entries(UNICOS).map(([l, id]) => [id, [l, J(S[l] || {})]]));
  for (const l of LISTAS) for (const r of S[l] || []) m.set(r.id, [l, J(r)]);
  return m;
}
function carimbar(S, antes, hora = Date.now()) {
  S.alt ||= {}; S.fora ||= {};
  const agora = retrato(S), lixo = []; let t = 0;
  const T = () => t || (t = S.rel = Math.max(hora, (S.rel || 0) + 1));   // relógio que nunca anda para trás, mesmo com hora errada no aparelho
  for (const [id, [l, txt]] of agora) {
    const a = antes.get(id);
    if (a && a[1] === txt) continue;
    if (l === 'orders') for (const p of JSON.parse(txt).pagtos || []) if (p.id && S.fora[p.id] > (S.alt[p.id] || 0)) S.alt[p.id] = T();   // pagamento que voltou (Desfazer, Lixeira, cópia) vale mais que o apagado
    if (a && l === 'orders') { const ids = new Set((JSON.parse(txt).pagtos || []).map(p => p.id)); for (const p of JSON.parse(a[1]).pagtos || []) if (p.id && !ids.has(p.id)) S.fora[p.id] = T(); }   // pagamento desfeito não volta do outro aparelho
    if (a && POR_CAMPO.has(l)) {
      const v = JSON.parse(a[1]), n = JSON.parse(txt);
      for (const k of new Set([...Object.keys(v), ...Object.keys(n)])) if (J(v[k]) !== J(n[k])) S.alt[id + '.' + k] = T();
    } else S.alt[id] = T();
  }
  for (const [id, [l, txt]] of antes) if (!agora.has(id)) { const r = JSON.parse(txt); S.fora[id] = T(); if (l === 'orders') for (const p of r.pagtos || []) if (p.id) S.fora[p.id] = T(); delete S.alt[id]; for (const k in r) delete S.alt[id + '.' + k]; lixo.push({ t, l, r }); }
  return { antes: agora, lixo };
}

// ---------- juntar(A = este aparelho, B = o que chegou) ----------
const maior = (a = {}, b = {}) => { const o = { ...a }; for (const k in b) if (!(o[k] >= b[k])) o[k] = b[k]; return o; };
const prova = (l, r, k) => Date.parse(l === 'history' ? r.edited || r.date : l === 'cash' ? r.date : l === 'orders' ? (k === 'pronto' || k === 'prontoEm' ? r.prontoEm : k === 'pago' || k === 'pagoEm' ? r.pagoEm : r.approved) : '') || 0;   // data para registro antigo sem carimbo
const quando = (S, l, r, k) => Math.max(S.alt?.[r.id + '.' + k] || 0, S.alt?.[r.id] || 0) || prova(l, r, k);   // a maior: quando dois ids viram um, a data do registro pode ser mais nova que a do campo
const ultima = (S, l, r) => POR_CAMPO.has(l) ? Math.max(...Object.keys(r).map(k => quando(S, l, r, k))) : quando(S, l, r);

function trocaIds(S, mapa) {
  if (!Object.keys(mapa).length) return S;
  const chaves = o => { const n = {}; for (const k in o) { const i = k.indexOf('.'), id = i < 0 ? k : k.slice(0, i), q = (mapa[id] || id) + (i < 0 ? '' : k.slice(i)); n[q] = Math.max(n[q] || 0, o[k]); } return n; };
  const N = JSON.parse(J({ ...S, alt: 0, fora: 0 }), (k, v) => typeof v === 'string' && Object.hasOwn(mapa, v) ? mapa[v] : v);
  N.alt = chaves(S.alt || {}); N.fora = chaves(S.fora || {});
  return N;
}

function juntar(A, B) {
  // 1. mesma coisa com ids diferentes: todos passam a usar o menor id
  const mapa = {}, cancelados = new Set([...A.orders || [], ...B.orders || []].filter(o => o.cancelado).map(o => o.id));   // cancelado não se mistura com o pedido novo do mesmo orçamento
  for (const l in MESMO) {
    const g = new Map();
    for (const r of [...(A[l] || []), ...(B[l] || [])]) { const k = MESMO[l](r); if (!k || cancelados.has(r.id)) continue; g.has(k) || g.set(k, new Set()); g.get(k).add(r.id); }
    for (const ids of g.values()) if (ids.size > 1) { const [fica, ...saem] = [...ids].sort(); for (const s of saem) mapa[s] = fica; }
  }
  A = trocaIds(A, mapa); B = trocaIds(B, mapa);

  const R = { ...A, alt: maior(A.alt, B.alt), fora: maior(A.fora, B.fora), rel: Math.max(A.rel || 0, B.rel || 0) };
  const lixo = [], duvidas = [], resumo = {}, depois = R.rel + 1;   // depois: data do que a própria junção decide, igual nos dois aparelhos
  const vale = p => !(R.fora[p.id] > (R.alt[p.id] || 0)), dia = p => new Date(p.em).toDateString();
  function repetidos(o, x, y) {   // o mesmo dinheiro marcado nos dois aparelhos: mesmo valor e dia, e os dois juntos passam do combinado
    const so = (z, w) => o.pagtos.filter(p => (z.pagtos || []).some(q => q.id === p.id) && !(w.pagtos || []).some(q => q.id === p.id));
    for (;;) {
      const sobra = recebido(o) - vl(o) >= 0.01, meus = so(x, y), dela = so(y, x), par = meus.flatMap(p => dela.filter(q => p.v > 0 && (sobra || cent(p.v) === cent(o.entrada || 0)) && cent(p.v) === cent(q.v) && dia(p) === dia(q)).map(q => [p.id, q.id].sort())).sort((p, q) => p.join() < q.join() ? -1 : 1)[0];
      if (!par) return;
      o.pagtos = o.pagtos.filter(p => p.id !== par[1]); R.fora[par[1]] = R.rel = depois;
    }
  }
  const conta = (l, q) => { (resumo[l] ||= { novos: 0, trocados: 0, apagados: 0 })[q]++; };
  // true = vale o de B. Tem que dar o mesmo resultado nos dois aparelhos, por isso o empate não pode ser "fica o meu"
  const valeB = (l, id, k, va, vb, da, db) => {
    if (da !== db) return db > da;
    if (l === 'settings') { if (J(va) === J(FABRICA[k])) return true; if (J(vb) === J(FABRICA[k])) return false; }   // valor de fábrica perde para valor digitado
    if (!da && l !== 'orders' && l !== 'mapa') duvidas.push({ l, id, k, a: va, b: vb });   // sem data dos dois lados e diferente: a tela pergunta
    return J(vb) > J(va);
  };
  const campos = (l, x, y) => {
    const r = {};
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (J(x[k]) === J(y[k])) { r[k] = x[k]; continue; }
      const b = valeB(l, x.id, k, x[k], y[k], quando(A, l, x, k), quando(B, l, y, k)), v = b ? y[k] : x[k];
      if (l === 'orders' && k === 'pagtos') {   // recebeu parte no PC e parte no celular: valem as duas
        const p = new Map([...(b ? x : y).pagtos || [], ...(b ? y : x).pagtos || []].map(z => [z.id, z]));
        r.pagtos = [...p.values()].filter(vale).sort((p, q) => String(p.em).localeCompare(String(q.em)) || (p.id < q.id ? -1 : 1));
      } else if (v !== undefined) r[k] = v;
    }
    if (l === 'orders' && r.pagtos) { repetidos(r, x, y); if (r.cancelado) r.valor = cent(recebido(r)); acerta(r); }
    return r;
  };

  // 2. lista por lista
  const sairam = [];
  for (const l of LISTAS) {
    const a = new Map(), b = new Map(), sai = [];
    for (const r of A[l] || []) a.set(r.id, a.has(r.id) && ultima(A, l, a.get(r.id)) > ultima(A, l, r) ? a.get(r.id) : r);
    for (const r of B[l] || []) b.set(r.id, b.has(r.id) && ultima(B, l, b.get(r.id)) > ultima(B, l, r) ? b.get(r.id) : r);
    for (const id of new Set([...a.keys(), ...b.keys()])) {
      const x = a.get(id), y = b.get(id);
      let r = x || y;
      if (x && y && J(x) !== J(y)) r = POR_CAMPO.has(l) ? campos(l, x, y) : valeB(l, id, '', x, y, quando(A, l, x), quando(B, l, y)) ? y : x;
      const viva = Math.max(x ? ultima(A, l, x) : 0, y ? ultima(B, l, y) : 0);
      const saiu = (R.fora[id] || 0) > viva, pagos = saiu && l === 'orders' ? (r.pagtos || []).filter(p => p.id && vale(p)) : [], ficou = cent(pagos.reduce((t, p) => t + p.v, 0));
      if (ficou > 0) { acerta(r = { ...r, pagtos: pagos, valor: ficou, cost: r.pronto ? r.cost : 0, cancelado: r.cancelado || new Date(R.fora[id]).toISOString() }); for (const k of ['cancelado', 'valor', 'cost', 'pagtos']) R.alt[id + '.' + k] = R.rel = depois; }   // cancelado num lado, sem saber que o outro recebeu: o dinheiro entrou de verdade
      else if (saiu) { if (LISTAS_PRECO.includes(l)) sairam.push([l, r]); if (x) { lixo.push({ l, r: x, m: 'apagado no outro aparelho' }); conta(l, 'apagados'); } continue; }   // apagado depois da última mudança: não volta
      if (!x) conta(l, 'novos');
      else if (J(r) !== J(x)) { lixo.push({ l, r: x, m: 'trocado ao juntar' }); conta(l, 'trocados'); }
      sai.push(r);
    }
    // ordem igual nos dois aparelhos: o id começa pela data de criação
    R[l] = sai.sort(l === 'history' ? (p, q) => q.date.localeCompare(p.date) || (p.id < q.id ? -1 : 1) : l === 'clients' ? (p, q) => p.cname.localeCompare(q.cname, 'pt-BR') || (p.id < q.id ? -1 : 1) : (p, q) => p.id < q.id ? -1 : 1);
  }

  R.history = R.history.map(h => {
    if (!h.rasc) return h;
    const n = JSON.parse(J(h)); let prendeu = false;
    if (n.corrige && !R.history.some(o => o.id === n.corrige)) { delete n.corrige; delete n.viu; }   // o original foi apagado: a correção vira um orçamento comum
    if (n.calc) for (const [l, r] of sairam) prendeu = prender(n.calc, l, r) || prendeu;
    if (prendeu) R.alt[n.id] = R.rel = depois;
    return n;
  });

  // 3. ajustes, loja e de/para de filamentos, campo a campo
  for (const [l, uid] of Object.entries(UNICOS)) {
    const { id, ...st } = campos(l, { ...A[l], id: uid }, { ...B[l], id: uid });
    if (J(st) !== J(A[l] || {})) conta(l, 'trocados');
    R[l] = st;
  }
  const vivos = new Set([...Object.values(UNICOS), ...LISTAS.flatMap(l => R[l].map(r => r.id)), ...R.orders.flatMap(o => (o.pagtos || []).map(p => p.id))]);
  for (const k in R.alt) if (!vivos.has(k.split('.')[0])) delete R.alt[k];   // data de quem foi apagado não serve mais: quem manda é R.fora
  return { S: R, lixo, duvidas, resumo };
}
return { LISTAS, UNICOS, FABRICA, retrato, carimbar, juntar };
})();
