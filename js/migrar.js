/* v:20261224-093049 */
/* js/migrar.js: estado inicial, migração dos dados antigos e a cópia do orçamento que vai para o pedido. Só dados, sem tela.
   Usa de util.js: uid, num, cent, semAcento. De calculo.js: compute, faltas, dIds, normPlates, baseDoResultado, NEUTRO. De juntar.js: FABRICA.
   Prova: node provas/migrar.teste.js */
const OBS = ['O tempo de impressão é uma estimativa e pode aumentar por causa de falhas durante a impressão.',
  'O consumo de material pode variar por causa de suportes, purga e possíveis falhas.',
  'O tamanho final da peça pode sofrer alterações caso ela dependa de montagem ao final da impressão.'];
const padrao = () => ({
  v: 2, filaments: [], insumos: [], discounts: [], printers: [{ id: uid(), name: 'Bambu Lab A1', watts: 120 }], settings: { ...FABRICA, ...NEUTRO },
  loja: { nome: 'π3D - Impressão 3D', fone: '', insta: '', cidade: '', retirada: '', garantia: '', pagamento: '', prazo: '', validade: '', obs: [...OBS], textos: {} },
  mapa: {}, history: [], orders: [], clients: [], cash: [], perdas: [], contagens: [], alt: {}, fora: {}, rel: 0
});
const calcVazio = () => ({ name: '', printer: '', qty: 1, plates: [], discs: [], ins: [], work: '', extra: '', frete: '', target: '', cname: '', phone: '', email: '', addr: '', dims: '', photos: [] });

// cadastra ou completa pelo nome, sem diferenciar maiúscula nem acento; campo vazio nunca apaga o que já estava guardado
function salvarCliente(c) {
  const nome = (c.cname || '').trim(); if (!nome) return null;
  const novo = Object.fromEntries([['phone', c.phone], ['email', c.email], ['addr', c.addr]].filter(([, v]) => (v || '').trim()));
  let x = S.clients.find(x => semAcento(x.cname) === semAcento(nome));
  if (x) Object.assign(x, novo); else S.clients.push(x = { id: uid(), cname: nome, phone: '', email: '', addr: '', ...novo });
  S.clients.sort((a, b) => a.cname.localeCompare(b.cname, 'pt-BR'));
  return x;
}

/* O pedido leva a própria cópia: apagar ou mudar o orçamento não muda a produção nem o caixa. Valores por peça.
   Foto só por referência ("f:..."): copiar a imagem inteira dobraria o tamanho dos dados. Sem foto aqui, procure no orçamento a placa de mesmo id. */
const GUARDA = ['qty', 'hours', 'grams', 'material', 'failure', 'energy', 'machine', 'maint', 'insumoCost', 'finish', 'extra', 'labor', 'fee', 'gross', 'price', 'frete', 'printerName'];
function copiaParaPedido(h) {
  const c = h.calc || {}, r = h.r, ps = r.plates || [{ name: 'Peça inteira', hours: r.hours, grams: r.grams, mats: r.mats || [], cost: r.cost - (r.labor || 0) - (r.extra || 0) - (r.insumoCost || 0) }];
  const g = {}, fil = m => S.filaments.find(f => f.id === m.id || (!m.id && f.name === m.name)) || {};
  const placas = ps.map((p, i) => { const x = (c.plates || [])[i] || {};
    return { id: x.id || uid(), name: p.name, foto: /^f:/.test(x.photo) ? x.photo : '', horas: p.hours, gramas: p.grams, rende: p.rende || 1, imp: p.printerName || r.printerName || '', cost: p.cost,
      mats: p.mats.map(m => { const f = fil(m), t = m.type || f.material || ''; g[t] = (g[t] || 0) + m.g; return { id: m.id || f.id || '', name: m.name, type: t, color: m.color || f.color || '', g: m.g }; }) }; });
  const resumo = Object.fromEntries(GUARDA.filter(k => r[k] !== undefined).map(k => [k, r[k]]));
  resumo.mat = Object.keys(g).sort((a, b) => g[b] - g[a])[0] || '';   // material com mais gramas
  return { name: h.name, client: (c.cname || '').trim(), fone: c.phone || '', total: r.total ?? r.price, cost: r.cost * (r.qty || 1), qty: r.qty || 1,
    placas, ins: (r.insumos || []).map(x => ({ id: x.id || '', name: x.name, q: x.q, pp: !!x.pp })), r: resumo };
}

