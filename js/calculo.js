/* v:20261224-093049 */
/* js/calculo.js: o preço. Só contas: lê S e devolve números; não mexe em tela, data nem gravação.
   Usa de util.js: num, cent, uid. Prova: node provas/calculo.teste.js (ouro.json, 600 casos, e os exemplos do PLANO). */

// ajustes que não existiam: valem isto em orçamento salvo antes deles
const NEUTRO = { minPedido: 0, round: '', falhaTudo: false };
const PASSO = { '0.9': [1, 0.9], '4.9': [5, 4.9], '5': [5, 0] };   // [de quanto em quanto, final]
const sobePara = (v, r) => { const p = PASSO[r]; return p ? cent(Math.ceil((v - p[1]) / p[0] - 1e-9) * p[0] + p[1]) : v; };

const novaPlaca = () => ({ id: uid(), name: '', h: '', m: '', lines: [{ fil: '', g: '' }] });
const nomePlaca = (p, i) => (p.name || '').trim() || 'Placa ' + (i + 1);
const dIds = c => c.discs || (c.disc ? [c.disc] : []);   // aceita o formato antigo, de um desconto só
// orçamento antigo tinha um tempo e um material só: vira uma placa
function normPlates(c) {
  if (!c.plates || !c.plates.length) c.plates = [{ ...novaPlaca(), h: c.h || '', m: c.m || '', lines: c.lines && c.lines.length ? c.lines : novaPlaca().lines }];
  delete c.h; delete c.m; delete c.lines;
}

/* Preços do dia: c.base = { em, settings, printers, filaments, insumos, discounts }. Com base.settings, está congelado.
   Sem settings, a base só guarda o que foi apagado do cadastro, e o resto segue os preços de hoje. */
const LISTAS_PRECO = ['printers', 'filaments', 'insumos', 'discounts'];
const congelado = c => !!(c.base && c.base.settings);
const achar = (c, k, id) => { const da = l => (l || []).find(x => x.id === id), b = da(c.base && c.base[k]); return congelado(c) ? b || da(S[k]) : da(S[k]) || b; };   // solto: o cadastro vale mais (item apagado e devolvido volta a seguir o preço de hoje)
function prender(c, k, x) {   // x saiu do cadastro: o rascunho que usa continua com ele. true = guardou
  if (((c.base && c.base[k]) || []).some(y => y.id === x.id) || !JSON.stringify(c).includes(JSON.stringify(x.id))) return false;
  c.base = { ...c.base, [k]: [...((c.base && c.base[k]) || []), { ...x }] }; return true;
}
function fotoPrecos(c) {   // só o que este orçamento usa; se já tinha preços do dia, mantém
  const usa = (k, ids) => [...new Set(ids)].map(id => achar(c, k, id)).filter(Boolean).map(x => ({ ...x }));
  return { em: congelado(c) ? c.base.em : new Date().toISOString(), settings: { ...(congelado(c) ? c.base.settings : S.settings) },
    printers: usa('printers', [c.printer, ...c.plates.map(p => p.imp)]), filaments: usa('filaments', c.plates.flatMap(p => p.lines.map(l => l.fil))),
    insumos: usa('insumos', (c.ins || []).map(x => x.id)), discounts: usa('discounts', dIds(c)) };
}
function soltar(c) {   // volta a seguir os preços de hoje, sem perder o que já foi apagado do cadastro
  const b = {};
  for (const k of LISTAS_PRECO) { const some = ((c.base || {})[k] || []).filter(x => !S[k].some(y => y.id === x.id)); if (some.length) b[k] = some; }
  if (Object.keys(b).length) c.base = b; else delete c.base;
  return c;
}
const totalDeHoje = c => compute(soltar(structuredClone(c))).total;
// orçamento salvo antes de existir "base": os preços do dia saem do próprio resultado guardado
function baseDoResultado(h) {
  const r = h.r, c = h.calc, hoje = { ...S.settings, ...NEUTRO }, div = (a, b, padrao) => (b ? a / b : padrao);
  const casar = (itens, feitos, igual, monta) => { let j = 0; const out = []; for (const x of itens) { const y = (feitos || [])[j]; if (y && igual(x, y)) { out.push(monta(x, y)); j++; } } return out; };
  const linhas = c.plates.flatMap(p => p.lines).filter(l => l.fil && num(l.g)), imp = S.printers.find(p => p.id === c.printer);
  const ids = dIds(c), descontos = r.discList || (r.discPct ? [{ name: 'Desconto', pct: r.discPct }] : []);
  // versão sem manutenção e acabamento separados: o que sobra do custo vai para manutenção
  const maint = r.maint ?? r.cost - ['material', 'energy', 'machine', 'labor', 'extra', 'failure', 'insumoCost'].reduce((a, k) => a + (r[k] || 0), 0);
  return {
    em: h.edited || h.date,
    settings: { ...hoje,
      kwh: div(r.energy, r.kWh, hoje.kwh), machine: div(r.machine, r.hours, hoje.machine), labor: div(r.labor, num(c.work) / 60, hoje.labor),
      maint: 100 * div(maint, r.material, hoje.maint / 100), finish: 100 * div(r.finish || 0, r.material, hoje.finish / 100), fail: 100 * div(r.failure, r.material, hoje.fail / 100),
      margin: 100 * div(r.profit, r.cost, hoje.margin / 100), fee: 100 * div(r.fee, r.gross ?? r.price, hoje.fee / 100) },
    printers: c.printer ? [{ id: c.printer, name: r.printerName, watts: 1000 * div(r.kWh, r.hours, (imp ? imp.watts : 0) / 1000) }] : [],
    filaments: casar(linhas, r.mats, (l, m) => Math.abs(num(l.g) - m.g) < 1e-9, (l, m) => { const f = S.filaments.find(x => x.id === l.fil) || {}; return { id: l.fil, name: m.name, material: f.material || '', color: f.color || '', price: m.cost / m.g, weight: 1 }; }),
    insumos: casar((c.ins || []).filter(x => num(x.q)), r.insumos, (x, i) => num(x.q) === i.q, (x, i) => ({ id: x.id, name: i.name, price: i.unit, qty: 1 })),
    discounts: descontos.length === ids.length ? descontos.map((d, i) => ({ id: ids[i], name: d.name, pct: d.pct })) : []
  };
}

