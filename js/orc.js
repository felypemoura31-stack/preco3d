/* v:20261224-093049 */
/* js/orc.js: a vida de um orçamento: rascunho, guardar, corrigir, repetir. As telas ficam nos outros arquivos. */
const orc = () => S.history.find(h => h.id === lerRota().id) || null;
const pedidoDo = h => S.orders.find(o => o.budgetId === h.id && !o.cancelado);
const total = h => h.rasc && h.calc ? compute(h.calc).total : h.r.total ?? h.r.price;
const proximaTela = h => faltas(h.calc).length ? 'peca' : 'preco';
const semNome = c => (c.name || '').trim() || 'Sem nome';

function situacao(h) {
  if (h.rasc) { const f = textoFalta(h.calc) || (h.calc.cname || h.calc.semCli ? '' : 'Falta o cliente'); return { k: 'rascunho', texto: 'Rascunho' + (f ? ': ' + f[0].toLowerCase() + f.slice(1) : ''), tipo: 'atencao' }; }
  if (pedidoDo(h)) return { k: 'aprovado', texto: 'Aprovado', tipo: 'certo' };
  if (h.st === 'recusado') return { k: 'recusado', texto: 'Não quis', tipo: '' };
  return h.envEm ? { k: 'enviado', texto: 'Enviado ' + haDias(h.envEm), tipo: '' } : { k: 'guardado', texto: 'Guardado', tipo: '' };
}

// ---------- Mais usados ----------
function usos(lista) {   // ids do mais novo para o mais antigo, nos últimos 60 orçamentos
  const tira = { filaments: c => c.plates.flatMap(p => p.lines.map(l => l.fil)), insumos: c => (c.ins || []).map(x => x.id), printers: c => [c.printer], clients: c => [S.clients.find(x => semAcento(x.cname) === semAcento((c.cname || '').trim()))?.id] }[lista];
  return S.history.slice(0, 60).filter(h => h.calc).flatMap(h => [...new Set(tira(h.calc))]).filter(Boolean);
}
function maisUsados(lista) {
  const u = usos(lista), n = new Map(), vez = new Map(); u.forEach((id, i) => { n.set(id, (n.get(id) || 0) + 1); if (!vez.has(id)) vez.set(id, i); });
  return [...S[lista]].sort((a, b) => (n.get(b.id) || 0) - (n.get(a.id) || 0) || (vez.get(a.id) ?? 1e9) - (vez.get(b.id) ?? 1e9));
}
const ultimo = lista => usos(lista).find(id => S[lista].some(x => x.id === id)) || '';
const ultimoFil = () => ultimo('filaments') || (S.filaments.length === 1 ? S.filaments[0].id : '');

// ---------- Criar e abrir ----------
function criar(calc, mais = {}) {
  const h = { id: uid(), date: new Date().toISOString(), name: semNome(calc), rasc: true, ...mais, calc, r: compute(calc) };
  S.history.unshift(h); salvar(); return h;
}
function novoOrc({ nome = '', placas, printer, qty } = {}) {
  const plates = (placas && placas.length ? placas : [novaPlaca()]).map(p => ({ ...novaPlaca(), ...p }));
  for (const p of plates) for (const l of p.lines) if (!l.fil && !l.arq) l.fil = ultimoFil();
  const h = criar({ ...calcVazio(), name: nome, plates, qty: qty || 1, printer: printer || ultimo('printers') || S.printers[0]?.id || '' });
  ir(`o/${h.id}/${proximaTela(h)}`); return h;
}
function abrirOrc(id) { const h = S.history.find(h => h.id === id); if (h) ir(`o/${id}/${h.rasc ? proximaTela(h) : 'enviar'}`); }
function rascunhoDe(h) { return S.history.find(x => x.corrige === h.id) || criar(structuredClone(h.calc), { corrige: h.id, viu: h.edited || '', name: h.name }); }
function corrigirOrc(id) {   // devolve o rascunho de correção; o original só muda em guardarCorrecao
  const h = S.history.find(h => h.id === id); if (!h?.calc) return null;
  const x = h.rasc ? h : rascunhoDe(h); ir(`o/${x.id}/${proximaTela(x)}`); return x;
}
function repetirOrc(id) {
  const v = S.history.find(h => h.id === id); if (!v?.calc) return null;
  const c = structuredClone(v.calc);
  for (const k of ['fixado', 'pressa', 'prazo', 'validade', 'semCli', 'antes', 'entrada']) delete c[k];
  Object.assign(c, { cname: '', phone: '', email: '', addr: '', discs: [], frete: '', target: '' });
  c.plates.forEach(p => { p.id = uid(); });
  if (congelado(c)) c.antes = structuredClone(c.base);
  soltar(c);
  const h = criar(c); ir(`o/${h.id}/cliente`); return h;
}