const temConteudo = c => !!((c.name || '').trim() || (c.cname || '').trim() || num(c.target) || num(c.frete) || num(c.work) || num(c.extra) || num(c.workPp) || num(c.extraPp) || (c.ins || []).length || (c.photos || []).length
  || (c.plates || []).some(p => num(p.h) || num(p.m) || p.photo || p.arq || p.lines.some(l => num(l.g))));

/* Cópia da versão 2 com registro incompleto (arquivo estragado): completa o que faltar, para nenhuma tela cair. Em dado bom não muda nada. */
const FORMA = { filaments: { name: 'Filamento', material: '', price: 0, weight: 1000 }, insumos: { name: 'Insumo', price: 0, qty: 1 }, discounts: { name: 'Desconto', pct: 0 }, printers: { name: 'Impressora', watts: 0 }, clients: { cname: 'Sem nome' },
  history: { name: 'Sem nome' }, orders: { name: 'Sem nome', total: 0, cost: 0 }, cash: { desc: '', value: 0 }, perdas: {}, contagens: {} };
const ehObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
function completar(o, forma) {
  for (const k in forma) { const v = o[k], numero = typeof forma[k] === 'number'; if (numero ? !Number.isFinite(v) : typeof v !== 'string') o[k] = numero ? num(v) || forma[k] : typeof v === 'number' ? String(v) : forma[k]; }
  return o;
}
function consertar(S) {   // devolve os orçamentos que precisaram de conserto na conta
  const ruins = new Set(), data = v => typeof v === 'string' && !isNaN(Date.parse(v)) ? v : new Date().toISOString();
  completar(S.settings, FABRICA); if (!Number.isFinite(S.settings.minPedido)) S.settings.minPedido = 0;
  if (!ehObj(S.loja.textos)) S.loja.textos = {}; if (!Array.isArray(S.loja.obs)) S.loja.obs = [...OBS];
  for (const k of ['mapa', 'alt', 'fora']) if (!ehObj(S[k])) S[k] = {};
  for (const l in FORMA) S[l] = (Array.isArray(S[l]) ? S[l] : []).filter(ehObj).map(r => { r.id ||= uid(); return completar(r, FORMA[l]); });
  for (const x of S.cash) x.date = data(x.date);
  for (const o of S.orders) for (const k of ['pagtos', 'placas']) if (o[k] !== undefined && !Array.isArray(o[k])) delete o[k];
  for (const h of S.history) {
    h.date = data(h.date);
    if (!ehObj(h.r)) { h.r = {}; ruins.add(h); }
    if (h.r.total === undefined && h.r.price !== undefined) h.r.total = h.r.price;
    if (!Number.isFinite(h.r.total)) { h.r.total = num(h.r.total); ruins.add(h); }
    if (h.calc === undefined || h.calc === null) { if (h.rasc) { h.calc = {}; ruins.add(h); } else continue; }
    const c = h.calc = ehObj(h.calc) ? h.calc : {};
    if (!Array.isArray(c.plates) || !c.plates.length || c.plates.some(p => !ehObj(p) || !Array.isArray(p.lines) || p.lines.some(l => !ehObj(l)))) {
      ruins.add(h); c.plates = (Array.isArray(c.plates) ? c.plates : []).filter(ehObj).map(p => ({ ...novaPlaca(), ...p, lines: Array.isArray(p.lines) ? p.lines.filter(ehObj) : novaPlaca().lines })); normPlates(c);
    }
    for (const p of c.plates) if (typeof p.name !== 'string') p.name = String(p.name ?? '');
    for (const k of ['name', 'cname', 'phone', 'email', 'addr', 'dims']) if (typeof c[k] !== 'string') c[k] = ehObj(c[k]) ? '' : String(c[k] ?? '');
    for (const k of ['discs', 'ins', 'photos']) if (c[k] !== undefined && !Array.isArray(c[k])) c[k] = [];
  }
  return ruins;
}