function compute(c) {
  const st = { ...NEUTRO, ...(congelado(c) ? c.base.settings : S.settings) };
  const qty = Math.max(1, Math.floor(num(c.qty)) || 1);
  const p = Math.min(st.fail, 90) / 100, refazer = p / (1 - p);          // tentativas perdidas por peça boa
  const plates = c.plates.map((pl, i) => {
    const imp = achar(c, 'printers', pl.imp) || achar(c, 'printers', c.printer);
    const rende = Math.max(1, Math.floor(num(pl.rende)) || 1);           // peças que saem desta placa
    const hours = (num(pl.h) + num(pl.m) / 60) / rende;
    const mats = [];
    for (const l of pl.lines) {
      const f = achar(c, 'filaments', l.fil), g = num(l.g) / rende;
      if (f && g) mats.push({ id: f.id, name: f.name, type: f.material, color: f.color, g, cost: g * (f.price / f.weight) });
    }
    const material = mats.reduce((a, x) => a + x.cost, 0);
    const kWh = imp ? (imp.watts / 1000) * hours : 0;
    const uso = kWh * st.kwh + hours * st.machine;
    const failure = st.falhaTudo ? (material + uso) * refazer : material * (st.fail / 100);
    const cost = material * (1 + (st.maint + st.finish) / 100) + uso + failure;
    return { name: nomePlaca(pl, i), rende, hours, grams: mats.reduce((a, x) => a + x.g, 0), mats, material, kWh, failure, cost, printerName: imp ? imp.name : '' };
  });
  const sum = k => plates.reduce((a, x) => a + x[k], 0);
  const hours = sum('hours'), material = sum('material'), grams = sum('grams'), kWh = sum('kWh'), failure = sum('failure');
  const mats = plates.flatMap(x => x.mats);
  const insumos = (c.ins || []).map(x => {
    const i = achar(c, 'insumos', x.id), q = num(x.q);
    if (!i || !q || !i.qty) return null;
    const unit = i.price / i.qty;
    return { id: i.id, name: i.name, q, pp: !!x.pp, unit, cost: q * unit / (x.pp ? qty : 1) };   // pp: conta uma vez no pedido, dividido pelas peças
  }).filter(Boolean);
  const insumoCost = insumos.reduce((a, x) => a + x.cost, 0);
  const energy = kWh * st.kwh, machine = hours * st.machine;
  const labor = (num(c.work) + num(c.workPp) / qty) / 60 * st.labor;     // workPp: minutos uma vez no pedido
  const extra = num(c.extra) + num(c.extraPp) / qty;                     // extraPp: reais uma vez no pedido
  const maint = material * (st.maint / 100), finish = material * (st.finish / 100);
  const cost = material + energy + machine + labor + extra + maint + finish + failure + insumoCost;
  const margin = c.margin === undefined || c.margin === '' ? st.margin : num(c.margin);   // lucro só deste orçamento
  const profit = cost * (margin / 100);
  const subtotal = (cost + profit) * (1 + num(c.pressa) / 100);
  const feePct = Math.min(st.fee, 95) / 100;
  const normal = subtotal / (1 - feePct);
  const frete = num(c.frete), target = num(c.target);
  let discs = target ? [] : dIds(c).map(id => achar(c, 'discounts', id)).filter(Boolean);   // vários descontos somam, até 100%
  let discPct = Math.min(discs.reduce((a, d) => a + d.pct, 0), 100);
  const cheio = normal - normal * discPct / 100;
  const minimo = c.semMin || target ? 0 : num(st.minPedido) / qty;
  const noMinimo = cheio > 0 && cheio < minimo;
  const passo = c.round ?? st.round;
  // com desconto só arredonda de 1 em 1 real: subir muito e mostrar "10% off" seria desconto de mentira
  const price = cheio ? sobePara(noMinimo ? minimo : cheio, passo && discPct && !noMinimo ? '0.9' : passo) : 0;
  const lift = cheio ? price / (noMinimo ? normal : cheio) : 1;          // 1 = não mexeu
  if (noMinimo) { discs = []; discPct = 0; }                             // no mínimo do pedido o desconto não entra
  const gross = normal * lift;                                           // sobe junto: no PDF, unitário menos desconto continua dando o total
  const fee = gross - gross * (1 - feePct);
  const discount = gross * discPct / 100;
  const discList = discs.map(d => ({ name: d.name, pct: d.pct, value: gross * d.pct / 100 }));
  const rawTotal = cheio * qty + frete, total = target || price * qty + frete;
  const unit = target ? (target - frete) / qty : price;
  const adj = total - rawTotal;
  const k = cost ? (target ? unit : gross) / cost : 0;
  [...plates, ...insumos].forEach(x => { x.price = x.cost * k; });       // preço na proporção do custo
  const restPrice = (labor + extra + insumoCost) * k;
  // só para o dono: o que sobra de verdade depois de frete, taxa e desconto
  const sobra = unit * qty * (1 - feePct) - cost * qty, piso = cost * qty / (1 - feePct) + frete;
  return { plates, restPrice, hours, grams, kWh, mats, insumos, insumoCost, material, energy, machine, labor, extra, maint, finish, failure, cost, profit, fee, gross, discPct, discount, discList, price, unit, qty, frete, total, adj, target,
    margin, feePct, sobra, piso, sobraHora: hours ? sobra / (hours * qty) : 0, noMinimo, printerName: [...new Set(plates.map(x => x.printerName))].filter(Boolean).join(' + ') };
}
// lucro (%) que leva o preço por peça até P, sem mexer em desconto, pressa e taxa (o preço é linear no lucro)
const lucroPara = (c, P) => { const z = compute({ ...c, margin: 0, round: '', semMin: true, target: '' }).price; return z ? (P / z - 1) * 100 : 0; };