// ---------- O que cada endereço mostra ----------
function rotaCerta(h, passo) {
  if (!PASSOS.some(([k]) => k === passo)) passo = h.rasc ? proximaTela(h) : 'enviar';
  if (!h.rasc && passo !== 'enviar') return `o/${rascunhoDe(h).id}/${passo}`;   // mexer num guardado é sempre corrigir
  if (h.rasc && passo === 'enviar') {
    if (h.corrige) return `o/${h.id}/preco`;
    if (faltas(h.calc).length) return `o/${h.id}/peca`;
    if (!congelado(h.calc)) { congelarOrc(h); salvar(); }
  }
  return `o/${h.id}/${passo}`;
}
function vazioOuIgual(h) {
  if (!h.corrige) return !temConteudo(h.calc);
  const o = S.history.find(x => x.id === h.corrige); return !!o && J(o.calc) === J(h.calc);
}
function saiuDoOrc(id) {   // rascunho sem nada dentro some em silêncio
  const h = S.history.find(h => h.id === id);
  if (h?.rasc && vazioOuIgual(h)) { S.history = S.history.filter(x => x !== h); salvar(); }
}
const caraPlacas = c => J([compute(c).qty, c.plates.map(({ id, name, photo, sem, ...p }) => p)]);
function soltaFixado() {   // total antigo travado vale só para as placas e a quantidade daquele orçamento. Devolve o aviso, ou ''
  const h = orc(), c = h?.rasc && h.calc, o = c?.fixado && S.history.find(x => x.id === h.corrige);
  if (!o || caraPlacas(o.calc) === caraPlacas(c)) return '';
  const era = num(c.target); delete c.fixado; c.target = '';
  return `O total antigo, ${brl(era)}, não vale mais: agora o preço segue a conta.`;
}
function atualizaRasc() { const h = orc(); if (h?.rasc) { h.name = semNome(h.calc); h.r = compute(h.calc); } }

// ---------- Guardar. Estas duas só alteram S: quem chama põe dentro do mexer ----------
function congelarOrc(h) { h.calc.base = fotoPrecos(h.calc); }
const menorQueFrete = c => num(c.target) > 0 && num(c.target) < num(c.frete), FRETE_MAIOR = 'O valor fechado é menor que o frete.';
const precoRuim = c => !(compute(c).total > 0) ? 'O preço deu zero. Confira o tempo, as gramas e o preço do rolo.' : menorQueFrete(c) ? FRETE_MAIOR : '';
function concluirOrc(h) {
  if (!h.rasc) return true;
  const c = h.calc, r = compute(c), ruim = precoRuim(c);
  if (ruim) { avisar(ruim); return false; }
  congelarOrc(h); h.r = r; h.name = semNome(c); delete h.rasc; salvarCliente(c);
  return true;
}
async function guardarCorrecao(h) {
  const o = S.history.find(x => x.id === h.corrige), c = h.calc;
  if (!o) { delete h.corrige; salvar(); return ir(`o/${h.id}/enviar`); }   // o original foi apagado: a correção vira um orçamento comum
  if (faltas(c).length) { ir(`o/${h.id}/peca`); return avisar(textoFalta(c) + '.'); }
  const r = compute(c), p = pedidoDo(o), ruim = precoRuim(c); let atualizar = false;
  if (ruim) return avisar(ruim);
  if (h.viu !== undefined && h.viu !== (o.edited || '')) {
    const q = await perguntar({ titulo: 'Este orçamento mudou no outro aparelho.', texto: `A de lá: ${brl(total(o))}. A minha: ${brl(r.total)}.`, opcoes: [[1, 'Guardar a minha', 'borda'], [2, 'Ficar com a de lá', 'borda']] });
    if (!q || !S.history.includes(h)) return;
    if (q === 2) return descartarOrc(h);
  }
  if (p && J(o.calc) !== J(c)) {
    atualizar = await perguntar({ titulo: 'Atualizar o pedido?', texto: `Este orçamento já virou pedido. ${brl(vl(p))} → ${brl(r.total)}.` + (p.pago ? ` Já está tudo pago: o valor combinado continua ${brl(vl(p))}.` : recebido(p) ? ` Já recebeu ${brl(recebido(p))}.` : ''), opcoes: [[1, 'Atualizar'], [2, 'Deixar como está']] });
    if (!atualizar) return;
  }
  mexer('Correção guardada.', () => {
    congelarOrc(h); Object.assign(o, { calc: c, r, name: semNome(c), edited: new Date().toISOString() });
    S.history = S.history.filter(x => x !== h); salvarCliente(c);
    trocarRota(`o/${o.id}/enviar`); orcAberto = o.id; rotaAtual = location.hash;   // antes de o mexer redesenhar: o endereço do rascunho deixou de existir
    const frase = atualizar === 1 && atualizarPedido(p, o);
    return frase ? 'Correção guardada. ' + frase : undefined;
  });
  fecharFolha(true); scrollTo(0, 0);
}
function descartarOrc(h) {
  const o = h.corrige && S.history.find(x => x.id === h.corrige);
  mexer(h.corrige ? 'Mudanças descartadas.' : 'Orçamento apagado.', () => {
    S.history = S.history.filter(x => x !== h);
    trocarRota(o ? `o/${o.id}/enviar` : 'orcamentos'); orcAberto = o ? o.id : null; rotaAtual = location.hash;
  });
}

// ---------- Avisos da tela Preço ----------
gancho('preco.avisos', h => {
  const c = h.calc, hoje = totalDeHoje(c), dif = v => Math.abs(v - total(h)) > 0.01;
  if (c.fixado) return nota(`Não deu para refazer a conta deste orçamento antigo. Mantive o total de ${brl(num(c.target))}.`);
  if (congelado(c) && dif(hoje)) return nota(html`Preços de ${dia(c.base.em)}. Com os de hoje daria ${brl(hoje)}.${botao('Usar os de hoje', 'app.precosHoje')}`);
  if (c.antes && !congelado(c)) { const era = compute({ ...c, base: c.antes }).total; if (dif(era)) return nota(html`Com os preços de ${dia(c.antes.em)} dava ${brl(era)}.${botao('Usar os de ' + dia(c.antes.em), 'app.precosAntes')}`); }
  return '';
});
acao('app.precosHoje', () => mexer('Preços de hoje.', () => { soltar(orc().calc); }));
acao('app.precosAntes', () => mexer('Preços de ' + dia(orc().calc.antes.em) + '.', () => { const c = orc().calc; c.base = c.antes; delete c.antes; }));