/* Devolve um estado completo da versão 2. Aceita qualquer época (e null). Só acrescenta: nenhum campo antigo é apagado, a não ser S.calc, que vira rascunho. */
function migrar(d) {
  const guarda = typeof S === 'undefined' ? undefined : S;
  try {
    S = Object.assign(padrao(), structuredClone(d || {}));
    S.settings = { ...FABRICA, ...NEUTRO, ...S.settings }; S.loja = { ...padrao().loja, ...S.loja };
    if (!S.printers.length) S.printers = padrao().printers;
    if (!d) S.viuNovidade = S.avisoStl = 1;   // quem começa agora não viu a versão antiga: sem aviso de mudança
    if (!d) return S;
    const nova = d.v >= 2, ruins = nova ? consertar(S) : new Set(), volta = nova && !!d.calc;   // volta: a versão antiga usou dados da nova; ela sempre deixa um S.calc
    if (nova && !volta && !ruins.size) return S;
    const cara = c => JSON.stringify([c.name, c.cname, String(c.qty || 1), String(c.target), c.plates.map(({ id, ...p }) => p)]), salvos = new Set();
    const arruma = c => { const discs = dIds(c); c = { ...calcVazio(), ...c, discs }; delete c.disc; normPlates(c); c.plates.forEach(p => { p.id ||= uid(); p.lines ||= []; }); return c; };
    for (const h of S.history) {
      if (nova && !volta && !ruins.has(h)) continue;
      const total = h.r.total ??= h.r.price; h.r.qty ??= 1;
      if (!h.calc) continue;
      if (nova && h.rasc) { h.calc = arruma(h.calc); if (ruins.has(h)) h.r = compute(h.calc); salvos.add(cara(h.calc)); continue; }
      if (nova && h.calc.base && Math.abs(compute(h.calc).total - total) < 0.005) { salvos.add(cara(h.calc)); continue; }   // já tem os preços do dia
      if (nova) delete h.calc.base;                                                   // salvo de novo na antiga: estes preços do dia não são os do total
      const c = h.calc = arruma(h.calc); salvos.add(cara(c));
      if (!num(c.target) && !(h.r.discPct > 0)) c.discs = [];                       // desconto que não entrou no preço guardado não entra agora
      c.base ||= baseDoResultado(h);
      for (const f of faltas(c)) (c.plates[f.n].sem ||= {})[f.tipo] = 1;            // já foi vendido assim: não perguntar de novo
      if (Math.abs(compute(c).total - total) > 0.005) { c.target = String(cent(total)); c.fixado = 1; }   // não deu para refazer a conta: o total guardado vale
    }
    if (d.calc) {   // o que estava aberto na calculadora vira rascunho, a não ser que já esteja salvo
      const c = arruma(d.calc);
      if (!S.printers.some(p => p.id === c.printer)) c.printer = S.printers[0].id;
      c.discs = c.discs.filter(id => S.discounts.some(x => x.id === id));
      if (temConteudo(c) && !salvos.has(cara(c))) S.history.unshift({ id: uid(), date: new Date().toISOString(), name: (c.name || '').trim() || 'Sem nome', rasc: true, calc: c, r: compute(c) });
    }
    delete S.calc;
    for (const o of S.orders) {
      const h = S.history.find(h => h.id === o.budgetId);
      if (nova && o.placas) {                                                         // a antiga só marca "pago": os pagamentos têm de dizer o mesmo
        if (volta && o.pagtos && !!o.pago !== !aReceber(o)) { if (o.pago) o.pagtos.push({ id: uid(), v: cent(aReceber(o)), em: o.pagoEm || new Date().toISOString() }); else o.pagtos = []; }
        continue;
      }
      if (!o.approved) { const t = parseInt(String(o.id).slice(0, -4), 36), d = h ? h.date : t > 15e11 && t < 4e12 && new Date(t).toISOString(); if (d) o.approved = d; }   // sem data nenhuma: a do orçamento, ou a que está dentro do id
      if (!o.placas) { const { total, cost, name, client, ...x } = h ? copiaParaPedido(h) : { qty: 1, placas: [], ins: [], fone: '' }; Object.assign(o, x); }   // valor, custo e nome do pedido continuam os dele
      o.entregue = o.entregue || !!(o.pronto && o.pago);                              // na regra antiga já tinha saído da fila
    }
    if (!S.clientesSeed) { [...S.history].reverse().forEach(h => { if (h.calc) salvarCliente(h.calc); }); S.clientesSeed = true; }
    S.v = 2;
    return S;
  } finally { S = guarda; }
}
