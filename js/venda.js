/* v:20261224-093049 */
/* js/venda.js: Pix e entrada, a lista Hoje, "O cliente achou caro?" e várias quantidades na mesma proposta. Só ganchos e a tela ajustes/pix.
   Para o cliente vai apenas o que o gancho 'publico' põe em p. Prova: ferramentas/t08_venda.js */
(() => { 'use strict';
const pedido = id => S.orders.find(o => o.id === id), orcamento = id => S.history.find(h => h.id === id), agora = () => new Date().toISOString();

// ---------- Pix ----------
const TIPOS = [['aleatoria', 'Aleatória'], ['celular', 'Celular'], ['email', 'E-mail'], ['cpf', 'CPF'], ['cnpj', 'CNPJ']];
const ERRADA = { aleatoria: 'uma chave aleatória. Copie de novo no app do banco.', celular: 'um celular. Confira os números, com o DDD.', email: 'um e-mail. Confira as letras.', cpf: 'um CPF. Confira os números.', cnpj: 'um CNPJ. Confira os números.' };
const pix = () => S.loja.pix || { tipo: 'aleatoria', chave: '', nome: '', cidade: '', ok: false };
const ascii = s => String(s || '').normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();   // o código conta letras: fora do ASCII o tamanho e o CRC sairiam errados
function chaveCerta({ tipo, chave }) {
  const k = chavePix(tipo, chave);
  return /[^\x21-\x7e]/.test(k) || (tipo === 'celular' && !k.startsWith('+55')) ? '' : k;
}
function codigo(valor, txid) {   // '' se falta algo ou se, lido de volta, não traz a mesma chave e o mesmo valor
  const x = pix(), chave = chaveCerta(x), nome = ascii(x.nome), cidade = ascii(x.cidade);
  if (!chave || !nome || !cidade || (valor !== undefined && !(valor >= 0.01 && valor < 1e10))) return '';
  const s = pixCode({ chave, nome, cidade, valor, txid }), l = pixLer(s);
  return l && l.chave === chave && l.valor === (valor || 0) && l.nome && l.cidade ? s : '';
}
const pixOk = () => !!(pix().ok && codigo());
function qr(s) {
  const m = qrMatriz(s), n = m.length + 8;   // 4 quadrados de margem de cada lado
  return html`<svg class="venda-qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="QR do Pix" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${qrFaixas(m).map(([x, y, w]) => `M${x + 4} ${y + 4}h${w}v1h-${w}z`).join('')}"/></svg>`;
}

let errado = false;   // tocou em "Deu errado"
function conferir() {
  const s = codigo(); if (!s) return '';
  return html`${qr(s)}${pix().ok ? etq('Pronto', 'certo') : html`<p>Leia com o app do seu banco. Tem que aparecer o seu nome. Não precisa pagar.</p>
    ${errado ? nota('Confira a chave e o tipo. O app não mostra este Pix a ninguém enquanto não estiver certo.', 'atencao') : ''}
    <div class="pilha">${botao('Apareceu o meu nome', 'venda.ok', { tipo: 'cheio' })}${botao('Deu errado', 'venda.errado')}</div>`}`;
}
function apontaErro() {
  const x = pix();
  if (x.chave.trim() && !chaveCerta(x)) erroNo('pix-chave', `Essa chave não parece ${ERRADA[x.tipo]}`);
  for (const k of ['nome', 'cidade']) if (x[k].trim() && !ascii(x[k])) erroNo('pix-' + k, 'Escreva com letras.');
}
const doPix = (k, rotulo, tipo, ajuda) => campo({ nome: 'pix-' + k, rotulo, tipo, ajuda, valor: pix()[k], ac: 'venda.pix', d: { k } });
tela('ajustes/pix', { titulo: 'Seu Pix', pronto: apontaErro,
  desenha: () => [fichas({ rotulo: 'Tipo da chave', valor: pix().tipo, opcoes: TIPOS, ac: 'venda.tipo' }),
    doPix('chave', 'Chave', { celular: 'fone', cpf: 'fone', email: 'email' }[pix().tipo] || 'texto', 'A chave aleatória não mostra seu CPF nem seu telefone.'),
    doPix('nome', 'Nome (como está no banco)', 'nome'), doPix('cidade', 'Cidade', 'nome'), html`<div id="venda-pix">${conferir()}</div>`,
    fichas({ rotulo: 'Entrada para começar', valor: num(S.loja.entrada), opcoes: [[0, 'Não pedir'], [30, '30%'], [50, '50%']], ac: 'venda.entradaLoja' })] });
digitou('venda.pix', (v, { k }) => {
  if (v === pix()[k]) return;
  S.loja.pix = { ...pix(), [k]: v, ok: false }; errado = false; $('#venda-pix').innerHTML = seguro(conferir());
});
addEventListener('focusout', e => { if (/^pix-/.test(e.target.name)) apontaErro(); });   // só ao sair do campo: no meio da digitação toda chave está errada
acao('venda.tipo', ({ valor }) => { if (valor === pix().tipo) return; errado = false; mexer(pix().ok ? 'Confira o Pix de novo.' : '', () => { S.loja.pix = { ...pix(), tipo: valor, ok: false }; }); });
acao('venda.ok', () => { if (codigo()) mexer('Pix pronto.', () => { S.loja.pix = { ...pix(), ok: true }; }); });
acao('venda.errado', () => { errado = true; redesenhar(); });
acao('venda.entradaLoja', ({ valor }) => { mexer('', () => { S.loja.entrada = +valor; }); });
gancho('ajustes.linhas', () => [{ grupo: 'Clientes e loja', titulo: 'Pix', apoio: pixOk() ? 'Pronto' : pix().chave ? 'Falta conferir' : 'Para cobrar com código e QR', ir: 'ajustes/pix' }]);

// ---------- Entrada e quantidades: o que o cliente recebe ----------
const entradaDe = (total, pct) => Math.min(total, Math.ceil(cent(total * pct / 100)));   // reais inteiros, para cima
// O padrão da loja só vale para rascunho: num orçamento já guardado, o cliente não foi avisado de entrada nenhuma
const pctDe = h => h?.calc && pixOk() ? num(h.calc.entrada ?? (h.rasc ? S.loja.entrada : 0)) : 0;
const faixas = c => num(c.target) ? [] : c.faixas || [];
const comQtd = (c, q) => compute({ ...c, qty: q, target: '' });
gancho('publico', (p, h) => {
  const c = h.calc, pct = pctDe(h), qs = faixas(c);
  if (pct && c.entrada === undefined) { c.entrada = pct; salvar(); }   // o que foi mostrado fica: trocar o padrão depois não muda este
  if (qs.length) {
    p.opcoes = qs.map(q => { const r = comQtd(c, q); return { nome: plural(q, 'unidade', 'unidades') + (r.frete ? ' com frete' : ''), desc: '', total: cent(r.total), cada: cent(r.unit), aprox: cent(cent(r.unit) * q) !== cent(cent(r.total) - cent(r.frete)) }; });
    if (p.descontos.length) { const r = compute(c), v = precosCliente({ ...r, target: 1, unit: cent(r.unit) }); p.placas.forEach((x, i) => { x.preco = v[i]; }); }   // com opções o desconto não tem linha própria: as placas já somam o preço final
  }
  const o = pedidoDo(h); if (!pct || o && !soEntrada(o)) return;   // entrada já paga: o orçamento mandado de novo não pede outra vez
  p.entrada = entradaDe(p.total, pct); p.resto = cent(p.total - p.entrada); p.loja = { ...p.loja, entrada: pct };
  if (!qs.length) p.pix = codigo(p.entrada, 'ORC' + p.n);
});
gancho('enviar.extra', h => {
  if (pedidoDo(h)) return '';
  const qs = faixas(h.calc), pct = pctDe(h), t = cent(total(h)), v = entradaDe(t, pct);
  return [qs.length ? fichas({ rotulo: 'Quantas ele quis?', opcoes: qs.map(q => [q, q]), ac: 'venda.quis' }) : '',
    pixOk() ? fichas({ rotulo: 'Pedir entrada', valor: pct, opcoes: [[0, 'Não'], [30, '30%'], [50, '50%']], ac: 'venda.entrada' }) : '',
    pct && !qs.length ? html`<p class="venda-entrada">${brl(v)} para começar, ${brl(t - v)} na entrega.</p>` : ''];
});
acao('venda.entrada', ({ valor }) => { mexer(+valor ? `Entrada de ${valor}%.` : 'Sem entrada.', () => { orc().calc.entrada = +valor; }); });
acao('venda.quis', ({ valor }) => { mexer(`Pedido de ${plural(+valor, 'peça', 'peças')}.`, () => { const h = orc(), c = h.calc; c.qty = +valor; delete c.faixas; h.r = compute(c); }); });

gancho('quantidade.extra', h => {
  const c = h.calc, qs = c.faixas || []; if (textoFalta(c)) return '';
  return html`<div class="venda-qtds">${chave({ rotulo: 'Mostrar até 3 quantidades no orçamento', ligada: qs.length > 0, ac: 'venda.faixas' })}${!qs.length ? '' : num(c.target) ? nota('O valor está fechado. Volte ao preço calculado para usar quantidades.')
    : [fichas({ valor: qs, opcoes: [1, 2, 5, 10, 20, 50].map(q => [q, q]), ac: 'venda.faixa' }), contas(qs.map(q => { const r = comQtd(c, q); return [plural(q, 'peça', 'peças'), `${brl(r.unit)} cada, ${brl(r.total)}`]; }))]}</div>`;
});
acao('venda.faixas', () => { mexer('', () => { const c = orc().calc; if (c.faixas) delete c.faixas; else c.faixas = [1, 5, 10]; }); });
acao('venda.faixa', ({ valor }) => {
  const q = +valor, qs = orc().calc.faixas, tem = qs.includes(q);
  if (!tem && qs.length >= 3) return avisar('São no máximo 3. Desmarque uma antes.');
  mexer('', () => { const c = orc().calc, n = tem ? qs.filter(x => x !== q) : [...qs, q].sort((a, b) => a - b); if (n.length) c.faixas = n; else delete c.faixas; });
});

// ---------- Receber no Pix ----------
gancho('pedido.mudou', (o, campo) => {
  const h = orcamento(o.budgetId), pct = campo === 'criado' && pctDe(h); if (pct) o.entrada = entradaDe(cent(vl(o)), pct);
  if (campo === 'cancelado' && h) { h.lemb = 2; h.lembEm = agora(); }   // ele respondeu e depois desistiu: nada de "não respondeu"
});
const soEntrada = o => o.entrada > 0 && !recebido(o) && !o.pronto && !o.entregue;   // depois de pronto não há mais "para começar": cobra tudo
function entradaDo(o) {   // pedido corrigido junto com o orçamento: a entrada acompanha, como no PDF novo
  const h = orcamento(o.budgetId), pct = pctDe(h); return pct && cent(total(h)) === cent(vl(o)) ? entradaDe(cent(vl(o)), pct) : o.entrada;
}
const aCobrar = o => cent(soEntrada(o) ? Math.min(entradaDo(o), aReceber(o)) : aReceber(o));
const codigoDe = o => codigo(aCobrar(o), 'ORC' + publicoPedido(o).n);
const semNbsp = v => brl(v).replace(/\s/g, ' ');
gancho('pedido.extra', o => {
  if (o.cancelado || !(aReceber(o) > 0) || !pixOk()) return '';
  const d = { id: o.id };
  return html`<h2>Receber ${brl(aCobrar(o))} no Pix</h2><div class="pilha">${botao('Mandar mensagem', 'venda.avisar', { d: { ...d, k: soEntrada(o) ? 'entrada' : 'cobrar' } })}${botao('Mandar o código Pix', 'venda.codigo', { d })}${botao('Mostrar QR', 'venda.qr', { d })}</div>
    <p class="apoio venda-ajuda">Confira no app do banco, não pelo comprovante. Quando cair, toque em Recebi.</p>`;
});
const NAO_SAIU = 'O código Pix não saiu certo. Confira a chave em Ajustes, Pix.';
acao('venda.codigo', ({ id }) => { const o = pedido(id), s = codigoDe(o); return s ? abrirZap(o.fone, s) : avisar(NAO_SAIU); });   // sozinho: junto com texto, quem copia leva tudo e o banco recusa
acao('venda.qr', ({ id }) => folha({ titulo: 'Pix', corpo: () => {
  const o = pedido(id), s = o && aReceber(o) > 0 && pixOk() && codigoDe(o);
  return s ? html`${qr(s)}<p class="venda-valor num">${brl(aCobrar(o))}</p><p class="venda-nome">${pix().nome}</p>` : nota(o && !aReceber(o) ? 'Este pedido já está pago.' : NAO_SAIU);
} }));

// ---------- Hoje ----------
const dia0 = d => new Date(d).setHours(12, 0, 0, 0), diasEntre = (a, b) => Math.round((dia0(b) - dia0(a)) / 864e5);
const maisDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const uteisEntre = (a, b) => { let n = 0; for (let d = new Date(a); dia0(d) < dia0(b);) { d = maisDias(d, 1); if (d.getDay() % 6) n++; } return n; };
const primeiro = s => (s || '').trim().split(/\s+/)[0];
const lembretes = h => h.lembEm > h.envEm ? h.lemb || 0 : 0;   // mandou o orçamento de novo: conta de novo
const valeAte = h => { if (h.ate !== undefined) return h.ate ? new Date(h.ate) : null; const n = Math.floor(num(h.calc?.validade || S.loja.validade)); return n > 0 ? maisDias(h.envEm, n) : null; };
const totalCliente = h => { const qs = h.calc ? faixas(h.calc) : []; return qs.length ? 'a partir de ' + semNbsp(Math.min(...qs.map(q => comQtd(h.calc, q).total))) : semNbsp(total(h)); };
/* O que fazer hoje com este pedido (o) ou orçamento (h): { k, urg, texto, botao } ou null. A primeira regra que valer. */
function proximo(h, o, hoje) {
  if (o) {
    if (o.cancelado) return null;
    const av = o.avisos || {}, falta = aReceber(o) > 0, nome = primeiro(o.client), podeCobrar = [av.entrada, av.cobrar].every(x => !x || diasEntre(x, hoje) >= 7);
    if (o.pronto && !o.entregue) { if (!av.pronto && o.prontoEm && diasEntre(o.prontoEm, hoje) <= 15) return { k: 'pronto', urg: 0, texto: `${o.name} ficou pronto`, botao: 'Avisar' }; }   // pronto há mais tempo é pedido antigo que ficou sem marcar
    if (falta && soEntrada(o) && diasEntre(o.approved, hoje) >= 1 && podeCobrar && pixOk()) return { k: 'entrada', urg: 1, texto: nome ? `${nome} ainda não pagou a entrada` : `Falta a entrada: ${o.name}`, botao: 'Cobrar a entrada' };
    if (falta && o.entregue && o.entregueEm && diasEntre(o.entregueEm, hoje) >= 7 && podeCobrar) return { k: 'cobrar', urg: 2, texto: `Falta ${brl(aReceber(o))} do ${o.name}`, botao: 'Cobrar' };
    return null;
  }
  if (h.rasc || !h.envEm || h.st === 'recusado' || !h.calc || h.edited > h.envEm) return null;   // corrigido e ainda não mandado: o cliente não viu este preço
  const n = lembretes(h), ha = diasEntre(h.envEm, hoje), ate = valeAte(h), resta = ate && diasEntre(hoje, ate), nome = primeiro(h.calc.cname);
  if (ate && resta >= 0 && resta <= 1 && ha >= 1 && n < 2 && !(n && diasEntre(h.lembEm, hoje) < 1)) return { k: 'vencendo', urg: 3, texto: `O preço do ${h.name} vale até ${resta ? 'amanhã' : 'hoje'}`, botao: 'Avisar' };
  if (!n && ha <= 15 && uteisEntre(h.envEm, hoje) >= 2) return { k: 'lembrar', urg: 4, texto: `${nome ? nome + ' não respondeu' : 'Sem resposta'}: ${h.name}, ${totalCliente(h)}`, botao: 'Lembrar' };
  return null;
}
function paraHoje() {
  const hoje = new Date(), item = (h, o) => { const x = proximo(h, o, hoje); return x && { ...x, id: (o || h).id, em: o ? o.approved : h.envEm }; };
  return [...S.orders.map(o => item(null, o)), ...S.history.filter(h => h.envEm && !pedidoDo(h)).map(h => item(h))].filter(Boolean).sort((a, b) => a.urg - b.urg || String(a.em).localeCompare(String(b.em)));
}
const deHoje = ({ id, k, texto, botao: rotulo }) => html`<div class="venda-item">${linha({ titulo: texto, ac: 'venda.abrir', d: { id, k } })}<div class="venda-bts">${botao(rotulo, 'venda.avisar', { d: { id, k } })}${botao('Dispensar', 'venda.dispensar', { tipo: 'texto', d: { id, k } })}</div></div>`;
gancho('inicio.cartoes', () => {
  const l = paraHoje();
  return l.length ? html`<div class="cartao venda-hoje"><h2>Hoje</h2>${l.slice(0, 3).map(deHoje)}${l.length > 3 ? botao(`Ver todos (${l.length})`, 'venda.todos', { tipo: 'texto' }) : ''}</div>` : '';
});
acao('venda.todos', () => folha({ titulo: 'Hoje', corpo: () => { const l = paraHoje(); return l.length ? l.map(deHoje) : vazio('Nada para hoje.'); } }));
const doOrc = k => k === 'vencendo' || k === 'lembrar';
acao('venda.abrir', ({ id, k }) => doOrc(k) ? folhaOrcamento(id) : folhaPedido(id));
const registra = (aviso, { id, k }) => { mexer(aviso, () => {
  if (doOrc(k)) { const h = orcamento(id); h.lemb = lembretes(h) + 1; h.lembEm = agora(); } else { const o = pedido(id); o.avisos = { ...o.avisos, [k]: agora() }; }
}); };
acao('venda.dispensar', d => registra('Dispensado.', d));
acao('venda.avisar', async d => {
  const { id, k } = d, h = doOrc(k) && orcamento(id), o = !h && pedido(id);
  const texto = h ? mensagem(k, { ...publico(h), validade: valeAte(h) || '' }, { total: totalCliente(h) }) : mensagem(k, publicoPedido(o), k === 'entrada' ? { entrada: semNbsp(aCobrar(o)) } : {});
  if (await abrirZap(h ? h.calc.phone : o.fone, texto)) registra('Marcado como avisado.', d);
});

// ---------- O cliente achou caro? Só o dono vê ----------
function menores(c) {   // 5%, 10% e 15% a menos, em valor redondo, nunca abaixo do que custa
  const r = compute(c), baixo = v => { const p = v < 50 ? 1 : 5; return Math.floor(v / p + 1e-9) * p; };
  return { piso: r.piso, valores: [...new Set([5, 10, 15].map(p => baixo(r.total * (1 - p / 100))))].filter(v => v > 0 && v >= r.piso).map(v => ({ v, sobra: compute({ ...c, target: v }).sobra })) };
}
function alternativas(c) {   // o que muda de verdade o preço; muda(c) devolve só os campos trocados
  const hoje = compute(c), out = [], sem = nome => 'Sem ' + nome[0].toLowerCase() + nome.slice(1);
  const tenta = (rotulo, muda) => { const r = compute({ ...c, target: '', ...muda(c) }); if (r.unit <= hoje.unit * 0.97 && r.sobra > 0) out.push({ rotulo, muda, r }); };
  for (const x of [2, 3, 5, 10]) { if (out.length) break; tenta(`Levando ${hoje.qty * x}`, () => ({ qty: hoje.qty * x })); }
  const usados = [...new Set(c.plates.flatMap(p => p.lines.filter(l => num(l.g)).map(l => l.fil)))], atual = usados.length === 1 && achar(c, 'filaments', usados[0]), pg = f => f.price / f.weight;
  const barato = atual && S.filaments.filter(f => f.material === atual.material && f.price > 0 && f.weight > 0 && pg(f) < pg(atual)).sort((a, b) => pg(a) - pg(b))[0];
  if (barato) tenta('Com ' + barato.name, c => ({ plates: c.plates.map(p => ({ ...p, lines: p.lines.map(l => ({ ...l, fil: barato.id })) })) }));
  for (const x of c.ins || []) { const i = achar(c, 'insumos', x.id); if (i?.name) tenta(sem(i.name), c => ({ ins: (c.ins || []).filter(y => y.id !== x.id) })); }
  if (num(c.pressa)) tenta('Sem pressa', () => ({ pressa: '' }));
  if (num(c.work) || num(c.workPp)) tenta('Sem mão de obra', () => ({ work: '', workPp: '' }));
  return out.slice(0, 4);
}
function caro(h) {
  const c = h.calc, { piso, valores } = menores(c), alt = alternativas(c), d = { id: h.id };
  return html`<h2>Baixar um pouco</h2>${valores.length ? valores.map(({ v, sobra }) => linha({ titulo: brl(v), apoio: `sobram ${brl(sobra)}`, ac: 'venda.baixar', d: { ...d, v } })) : html`<p>Não dá para baixar: abaixo de ${brl(piso)} você paga para trabalhar.</p>`}
    ${alt.length ? html`<h2>Ou mude o pedido</h2>${alt.map(({ rotulo, r }) => linha({ titulo: `${rotulo}: ${rotulo.startsWith('Levando') ? `${brl(r.unit)} cada, ` : ''}${brl(r.total)}`, ac: 'venda.trocar', d: { ...d, rotulo } }))}` : ''}`;
}
const cabeCaro = h => h?.calc && !pedidoDo(h) && !textoFalta(h.calc) && total(h) > 0;
gancho('conta.extra', velho => { const h = orcamento(velho.id); return cabeCaro(h) ? html`<details class="venda-caro"><summary class="linha extra-abre"><span class="meio"><b>O cliente achou caro?</b></span></summary><div id="venda-caro">${caro(h)}</div></details>` : ''; });
addEventListener('input', () => { const el = $('#venda-caro'), h = el && orc(); if (h) el.innerHTML = cabeCaro(h) ? seguro(caro(h)) : ''; });   // na folha da conta, digitar não redesenha
function aplica(id, texto, muda) {   // no guardado, vai para o rascunho de correção
  const h = orcamento(id), x = h.rasc ? h : corrigirOrc(id);
  if (x) mexer(texto, () => {
    if (x !== h) Object.assign(x, { calc: structuredClone(h.calc), viu: h.edited || '' });   // havia correção pela metade: o preço tocado é o deste orçamento, não o dela
    delete x.calc.fixado; Object.assign(x.calc, muda(x.calc)); });
}
acao('venda.baixar', ({ id, v }) => aplica(id, `Valor fechado em ${brl(+v)}.`, () => ({ target: v })));
acao('venda.trocar', ({ id, rotulo }) => { const a = alternativas(orcamento(id).calc).find(a => a.rotulo === rotulo); if (a) aplica(id, rotulo + '.', c => ({ target: '', ...a.muda(c) })); });
})();
