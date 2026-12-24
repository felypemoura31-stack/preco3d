/* v:20261224-093049 */
/* js/orcamentos.js: a tela Orçamentos e a folha de um orçamento. */
(() => { 'use strict';
let busca = '';
const achado = id => S.history.find(h => h.id === id);
const correcao = h => S.history.find(x => x.corrige === h.id);
const fotosDe = h => h.calc ? [...h.calc.plates.map(p => p.photo), ...(h.calc.photos || [])].filter(Boolean) : [];
const cliente = h => (h.calc?.cname || '').trim();

// ---------- A lista ----------
function novidade() {
  const n = S.history.filter(h => !h.rasc).length;
  return !S.viuNovidade && n ? html`<div class="cartao lista-novidade"><p>Está tudo aqui: ${plural(n, 'orçamento', 'orçamentos')}, ${plural(S.clients.length, 'cliente', 'clientes')}, ${plural(S.filaments.length, 'filamento', 'filamentos')}.</p>
    <p>Histórico agora é Orçamentos. Produção agora é Pedidos. Filamentos, Descontos e Config estão em Ajustes, no alto.</p>${botao('Entendi', 'lista.entendi')}</div>` : '';
}
function item(h) {
  const s = situacao(h);
  return linha({ foto: fotosDe(h)[0] || '', titulo: h.name, apoio: [cliente(h), dia(h.date)].filter(Boolean).join(', '), direita: h.rasc && textoFalta(h.calc) ? '' : brl(total(h)),
    etiqueta: correcao(h) ? etq('Correção não guardada', 'atencao') : s.k !== 'guardado' && etq(s.texto, s.tipo), ac: 'lista.abrir', d: { id: h.id } });
}
tela('orcamentos', { titulo: 'Orçamentos',
  desenha() {
    const todos = S.history.filter(h => !h.corrige).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0), alto = [novidade(), usar('inicio.cartoes')];
    if (!todos.length) return [alto, vazio('Nenhum orçamento neste aparelho. Abra o arquivo fatiado e o preço sai na hora.', botao('Já uso no computador', 'app.ir', { d: { rota: 'ajustes/aparelhos' } }))];
    if (todos.length <= 8) return [alto, todos.map(item)];
    const q = semAcento(busca.trim()), vale = todos.filter(h => semAcento(h.name + ' ' + cliente(h)).includes(q));
    return [alto, campo({ nome: 'busca', rotulo: 'Buscar', valor: busca, ac: 'lista.busca' }),
      vale.length ? aosPoucos(vale, item) : vazio(`Nada com “${busca.trim()}”. Tente o nome do cliente.`, botao('Limpar busca', 'lista.limpar'))];
  },
  pe: () => html`<h2>Novo orçamento</h2>${botao('Abrir arquivo', 'lista.arquivo', { tipo: 'cheio' })}${botao('Sem arquivo', 'lista.novo')}` });
const refaz = esperar(() => redesenhar(), 150); digitou('lista.busca', v => { busca = v; refaz(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('#tela [name=busca]')) { e.preventDefault(); e.stopPropagation(); e.target.blur(); } });   // na busca, Enter só fecha o teclado: na base ele apertaria o botão cheio
acao('lista.limpar', () => { busca = ''; redesenhar(); });
acao('lista.entendi', () => { mexer('', () => { S.viuNovidade = 1; }); });
acao('lista.arquivo', () => escolherArquivos());
acao('lista.novo', () => { novoOrc({ placas: [novaPlaca()] }); });
acao('lista.abrir', d => { achado(d.id)?.rasc ? abrirOrc(d.id) : folhaOrcamento(d.id); });

// ---------- A folha ----------
function folhaOrcamento(id) {
  if (!achado(id)) return avisar('Este orçamento não existe mais.');
  folha({ titulo: () => achado(id)?.name || '', corpo: () => corpo(achado(id)), rodape: () => rodape(achado(id)) });
}
function corpo(h) {
  if (!h) return '';   // apagado em outra aba
  const s = situacao(h), d = { id: h.id }, ped = pedidoDo(h), fs = fotosDe(h), bt = (rotulo, ac, tipo) => botao(rotulo, ac, { tipo, d });
  const decide = ped ? bt('Ver pedido', 'lista.pedido') : bt('Cliente aprovou', 'lista.aprovou'), apagar = bt('Apagar', 'lista.apagar', 'texto');
  const datas = `Feito em ${dia(h.date)}.${h.envEm ? ` Enviado em ${dia(h.envEm)}.` : ''}`;
  if (!h.calc) return html`<p>Este orçamento só guardou o preço, ${brl(total(h))}.</p><p class="apoio">${datas}</p><div class="pilha">${decide}${apagar}</div>`;
  const r = h.r, placas = r.plates || [{ ...r, name: 'Peça inteira' }];
  return html`${fs.length ? html`<div class="fotos">${fs.map(f => html`<img alt="" data-foto="${f}"${foto(f) ? html` src="${foto(f)}"` : ''}>`)}</div>` : ''}
    <p class="lista-resumo"><b class="num">${brl(total(h))}</b>, ${plural(r.qty || 1, 'peça', 'peças')}${cliente(h) ? `, para ${cliente(h)}` : ''}</p>
    <p>${etq(s.texto, s.tipo)} <span class="apoio">${datas}</span></p>
    <div class="pilha">${decide}${dupla(bt(correcao(h) ? 'Continuar correção' : 'Corrigir', 'lista.corrigir'), bt('Repetir', 'lista.repetir'))}</div>
    ${placas.map(p => linha({ titulo: p.name, apoio: `${tempo(p.hours * (p.rende || 1))}, ${gr(p.grams * (p.rende || 1))}` }))}
    ${s.k === 'recusado' ? fichas({ rotulo: 'Por que não quis? Se souber.', valor: h.motivo, opcoes: ['Preço', 'Prazo', 'Outro motivo'].map(x => [x, x]), ac: 'lista.motivo', d }) : ''}
    <div class="lista-menores">${bt('Ver a conta', 'lista.conta', 'texto')}${ped ? '' : s.k === 'recusado' ? bt('Reabrir', 'lista.reabrir', 'texto') : bt('Não quis', 'lista.recusou', 'texto')}${apagar}</div>`;
}
const rodape = h => !h ? '' : h.calc ? botao(h.envEm ? 'Enviar de novo' : 'Enviar', 'app.ir', { tipo: 'cheio', d: { rota: `o/${h.id}/enviar` } }) : botao('Fazer de novo', 'lista.refazer', { tipo: 'cheio', d: { id: h.id } });
acao('lista.aprovou', d => aprovar(achado(d.id)));
acao('lista.pedido', d => folhaPedido(pedidoDo(achado(d.id)).id));
acao('lista.corrigir', d => { corrigirOrc(d.id); });
acao('lista.repetir', d => { repetirOrc(d.id); });
acao('lista.refazer', d => { const n = achado(d.id).name; novoOrc({ nome: n === 'Sem nome' ? '' : n }); });
acao('lista.conta', d => folhaConta(achado(d.id)));
acao('lista.recusou', d => { mexer('Marcado como “Não quis”.', () => { achado(d.id).st = 'recusado'; }); });
acao('lista.motivo', d => { mexer('', () => { const h = achado(d.id); if (h.motivo === d.valor) delete h.motivo; else h.motivo = d.valor; }); });
acao('lista.reabrir', d => { mexer('Reaberto.', () => { const h = achado(d.id); delete h.st; delete h.motivo; }); });
acao('lista.apagar', d => { fecharFolha(); mexer('Orçamento apagado.', () => { S.history = S.history.filter(h => h.id !== d.id && h.corrige !== d.id); }); });
Object.assign(window, { folhaOrcamento });
})();
