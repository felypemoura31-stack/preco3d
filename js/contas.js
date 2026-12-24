/* v:20261224-090526 */
/* js/contas.js: contas dos pedidos e do caixa, sem tela. Testadas em ferramentas/i06_contas.js e t05_pedidos.js */
(() => { 'use strict';
const falta = aReceber, ultimo = ultimoPagto, c2 = cent;

function receber(o, v, em = new Date().toISOString()) { o.pagtos = [...pagtos(o), { id: uid(), v: c2(v), em }]; acerta(o); }
function cancelar(o, devolveu) {   // pedido que já recebeu algo não é apagado: o dinheiro entrou de verdade
  if (!recebido(o)) { S.orders = S.orders.filter(x => x !== o); return; }
  if (devolveu) o.pagtos = [...pagtos(o), { id: uid(), v: -c2(recebido(o)), em: new Date().toISOString() }];
  o.valor = c2(recebido(o)); if (!o.pronto) o.cost = 0;   // só há custo se a peça chegou a ser impressa
  o.cancelado = new Date().toISOString(); acerta(o);
}

const vale = o => Math.max(vl(o), recebido(o));   // recebeu a mais: o que entrou também se divide
const devolvido = o => !!o.cancelado && !vl(o), perdido = o => devolvido(o) ? Math.max(0, -partes(o).seu) : 0;   // devolveu tudo: o que já foi impresso é prejuízo

/* 3. Para onde vai cada real do pedido. A soma das partes é sempre vale(o). */
function partes(o) {
  const r = o.r || {}, q = r.qty || 1, v = vale(o), n = (...ks) => soma(ks, k => r[k] || 0) * q;
  const p = { fil: n('material', 'failure'), luz: n('energy'), maq: n('machine', 'maint'), ins: n('insumoCost', 'finish', 'extra') };
  const custo = Math.max(0, (o.cost || 0) - n('labor')), det = p.fil + p.luz + p.maq + p.ins;
  for (const k in p) p[k] *= det ? custo / det : 0;            // vale o custo gravado no pedido
  p.sem = det ? 0 : custo;                                     // orçamento apagado: custo sem detalhe
  p.fre = Math.min(r.frete || 0, v);
  p.imp = (r.gross ?? r.price) ? (r.fee || 0) / (r.gross ?? r.price) * (v - p.fre) : 0;
  p.perda = soma(o.perdas || [], x => x.v);
  p.seu = v - custo - p.fre - p.imp - p.perda;                 // lucro + sua mão de obra
  return p;
}

/* 4. Gastos. true = já está no custo das peças, então não desconta do lucro de novo. */
const CAT = { fil: ['Filamento', true], maq: ['Impressora e peças', true], ins: ['Insumos e embalagem', true], luz: ['Luz', true], fre: ['Entrega', true],
  imp: ['Impostos', false], fix: ['Contas fixas', false], out: ['Outros', false], ret: ['Tirei para mim', true] };
const PISTA = [['maq', /\b(bicos?|correias?|hot ?end|nozzle|ptfe|extrusora?|cooler|ventoinha|rolamento|sensor|pei|mesa|graxa|impressora|ender|bambu)\b/],
  ['fil', /\b(filamentos?|pla|petg|abs|asa|tpu|nylon|silk)\b/], ['ins', /\b(caixas?|embalage\w*|sacos?|sacolas?|etiquetas?|fitas?|cola|lixas?|tintas?|verniz|primer|imas?|argolas?|parafusos?|porcas?)\b/],
  ['fil', /\brolos?\b/], ['luz', /\b(luz|energia)\b/], ['fre', /\b(frete|correios?|sedex|motoboy|entregas?|uber)\b/], ['imp', /\b(das|mei|impostos?|contador)\b/],
  ['fix', /\b(internet|aluguel|assinatura|anuncios?|celular)\b/], ['ret', /\b(retirada|pro ?-?labore|para mim|pra mim)\b/]];
const chute = t => (PISTA.find(([, re]) => re.test(semAcento(t))) || ['out'])[0];
const catDe = x => x.kind === 'in' ? (x.cat === 'meu' ? 'meu' : 'venda') : !x.cat ? chute(x.desc) : Object.hasOwn(CAT, x.cat) ? x.cat : 'out';     // entrada: 'venda' ou 'meu' (dinheiro que ele pôs)
const noCusto = x => { const c = catDe(x); return c === 'imp' ? S.settings.fee > 0 : CAT[c][1]; };

/* 5. Resumo de um período: quando(data) diz se a data entra. */
function resumo(quando) {
  const rec = S.orders.flatMap(o => pagtos(o).filter(x => quando(x.em)).map(x => ({ o, v: x.v, k: vale(o) ? x.v / vale(o) : 0 })));
  const cx = S.cash.filter(x => quando(x.date)), out = cx.filter(x => x.kind === 'out'), ent = cx.filter(x => x.kind === 'in'), partesMes = {};
  const poe = (c, v) => { partesMes[c] = (partesMes[c] || 0) + v; };
  for (const { o, v, k } of rec) if (devolvido(o)) poe('seu', v); else for (const [c, x] of Object.entries(partes(o))) poe(c, x * k);
  for (const o of S.orders) if (perdido(o) && quando(o.cancelado)) { poe('canc', perdido(o)); poe('seu', -perdido(o)); }   // no mês do cancelamento
  const pedidos = soma(rec, x => x.v), avulsas = soma(ent.filter(x => catDe(x) === 'venda'), x => x.value), meu = soma(ent, x => x.value) - avulsas;
  const saiu = soma(out, x => x.value), contas = soma(out.filter(x => !noCusto(x)), x => x.value), entrou = pedidos + avulsas, seu = partesMes.seu || 0;
  return { pedidos, devolvido: -soma(rec.filter(x => x.v < 0), x => x.v), avulsas, meu, entrou, custo: pedidos - seu, contas, sobrou: entrou - (pedidos - seu) - contas, saiu, caixa: entrou + meu - saiu, partes: partesMes, out,
    descontos: soma(S.orders.filter(o => !o.cancelado && !falta(o) && ultimo(o) && quando(ultimo(o))), o => Math.max(0, o.total - vl(o))) };   // no mês em que quitou
}

/* 12. Planilha: ; vírgula decimal, BOM e CRLF. Sem a linha "sep=;", que faz o Excel errar os acentos. */
const csvTxt = t => { t = String(t ?? ''); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const csvNum = v => (c2(v) || 0).toFixed(2).replace('.', ',');
function csvDe(quando) {
  const L = S.orders.flatMap(o => pagtos(o).filter(p => quando(p.em)).map(p => [p.em, 'Recebimento', '', o.name, o.client, p.v, devolvido(o) ? p.v : vale(o) ? partes(o).seu * p.v / vale(o) : 0]))
    .concat(S.orders.filter(o => perdido(o) && quando(o.cancelado)).map(o => [o.cancelado, 'Pedido cancelado', 'Custo das peças', o.name, o.client, 0, -perdido(o)]))
    .concat(S.cash.filter(x => quando(x.date)).map(x => { const c = catDe(x), s = x.kind === 'in' ? 1 : -1; return [x.date, s > 0 ? 'Entrada' : 'Gasto', s < 0 ? CAT[c][0] : c === 'venda' ? 'Venda avulsa' : 'Dinheiro meu', x.desc, '', s * x.value, s > 0 ? (c === 'venda' ? x.value : 0) : noCusto(x) ? 0 : -x.value]; }))
    .sort((a, b) => new Date(a[0]) - new Date(b[0]));
  return '\uFEFF' + ['Data;Tipo;Categoria;Descrição;Cliente;Valor;Sobrou', ...L.map(l => [new Date(l[0]).toLocaleDateString('pt-BR'), l[1], l[2], csvTxt(l[3]), csvTxt(l[4]), csvNum(l[5]), csvNum(l[6])].join(';'))].join('\r\n') + '\r\n';
}

// contas05: o que só pedidos.js e caixa.js usam, num nome só para não esbarrar nos outros módulos
Object.assign(window, { receber, CAT, contas05: { cancelar, chute, catDe, noCusto, resumo, csvDe } });
})();
