/* v:20261224-100433 */
/* js/pedidos.js: aprovar, a tela Pedidos, a folha de um pedido e a de receber. */
(() => { 'use strict';
const achado = id => S.orders.find(o => o.id === id);
const mudou = (o, campo) => usar('pedido.mudou', o, campo);
const vivo = o => !o.cancelado && !(o.pronto && o.entregue && o.pago);
const doOrc = o => S.history.find(h => h.id === o.budgetId);

// ---------- Aprovar e atualizar ----------
function aprovar(h) {
  const ja = pedidoDo(h); if (ja) return folhaPedido(ja.id);
  const c = h.calc, qs = c && !num(c.target) && c.faixas || [];   // proposta com várias quantidades: sem saber qual, o pedido sairia com o valor errado
  if (!qs.length) return criar(h);
  return perguntar({ titulo: 'Quantas ele quis?', opcoes: qs.map(q => [q, `${plural(q, 'peça', 'peças')}, ${brl(compute({ ...c, qty: q }).total)}`, 'borda']) }).then(q => {
    const x = doOrc({ budgetId: h.id }); if (q && x) return pedidoDo(x) ? folhaPedido(pedidoDo(x).id) : criar(x, q);
  });
}
function criar(h, qtd) {
  const foi = mexer('Pedido criado.', () => {
    if (qtd) { h.calc.qty = qtd; delete h.calc.faixas; h.r = compute(h.calc); }
    if (h.rasc && !concluirOrc(h)) return false;
    const copia = copiaParaPedido(h), o = { id: uid(), budgetId: h.id, approved: new Date().toISOString(), pronto: false, entregue: false, pago: false, ...copia, valor: copia.total };
    delete h.st; S.orders.push(o); mudou(o, 'criado');
  });
  if (foi !== false) ir('pedidos');
}
const semEra = o => { for (const p of o.pagtos || []) delete p.era; };   // o combinado foi dito de novo: não há mais "o de antes"
function atualizarPedido(o, h) {   // a base chama dentro do mexer dela
  const combinado = vl(o), acompanha = !o.pago, velhas = (o.placas || []).map(p => p.id), novo = copiaParaPedido(h);
  const ficam = new Set(novo.placas.map(p => p.id));
  novo.placas.forEach((p, i) => { if (!velhas.includes(p.id) && velhas[i] && !ficam.has(velhas[i])) p.id = velhas[i]; });   // placa que já era do pedido segue com o id dela, mesmo se outra saiu antes
  Object.assign(o, novo, { valor: acompanha ? novo.total : combinado }); if (acompanha && o.pagtos) { semEra(o); acerta(o); }
  if (o.entrada && !recebido(o)) mudou(o, 'criado');   // a entrada acompanha o valor novo
  return acompanha || Math.abs(combinado - novo.total) < 0.01 ? '' : `Pedido atualizado. O valor combinado continua ${brl(combinado)}.`;
}

// ---------- Datas: hoje, ontem ou outro dia ----------
const diaDe = d => { d = new Date(d); return mesDe(d) + '-' + String(d.getDate()).padStart(2, '0'); };
const ontem = () => { const d = new Date(); d.setDate(d.getDate() - 1); return d; };
const abreDia = em => ({ dia: !em || diaDe(em) === diaDe(new Date()) ? 'hoje' : diaDe(em) === diaDe(ontem()) ? 'ontem' : 'outro', data: em ? diaDe(em) : '', em });
const fichasDia = x => html`${fichas({ rotulo: 'Quando?', valor: x.dia, opcoes: [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['outro', 'Outro dia']], ac: 'ped.dia' })}${x.dia === 'outro' ? campo({ nome: 'ped-data', rotulo: 'Dia', tipo: 'data', valor: x.data, ac: 'ped.data' }) : ''}`;
function quando(x) {   // data escolhida, ou '' com o erro na tela
  const d = x.dia === 'hoje' ? diaDe(new Date()) : x.dia === 'ontem' ? diaDe(ontem()) : x.data;
  if (!(d >= '2000-01-01' && d <= diaDe(new Date()))) { erroNo('ped-data', 'Escolha um dia até hoje.'); return ''; }
  if (x.em && diaDe(x.em) === d) return x.em;   // editou sem trocar o dia: a hora continua
  return x.dia === 'hoje' ? new Date().toISOString() : new Date(d + 'T12:00').toISOString();
}
let form = null;   // o que a folha de receber (ou a de gasto, em caixa.js) está preenchendo
const usaForm = x => form = x;
acao('ped.dia', d => { form.dia = d.valor; if (d.valor === 'outro') form.data ||= diaDe(ontem()); redesenhar(); });
digitou('ped.data', v => { form.data = v; });

// ---------- Tela ----------
const feito = (o, campo, rotulo, em) => o[campo] && etq(`✓ ${rotulo}${em ? ', ' + diaHora(em) : ''}`, 'certo');
function cartao(o) {
  const d = { id: o.id }, r = recebido(o), f = aReceber(o), bt = (t, ac, mais) => botao(t, ac, { d: { ...d, ...mais } });
  const proximo = o.cancelado ? '' : !o.pronto ? bt('Ficou pronto', 'ped.marca', { campo: 'pronto' }) : !o.entregue ? bt('Entreguei', 'ped.marca', { campo: 'entregue' }) : f ? bt('Cobrar', 'ped.cobrar') : '';
  const cobra = f && !o.cancelado ? bt('Recebi', 'ped.recebi') : '', bts = o.pronto && o.entregue ? [cobra, proximo] : [proximo, cobra];
  const etapas = o.cancelado ? etq('Cancelado, ' + diaHora(o.cancelado)) : [feito(o, 'pronto', 'Pronto', o.prontoEm), feito(o, 'entregue', 'Entregue', o.entregueEm), feito(o, 'pago', 'Pago', o.pagoEm), r > 0 && f > 0 && etq(`Recebido ${brl(r)} de ${brl(vl(o))}`)];
  return html`<div class="ped-item">${linha({ titulo: o.name, apoio: [o.client, o.approved && 'desde ' + dia(o.approved)].filter(Boolean).join(', '), etiqueta: html`<span class="ped-etapas">${etapas}</span>`, direita: brl(vl(o)), ac: 'ped.abrir', d })}${bts.some(Boolean) ? html`<div class="ped-bts">${bts}</div>` : ''}</div>`;
}
const porData = (a, b) => (a.approved || '').localeCompare(b.approved || '');
tela('pedidos', { titulo: 'Pedidos',
  desenha() {
    const v = S.orders.filter(vivo).sort(porData), grupo = (nome, l) => l.length ? html`<h2>${nome}</h2>${l.map(cartao)}` : '';
    return [v.length ? '' : vazio('Nenhum pedido em andamento. Quando o cliente aceitar, abra o orçamento e toque em Cliente aprovou.'),
      grupo('Para imprimir', v.filter(o => !o.pronto)), grupo('Para entregar', v.filter(o => o.pronto && !o.entregue)), grupo('Falta receber', v.filter(o => o.pronto && o.entregue)),
      S.orders.length > v.length ? html`<div class="pilha">${botao('Ver concluídos', 'ped.concluidos', { tipo: 'texto' })}</div>` : ''];
  } });
acao('ped.concluidos', () => folha({ titulo: 'Concluídos', corpo: () => S.orders.filter(o => !vivo(o)).sort((a, b) => porData(b, a)).slice(0, 40).map(cartao) }));
acao('ped.abrir', d => folhaPedido(d.id));
acao('ped.marca', d => { const o = achado(d.id); if (!o || o[d.campo]) return;
  mexer(`Marcado como ${d.campo}.`, () => { o[d.campo] = true; o[d.campo + 'Em'] = new Date().toISOString(); mudou(o, d.campo); }); });
async function avisa(id, qual) {   // abre a conversa e anota, para a linha sair de Hoje
  const o = achado(id);
  if (await abrirZap(o.fone, mensagem(qual, publicoPedido(o)))) mexer('Marcado como avisado.', () => { const o = achado(id); if (!o) return false; o.avisos = { ...o.avisos, [qual]: new Date().toISOString() }; });
}
acao('ped.cobrar', d => avisa(d.id, 'cobrar'));

// ---------- Recebi (e corrigir um pagamento) ----------
const guardaPagtos = o => { o.pagtos = pagtos(o).map(p => ({ id: uid(), ...p })); return o.pagtos; };   // pedido antigo só com "pago" passa a ter a lista
function folhaReceber(id, i) {
  const p = i === undefined ? null : pagtos(achado(id))[i];
  form = { id, i, qual: p ? 'outro' : 'tudo', v: p ? String(cent(p.v)) : '', ...abreDia(p?.em) };
  folha({ titulo: p ? 'Pagamento' : 'Recebi', corpo: corpoReceber, rodape: () => botao(rotuloReceber(), 'ped.guardaRecebi', { tipo: 'cheio' }) });
}
const tudo = () => cent(aReceber(achado(form.id)));
const valorRecebi = () => form.qual === 'tudo' ? tudo() : form.qual === 'entrada' ? cent(achado(form.id).entrada) : form.qual === 'metade' ? cent(tudo() / 2) : cent(num(form.v));
const rotuloReceber = () => !achado(form.id) ? 'Recebi' : form.i !== undefined ? 'Guardar pagamento' : 'Recebi' + (valorRecebi() ? ' ' + brl(valorRecebi()) : '');
function corpoReceber() {
  const o = achado(form.id); if (!o) return '';
  const ops = [['tudo', 'Tudo, ' + brl(tudo())], !recebido(o) && (!o.pronto && o.entrada > 0 && o.entrada < tudo() ? ['entrada', 'Entrada, ' + brl(o.entrada)] : ['metade', 'Metade, ' + brl(cent(tudo() / 2))]), ['outro', 'Outro valor']].filter(Boolean);
  return html`<p class="apoio">${[o.name, o.client].filter(Boolean).join(', ')}</p>${form.i === undefined ? fichas({ rotulo: 'Quanto?', valor: form.qual, opcoes: ops, ac: 'ped.quanto' }) : ''}
    ${form.qual === 'outro' ? campo({ nome: 'ped-quanto', rotulo: 'Valor (R$)', tipo: 'dinheiro', valor: form.v, ac: 'ped.valorRecebi' }) : ''}${fichasDia(form)}`;
}
acao('ped.recebi', d => folhaReceber(d.id));
acao('ped.pagto', d => folhaReceber(d.id, +d.i));
acao('ped.quanto', d => { form.qual = d.valor; redesenhar(); $('#folha [name="ped-quanto"]')?.focus(); });
digitou('ped.valorRecebi', v => { form.v = v; const b = $('#folha footer .bt'); if (b) b.textContent = rotuloReceber(); });
acao('ped.guardaRecebi', async () => {
  const { id, i } = form, o = achado(id), v = valorRecebi(); if (!o) return fecharFolha();
  if (!(v > 0)) return erroNo('ped-quanto', 'Digite o valor, por exemplo 40,00.');
  const em = quando(form); if (!em) return;
  const p = i === undefined ? null : pagtos(o)[i], combinado = p?.era ?? vl(o), falta = cent(combinado - recebido(o) + (p ? p.v : 0)), resto = cent(falta - v); let fim = false, mais = false;
  if (resto <= -0.01 && !(p && p.era === undefined && v <= p.v)) {
    mais = await perguntar({ titulo: `Faltam ${brl(falta)}. Recebeu ${brl(v)} mesmo?`, opcoes: [[false, 'Corrigir o valor'], [true, 'Sim, combinei mais', 'borda']] });
    if (!mais || !achado(id)) return;
  }
  if (o.entregue && resto >= 0.01) {
    const r = await perguntar({ titulo: `Faltam ${brl(resto)}.`, opcoes: [['depois', 'Paga depois', 'borda'], ['fim', 'Fica por isso mesmo', 'borda']] });
    if (!r || !achado(id)) return; fim = r === 'fim';
  }
  fecharFolha();
  mexer(i === undefined ? `Recebido ${brl(v)}.` : 'Pagamento guardado.', () => {
    const o = achado(id), l = guardaPagtos(o);
    if (i === undefined) receber(o, v, em); else { if (l[i].era !== undefined) { o.valor = l[i].era; delete l[i].era; } Object.assign(l[i], { v, em }); }
    if (mais) (i === undefined ? o.pagtos.at(-1) : l[i]).era = combinado;
    if (fim || mais) o.valor = cent(recebido(o));
    acerta(o); mudou(o, 'pago');
  });
});
acao('ped.apagaPagto', d => { mexer('Pagamento apagado.', () => { const o = achado(d.id); const [p] = guardaPagtos(o).splice(+d.i, 1); if (p.era !== undefined) o.valor = p.era; acerta(o); mudou(o, 'pago'); }); });

// ---------- A folha do pedido ----------
function folhaPedido(id) {
  if (!achado(id)) return avisar('Este pedido não existe mais.');
  folha({ titulo: () => achado(id)?.name || 'Pedido', corpo: () => corpo(achado(id)) });
}
function placa(o, p, embutidas) {
  const n = p.rende > 1 ? Math.ceil((o.qty || 1) / p.rende) : 0, f = p.foto || embutidas.get(p.id);
  return html`<div class="ped-placa">${linha({ titulo: p.name, foto: f || undefined, apoio: n ? `${plural(n, 'placa', 'placas')} com ${p.rende} peças: ${tempo(p.horas * p.rende)}${n > 1 ? ' cada' : ''}` : `${tempo(p.horas)}, ${gr(p.gramas)}` })}
    ${(p.mats || []).map(m => html`<p class="ped-mat">${hexa(m.color)}<span>${m.name}, <span class="num">${gr(m.g * (n ? p.rende : 1))}</span></span></p>`)}</div>`;
}
function corpo(o) {
  if (!o) return html`<p>Este pedido não existe mais.</p>`;
  const d = { id: o.id }, ps = pagtos(o), h = doOrc(o), q = o.qty || 1, fixo = !!o.cancelado;
  const etapa = (rotulo, ligada, em, campo) => html`<div class="ped-par">${linha({ titulo: rotulo, apoio: ligada ? em ? diaHora(em) : 'Sem data' : 'Ainda não' })}${ligada && campo && !fixo ? botao('Desmarcar', 'ped.desmarca', { tipo: 'texto', d: { ...d, campo } }) : ''}</div>`;
  const embutidas = new Map((h?.calc?.plates || []).map(p => [p.id, p.photo]));
  return html`<div class="ped-folha"><p>${plural(q, 'peça', 'peças')}${fixo ? html`. ${etq('Cancelado, ' + diaHora(o.cancelado))}` : ''}</p>
    ${o.client ? linha({ titulo: o.client, apoio: o.fone && foneBonito(o.fone), etiqueta: o.fone ? 'Abrir conversa' : '', ...(o.fone ? { ac: 'ped.conversa', d } : {}) }) : ''}
    ${fixo ? contas([['Valor que ficou', brl(vl(o))]]) : campo({ nome: 'ped-valor', rotulo: 'Valor combinado (R$)', tipo: 'dinheiro', valor: cent(vl(o)), d })}
    ${ps.length ? html`<h2>Pagamentos</h2>${ps.map((p, i) => { const x = { titulo: brl(p.v), apoio: (p.v < 0 ? 'Devolvido, ' : '') + dia(p.em) }; return html`<div class="ped-par">${linha(fixo ? x : { ...x, ac: 'ped.pagto', d: { ...d, i } })}${fixo ? '' : botao('Apagar', 'ped.apagaPagto', { tipo: 'texto', d: { ...d, i } })}</div>`; })}` : ''}
    ${!fixo && recebido(o) - vl(o) >= 0.01 ? nota(`Recebeu ${brl(recebido(o) - vl(o))} a mais.`, 'atencao') : ''}${aReceber(o) && !fixo ? contas([['Falta receber', brl(aReceber(o)), 'soma']]) : ''}
    <h2>Etapas</h2>${etapa('Aprovado', true, o.approved)}${etapa('Pronto', o.pronto, o.prontoEm, 'pronto')}${etapa('Entregue', o.entregue, o.entregueEm, 'entregue')}${etapa('Pago', o.pago, ultimoPagto(o), ps.length && 'pago')}
    ${o.placas?.length ? html`<h2>${plural(o.placas.length, 'placa', 'placas')}</h2>${o.placas.map(p => placa(o, p, embutidas))}` : ''}
    ${o.ins?.length ? html`<h2>Insumos a separar</h2>${o.ins.map(x => html`<p class="ped-mat">${mostraNum(num(x.q) * (x.pp ? 1 : q))} × ${x.name}</p>`)}` : ''}
    ${usar('pedido.extra', o)}
    <div class="pilha">${o.pronto && !fixo ? botao('Avisar que ficou pronto', 'ped.avisar', { d }) : ''}${h ? botao('Ver orçamento', 'ped.orcamento', { d }) : ''}${fixo ? '' : botao('Cancelar pedido', 'ped.cancelar', { tipo: 'perigo', d })}</div></div>`;
}
acao('ped.conversa', d => abrirZap(achado(d.id).fone, ''));
acao('ped.avisar', d => avisa(d.id, 'pronto'));
acao('ped.orcamento', d => folhaOrcamento(achado(d.id).budgetId));
acao('ped.desmarca', d => { mexer({ pronto: 'Pronto desmarcado.', entregue: 'Entregue desmarcado.', pago: 'Pago desmarcado.' }[d.campo], () => {
  const o = achado(d.id), tira = k => { o[k] = false; o[k + 'Em'] = null; mudou(o, k); };
  if (d.campo === 'pago') { o.valor = pagtos(o).find(p => p.era !== undefined)?.era ?? o.valor; o.pagtos = []; acerta(o); mudou(o, 'pago'); } else tira(d.campo);
  if (d.campo === 'pronto' && o.entregue) tira('entregue');   // o que não está pronto não foi entregue
}); });
acao('ped.cancelar', async d => {
  const o = achado(d.id), r = recebido(o);
  const s = r ? await perguntar({ titulo: 'Cancelar pedido', texto: `Este pedido já recebeu ${brl(r)}.`, opcoes: [['devolvi', 'Devolvi', 'borda'], ['ficou', 'Ficou comigo', 'borda'], ['', 'Voltar', 'texto']] }) : 'sem';
  if (!s || !achado(d.id)) return;
  fecharFolha();
  mexer(r ? 'Pedido cancelado.' : 'Pedido cancelado. O orçamento continua guardado.', () => { const o = achado(d.id); mudou(o, 'cancelado'); contas05.cancelar(o, s === 'devolvi'); });
});

/* Valor combinado: vale ao sair do campo, não a cada letra ("1" de "165" já seria menor que o recebido).
   Redesenhar no meio de um toque engoliria o clique que tirou o foco do campo: espera o dedo levantar. */
let apertado = false;
addEventListener('pointerdown', () => { apertado = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { apertado = false; }, true);
addEventListener('change', e => {
  if (e.target.name !== 'ped-valor') return;
  const v = lerNum(e.target.value), id = e.target.dataset.id, faz = () => {
    const o = achado(id); if (!o) return;
    if (v === null || v < 0 || cent(v) === cent(vl(o))) return volta(id);
    if (cent(v) < cent(recebido(o))) { volta(id); return avisar(`Já recebeu ${brl(recebido(o))}. Para diminuir, corrija o pagamento.`); }
    mexer(`Valor combinado: ${brl(v)}.`, () => { guardaPagtos(o); semEra(o); o.valor = cent(v); acerta(o); mudou(o, 'pago'); });
  };
  apertado ? addEventListener('pointerup', () => setTimeout(faz), { once: true }) : setTimeout(faz);
});
addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.name === 'ped-valor') e.target.blur(); });   // a base segura o Enter, e sem sair do campo nada seria guardado
function volta(id) { const c = $('#folha [name="ped-valor"]'); if (c?.dataset.id === id) { c.value = c.defaultValue; erroNo('ped-valor', ''); } }

Object.assign(window, { aprovar, folhaPedido, atualizarPedido });
Object.assign(contas05, { cartao, abreDia, fichasDia, quando, usaForm });
})();