/* O preço de cada placa que o cliente pode ver: soma exatamente o preço da peça. Insumos, mão de obra e outros vão dentro das placas:
   uma linha só deles entregaria a margem (o cliente sabe quanto custa um ímã). A sobra de centavos fica na placa mais cara. */
function precosCliente(r) {
  const unit = cent(r.target ? r.unit : r.gross), custo = r.plates.reduce((a, p) => a + p.cost, 0);
  const v = r.plates.map(p => cent(custo ? unit * p.cost / custo : unit / r.plates.length)), i = v.indexOf(Math.max(...v));
  v[i] = cent(v[i] + unit - v.reduce((a, x) => a + x, 0));
  return v;
}

/* O que falta para o preço ficar certo. pl.sem = { tempo: 1 } quer dizer "ele sabe e aceitou assim". */
function faltas(c) {
  return c.plates.flatMap((p, n) => {
    const usadas = p.lines.filter(l => num(l.g) || l.fil), f = [];
    if (!num(p.h) && !num(p.m)) f.push('tempo');
    if (!usadas.some(l => num(l.g))) f.push('gramas');
    if (usadas.some(l => num(l.g) && !achar(c, 'filaments', l.fil))) f.push('filamento');
    if (p.modelo && !p.imp) f.push('impressora');
    return f.filter(t => !(p.sem || {})[t]).map(tipo => ({ n, tipo }));
  });
}
const FALTA = { tempo: 'Falta o tempo', gramas: 'Faltam os gramas', filamento: 'Falta o filamento', impressora: 'Falta a impressora' };
/* Mesma ordem em que a tela Peça pergunta: números, impressora, filamento. */
const textoFalta = c => { const t = faltas(c), f = t.find(x => x.tipo === 'tempo' || x.tipo === 'gramas') || t.find(x => x.tipo === 'impressora') || t[0]; return f ? FALTA[f.tipo] + (c.plates.length > 1 ? ' da ' + nomePlaca(c.plates[f.n], f.n) : '') : ''; };
const temEstimativa = c => c.plates.some(p => p.est);

/* ---------- Dinheiro do pedido (usado por juntar.js, pedidos, caixa e mensagens) ----------
   o.pagtos = [{ id, v, em, era }]; era = o combinado de antes, se este pagamento o fez subir. Pedido antigo só tinha "pago" sim ou não: vale como um pagamento único do valor inteiro. */
const vl = o => o.valor ?? o.total;
const pagtos = o => o.pagtos || (o.pago ? [{ v: vl(o), em: o.pagoEm || o.prontoEm || o.approved }] : []);
const recebido = o => pagtos(o).reduce((a, p) => a + p.v, 0);
const aReceber = o => { const f = vl(o) - recebido(o); return f < 0.01 ? 0 : f; };
const ultimoPagto = o => pagtos(o).map(p => p.em).sort().at(-1) || null;
function acerta(o) {   // depois de mexer nos pagamentos: os campos antigos (pago, pagoEm) continuam certos. Recebeu a mais: o combinado não sobe sozinho
  o.pago = !aReceber(o); o.pagoEm = o.pago ? ultimoPagto(o) : null;
}
