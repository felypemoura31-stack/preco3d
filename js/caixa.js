/* v:20261224-090526 */
/* js/caixa.js: a tela Caixa e a folha de gasto ou entrada. As contas ficam em contas.js. */
(() => { 'use strict';
const { chute, catDe, noCusto, resumo, csvDe, cartao, abreDia, fichasDia, quando, usaForm } = contas05;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesNome = m => MESES[+m.slice(5) - 1], nomeMes = m => mesNome(m)[0].toUpperCase() + mesNome(m).slice(1) + ' ' + m.slice(0, 4);
const somaMes = (m, k) => mesDe(new Date(+m.slice(0, 4), +m.slice(5) - 1 + k, 1)), doMes = m => d => mesDe(d) === m;
const din = v => (v < -0.004 ? '− ' : '') + brl(Math.abs(v)), movido = v => (v < 0 ? '− ' : '+ ') + brl(Math.abs(v));
const primeiroMes = () => [...S.orders.flatMap(o => pagtos(o).map(p => p.em)), ...S.cash.map(x => x.date), Date.now()].map(mesDe).sort()[0];
let mesSel = null; const abertos = new Set();   // null = o mês de hoje

// ---------- A tela ----------
function grafico(sel, ini, hoje) {   // tocar numa coluna troca o mês
  const n = innerWidth >= 1100 ? 12 : 6, fim = sel < somaMes(hoje, 1 - n) ? somaMes(sel, n - 1) : hoje, ms = [];
  for (let m = fim; m >= ini && ms.length < n; m = somaMes(m, -1)) ms.unshift({ m, v: resumo(doMes(m)).sobrou });
  const hi = Math.max(0, ...ms.map(x => x.v)), t = hi - Math.min(0, ...ms.map(x => x.v)) || 1, y = v => (hi - v) / t * 100;
  return html`<div class="cx-cols" role="group" aria-label="Quanto sobrou por mês">${ms.map(({ m, v }) => html`<button type="button" class="cx-col" data-ac="cx.mes" data-m="${m}" aria-pressed="${m === sel ? 'true' : 'false'}" aria-label="${nomeMes(m)}: ${v < 0 ? 'faltou' : 'sobrou'} ${brl(Math.abs(v))}"><span class="cx-plot" style="--zero:${y(0)}%"><i style="top:${y(Math.max(v, 0))}%;height:max(2px,${Math.abs(v) / t * 100}%)"></i></span>${mesNome(m).slice(0, 3)}</button>`)}</div>`;
}
const recolhido = (k, titulo, dentro) => html`<details class="cx-mais" data-k="${k}"${abertos.has(k) ? cru(' open') : ''}><summary>${titulo}</summary>${dentro}</details>`;
document.addEventListener('toggle', e => { const k = e.target.matches?.('.cx-mais') && e.target.dataset.k; if (k) abertos[e.target.open ? 'add' : 'delete'](k); }, true);   // redesenhar não fecha o que ele abriu
function doMesTela(sel, ini, hoje) {
  const r = resumo(doMes(sel)), p = r.partes, ja = soma(r.out.filter(x => noCusto(x) && !['ret', 'imp'].includes(catDe(x))), x => x.value), seta = (k, t, s, tem) => html`<button type="button" class="ic" data-ac="cx.mes" data-m="${somaMes(sel, k)}" aria-label="${t}"${tem ? '' : cru(' disabled')}>${s}</button>`;
  const conta = [['Recebido dos pedidos', r.pedidos + r.devolvido], ['Devolvido', -r.devolvido], ['Vendas avulsas', r.avulsas], ['Filamento e falhas', -(p.fil || 0)], ['Luz', -(p.luz || 0)], ['Desgaste e manutenção', -(p.maq || 0)], ['Insumos, acabamento e outros', -(p.ins || 0)], ['Custo sem detalhe', -(p.sem || 0)], ['Entrega', -(p.fre || 0)], ['Taxa de venda', -(p.imp || 0)], ['Peças refeitas', -(p.perda || 0)], ['Peças de pedido cancelado', -(p.canc || 0)],
    ...Object.entries(CAT).map(([k, [t]]) => [t, -soma(r.out.filter(x => catDe(x) === k && !noCusto(x)), x => x.value)])].filter(x => Math.abs(x[1]) > 0.004);
  return html`<div class="cx-mes">${ini < hoje ? seta(-1, 'Mês anterior', '‹', sel > ini) : ''}<b>${nomeMes(sel)}</b>${ini < hoje ? seta(1, 'Mês seguinte', '›', sel < hoje) : ''}</div>
    <p>${r.sobrou < -0.004 ? 'Faltou no mês' : 'Sobrou para você'}</p><p class="cx-grande num">${brl(Math.abs(r.sobrou))}</p>
    ${ini < hoje ? grafico(sel, ini, hoje) : ''}
    ${contas([['Entrou', din(r.entrou)], ['Custo das peças', din(-r.custo)], ['Contas e outros gastos', din(-r.contas)]])}
    ${ja > 0.004 ? html`<p class="apoio">Gastos de ${brl(ja)} não descontam aqui: já estão no custo das peças.</p>` : ''}
    ${recolhido('conta', 'Ver a conta', html`${contas([...conta.map(([t, v]) => [t, din(v)]), [r.sobrou < -0.004 ? 'Faltou no mês' : 'Sobrou para você', brl(Math.abs(r.sobrou)), 'soma']])}<p class="apoio">É o lucro mais a sua mão de obra. Compra de filamento e peças não desconta aqui: ela já está no custo de cada peça.</p>`)}`;
}
function vemPorAi() {
  const fila = S.orders.filter(o => !o.cancelado && !o.entregue && aReceber(o)), orcs = S.history.filter(h => Date.now() - new Date(h.envEm || 0) < 30 * 864e5 && situacao(h).k === 'enviado');
  return fila.length + orcs.length ? html`<h2>Vem por aí</h2>${fila.length ? html`<p>${plural(fila.length, 'pedido', 'pedidos')} na fila, <span class="num">${brl(soma(fila, aReceber))}</span></p>` : ''}${orcs.length ? html`<p>${plural(orcs.length, 'orçamento', 'orçamentos')} sem resposta, <span class="num">${brl(soma(orcs, total))}</span></p>` : ''}` : '';
}
function movimento(sel) {
  const vale = doMes(sel), l = [...S.orders.flatMap(o => pagtos(o).filter(p => vale(p.em)).map(p => ({ em: p.em, t: o.name, s: o.client, v: p.v, ac: 'ped.abrir', d: { id: o.id } }))),
    ...S.cash.filter(x => vale(x.date)).map(x => ({ em: x.date, t: x.desc, s: nomeCat(x), v: x.kind === 'in' ? x.value : -x.value, ac: 'cx.editar', d: { id: x.id } }))].sort((a, b) => new Date(b.em) - new Date(a.em));
  return html`<h2>Movimento</h2>${l.length ? aosPoucos(l, x => linha({ titulo: x.t, apoio: [dia(x.em), x.s].filter(Boolean).join(', '), direita: movido(x.v), ac: x.ac, d: x.d }), 'mov') : html`<p class="apoio">Nada neste mês.</p>`}`;
}
tela('caixa', { titulo: 'Caixa',
  desenha() {
    const hoje = mesDe(Date.now()), ini = primeiroMes(), sel = mesSel && mesSel >= ini && mesSel <= hoje ? mesSel : hoje, tem = S.cash.length || S.orders.some(o => pagtos(o).length);
    const ordem = o => o.entregueEm || o.prontoEm || o.approved || '', devendo = S.orders.filter(o => o.entregue && !o.cancelado && aReceber(o)).sort((a, b) => ordem(a).localeCompare(ordem(b))), t = resumo(() => true);
    return [tem ? doMesTela(sel, ini, hoje) : vazio('Nada recebido ainda. Pedido marcado como pago aparece aqui.'),
      devendo.length ? html`<h2>Devendo, <span class="num">${brl(soma(devendo, aReceber))}</span></h2>${devendo.map(cartao)}` : '', vemPorAi(), tem ? movimento(sel) : '', usar('caixa.extra'),
      tem || S.orders.length ? html`${recolhido('tudo', 'Saldo desde o começo', contas([['Recebido', din(t.pedidos + t.avulsas + t.meu)], ['Descontos na hora de receber', din(t.descontos)], ['A receber', din(soma(S.orders, aReceber))], ['Gastos lançados', din(t.saiu)], ['Saldo', din(t.caixa), 'soma'], ['Custo estimado de material e energia dos pedidos', din(soma(S.orders, o => o.cost || 0))]]))}
        ${tem ? botao('Baixar planilha', 'cx.planilha', { tipo: 'texto', d: { m: sel } }) : ''}` : ''];
  },
  pe: () => [botao('+ Gasto', 'cx.novo', { d: { kind: 'out' } }), botao('+ Entrada', 'cx.novo', { d: { kind: 'in' } })] });
acao('cx.mes', d => { mesSel = d.m; redesenhar(); });
acao('cx.planilha', d => baixar(new File([csvDe(doMes(d.m))], `Caixa ${d.m}.csv`, { type: 'text/csv;charset=utf-8' })));

// ---------- Gasto e entrada ----------
const ENTRADA = { venda: 'Venda', meu: 'Dinheiro meu' }, nomeCat = x => x.kind === 'in' ? ENTRADA[catDe(x)] : CAT[catDe(x)][0];
let f = null;   // o que a folha está preenchendo; cat '' = marca sozinha pela descrição
const catForm = () => f.cat || (f.kind === 'in' ? 'venda' : chute(f.desc)), nomeKind = () => f.kind === 'in' ? 'Entrada' : 'Gasto';
function folhaLanca(kind, x) {
  f = usaForm({ kind, id: x?.id, v: x ? String(x.value) : '', desc: x?.desc || '', cat: x ? catDe(x) : '', trocar: false, ...abreDia(x?.date) });
  folha({ titulo: nomeKind(), corpo: corpoLanca, rodape: () => botao('Guardar ' + nomeKind().toLowerCase(), 'cx.guardar', { tipo: 'cheio' }) });
}
function corpoLanca() {
  const saiu = f.kind === 'out';
  return html`${campo({ nome: 'cx-v', rotulo: 'Quanto? (R$)', tipo: 'dinheiro', valor: f.v, ac: 'cx.v' })}
    ${campo({ nome: 'cx-desc', rotulo: saiu ? 'Com o quê?' : 'De quê?', dica: saiu ? 'Rolo PLA preto' : 'Venda na feira', valor: f.desc, ac: 'cx.desc' })}
    ${!saiu ? fichas({ valor: catForm(), opcoes: Object.entries(ENTRADA), ac: 'cx.cat' }) : f.trocar ? fichas({ rotulo: 'Categoria', valor: catForm(), opcoes: Object.entries(CAT).map(([k, [t]]) => [k, t]), ac: 'cx.cat' })
      : html`<div class="cx-cat"><span>Categoria: <b>${CAT[catForm()][0]}</b></span>${botao('trocar', 'cx.trocar', { tipo: 'texto' })}</div>`}
    ${fichasDia(f)}${f.id ? html`<div class="pilha">${botao('Apagar', 'cx.apagar', { tipo: 'perigo' })}</div>` : ''}`;
}
acao('cx.novo', d => folhaLanca(d.kind));
acao('cx.editar', d => { const x = S.cash.find(x => x.id === d.id); if (x) folhaLanca(x.kind, x); });
digitou('cx.v', v => { f.v = v; });
digitou('cx.desc', v => { f.desc = v; const b = $('#folha .cx-cat b'); if (b) b.textContent = CAT[catForm()][0]; else if (f.trocar && !f.cat) $$('#folha [data-ac="cx.cat"]').forEach(e => e.setAttribute('aria-pressed', String(e.dataset.valor === catForm()))); });
acao('cx.trocar', () => { f.trocar = true; redesenhar(); });
acao('cx.cat', d => { f.cat = d.valor; f.trocar = false; redesenhar(); });
acao('cx.guardar', () => {
  const v = cent(num(f.v)), g = f, cat = catForm(); if (!(v > 0)) return erroNo('cx-v', 'Digite o valor, por exemplo 40,00.');
  const date = quando(g); if (!date) return;
  const novo = { kind: g.kind, cat, desc: g.desc.trim() || nomeCat({ kind: g.kind, cat }), value: v, date }, texto = nomeKind() + (g.kind === 'in' ? ' guardada.' : ' guardado.') + (g.kind === 'out' && noCusto(novo) && !['ret', 'imp'].includes(cat) ? ' Não muda o que sobrou: já está no custo das peças.' : '');
  fecharFolha();
  mexer(texto, () => { const x = g.id && S.cash.find(x => x.id === g.id); if (x) Object.assign(x, novo); else S.cash.push({ id: uid(), ...novo }); });
});
acao('cx.apagar', () => { const { id, kind } = f; fecharFolha(); mexer(kind === 'in' ? 'Entrada apagada.' : 'Gasto apagado.', () => { S.cash = S.cash.filter(x => x.id !== id); }); });
})();
