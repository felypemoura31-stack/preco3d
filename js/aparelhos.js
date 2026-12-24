/* v:20261224-100433 */
/* js/aparelhos.js: Ajustes, "PC e celular" e "Cópia de segurança". Quem junta é dados.js; aqui só se pergunta e se conta. */
(() => { 'use strict';
const NOMES = {   // lista: [um, vários, terminação]
  history: ['orçamento', 'orçamentos', 'o'], orders: ['pedido', 'pedidos', 'o'], clients: ['cliente', 'clientes', 'o'], filaments: ['filamento', 'filamentos', 'o'], insumos: ['insumo', 'insumos', 'o'], discounts: ['desconto', 'descontos', 'o'],
  printers: ['impressora', 'impressoras', 'a'], cash: ['lançamento do caixa', 'lançamentos do caixa', 'o'], perdas: ['perda', 'perdas', 'a'], contagens: ['contagem do estoque', 'contagens do estoque', 'a']
};
const SOLTOS = { settings: 'Números de Meu preço', loja: 'Dados da loja' };
const CAMPOS = { cname: 'Nome', phone: 'Telefone', email: 'E-mail', addr: 'Endereço', nome: 'Nome da loja', fone: 'Telefone da loja', insta: 'Instagram', cidade: 'Cidade', kwh: 'Luz', machine: 'Desgaste da impressora', labor: 'Minha hora', fail: 'Perda com falhas', maint: 'Manutenção', finish: 'Acabamento', density: 'Densidade', infill: 'Preenchimento', margin: 'Lucro', fee: 'Taxa', minPedido: 'Mínimo por pedido', round: 'Arredondar', falhaTudo: 'Luz e desgaste na perda', retirada: 'Retirada', garantia: 'Garantia', pagamento: 'Pagamento', prazo: 'Prazo', validade: 'Validade' };
const quando = iso => `${haDias(iso)}, ${diaHora(iso).slice(-5)}`, maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);

// ---------- Receber ----------
function mudancas(resumo) {
  const s = [];
  for (const l in NOMES) {
    const r = resumo[l], [um, varios, o] = NOMES[l]; if (!r) continue;
    if (r.novos) s.push('+ ' + plural(r.novos, um, varios));
    if (r.trocados) s.push(plural(r.trocados, um, varios) + (r.trocados > 1 ? ' mudaram' : ' mudou') + ' lá');
    if (r.apagados) s.push(`${plural(r.apagados, um, varios)} apagad${o}${r.apagados > 1 ? 's' : ''} lá`);
  }
  for (const l in SOLTOS) if (resumo[l]) s.push(SOLTOS[l] + ' mudaram lá');
  return s;
}
const mostra = v => v === true ? 'sim' : v === false ? 'não' : v == null || v === '' ? 'vazio' : typeof v === 'number' ? mostraNum(v) : typeof v === 'object' ? 'preenchido' : String(v);
const PARTES = {   // o que mostrar de um registro inteiro; só aparece o que é diferente
  filaments: r => [r.name, brl(num(r.price)), gr(num(r.weight)), r.material, nomeCor(r.color) || r.color], insumos: r => [r.name, brl(num(r.price)), 'pacote com ' + mostra(r.qty)], discounts: r => [r.name, mostraNum(r.pct) + '%'],
  printers: r => [r.name, mostraNum(r.watts) + ' W'], history: r => [r.name, brl(r.r?.total ?? r.r?.price ?? 0), r.calc?.cname || 'sem cliente', dia(r.edited || r.date)], cash: r => [r.desc || r.name, brl(num(r.value ?? r.valor ?? r.v)), dia(r.date)]
};
function duvida(d) {   // { titulo, a, b }
  if (d.k) { const r = (S[d.l] || []).find?.(x => x.id === d.id), campo = CAMPOS[d.k] || SOLTOS[d.l] || 'Um dado'; return { titulo: r ? `${campo} de ${r.cname || r.name || ''}` : campo, a: mostra(d.a), b: mostra(d.b) }; }
  const f = PARTES[d.l] || (() => []), a = f(d.a).map(x => x ?? ''), b = f(d.b).map(x => x ?? ''), dif = a.map((x, i) => i).filter(i => a[i] !== b[i]), junta = l => dif.map(i => l[i] || 'vazio').join(', ');
  return { titulo: d.a.name || NOMES[d.l]?.[0] || 'Um registro', a: junta(a) || 'como está aqui', b: junta(b) || 'como está lá' };
}
function aplicaDuvida(d, vale) {   // a escolha ganha data: não pergunta de novo no outro aparelho
  if (Array.isArray(S[d.l])) { const i = S[d.l].findIndex(r => r.id === d.id); if (i < 0) return; if (d.k) poe(S[d.l][i], d.k, vale); else S[d.l][i] = structuredClone(vale); }
  else poe(S[d.l], d.k, vale);
  S.alt[d.id + (d.k ? '.' + d.k : '')] = S.rel = Math.max(Date.now(), (S.rel || 0) + 1);
}
const poe = (o, k, v) => { if (v === undefined) delete o[k]; else o[k] = structuredClone(v); };
const naoAbri = e => perguntar({ titulo: 'Este arquivo não entrou', texto: e.constructor === Error ? e.message : 'Não consegui abrir este arquivo.', opcoes: [[1, 'Fechar']] });
const conferir = file => { salvarJa(); return ocupado('Lendo ' + file.name, conferirArquivo(file)); };   // salvarJa: o que ele acabou de mudar precisa ter data antes de comparar

let chegou = null;   // { c, vale: ['a' | 'b'] } da folha aberta
async function arqReceber(file) {
  let c; try { c = await conferir(file); } catch (e) { return naoAbri(e); }
  const nada = !mudancas(c.resumo).length && !c.duvidas.length, eu = chegou = { c, vale: c.duvidas.map(() => 'a') };
  const de = c.de === 'backup antigo' ? 'de uma cópia antiga' : 'do ' + c.de;
  folha({
    titulo: `Veio ${de}${c.em && !isNaN(new Date(c.em)) ? `, ${haDias(c.em)} às ${diaHora(c.em).slice(-5)}` : ''}`,
    corpo: () => nada ? html`<p>Os dois aparelhos já estão iguais.</p>` : html`<ul class="arq-lista">${mudancas(c.resumo).map(t => html`<li>${t}</li>`)}</ul>${c.duvidas.map((d, i) => { const q = duvida(d); return html`<div class="arq-duvida"><p>${q.titulo} está diferente nos dois aparelhos.</p>${fichas({ rotulo: 'Qual vale?', valor: eu.vale[i], opcoes: [['a', 'Aqui: ' + q.a], ['b', 'Lá: ' + q.b]], ac: 'arq.vale', d: { i } })}</div>`; })}<p class="apoio">O que for trocado aqui fica na Lixeira.</p>`,
    rodape: () => html`<div class="pilha">${nada ? botao('Fechar', 'app.folhaVoltar', { tipo: 'cheio' }) : [botao('Juntar', 'arq.juntar', { tipo: 'cheio' }), botao('Agora não', 'app.folhaVoltar', { tipo: 'texto' })]}</div>`
  });
}
acao('arq.vale', d => { chegou.vale[d.i] = d.valor; redesenhar(); });
acao('arq.juntar', async () => {
  const { c, vale } = chegou, novos = Object.keys(NOMES).filter(l => c.resumo[l]?.novos).map(l => plural(c.resumo[l].novos, ...NOMES[l]) + ` nov${NOMES[l][2]}${c.resumo[l].novos > 1 ? 's' : ''}`);
  let ok; try { ok = await ocupado('Juntando', aplicarArquivo(c)); } catch (e) { return naoAbri(e); }
  if (c.duvidas.length) { c.duvidas.forEach((d, i) => aplicaDuvida(d, d[vale[i]])); ok = salvarJa(); }
  fecharFolha(true); redesenhar();
  if (ok) avisar('Pronto. ' + (novos.length ? novos[0] : 'Tudo junto') + '.');   // sem espaço, dados.js já avisou
});
function escolheCopia(fn) { const i = $('#arquivo'); i.onchange = () => { const f = i.files[0]; i.value = ''; if (f) fn(f).catch(quebrou); }; i.click(); }

// ---------- PC e celular ----------
const mega = n => n < 1e5 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : mostraNum(n / 1e6, 1) + ' MB';
let tamanho = '';
tela('ajustes/aparelhos', { titulo: 'PC e celular',
  desenha: () => html`<p class="arq-frase">1. Aqui, toque em Levar e mande o arquivo<span id="arq-tamanho">${tamanho}</span> para você mesmo no WhatsApp.</p><p class="arq-frase">2. No outro aparelho, baixe o arquivo e toque em Receber.</p><p class="arq-frase">Nunca mande para cliente: ele mostra seus custos.</p><div class="pilha">${botao('Levar para o outro aparelho', 'arq.levar', { tipo: 'cheio' })}${botao('Receber do outro', 'arq.receber')}</div>`,
  pronto: () => montarArquivo().then(f => { tamanho = ` (${mega(f.size)})`; const el = $('#arq-tamanho'); if (el) el.textContent = tamanho; }).catch(() => {}) });
acao('arq.levar', async () => {
  const f = await ocupado('Juntando as fotos', montarArquivo());
  if (await compartilhar([f]) === 'sem') { baixar(f); avisar('Arquivo baixado. Mande para o outro aparelho.'); }
});
acao('arq.receber', () => escolheCopia(arqReceber));

// ---------- Cópia de segurança ----------
let lista = '';
tela('ajustes/copias', { titulo: 'Cópia de segurança',
  desenha: () => html`<div class="pilha">${botao('Baixar cópia', 'arq.baixar', { tipo: 'cheio' })}${botao('Abrir cópia', 'arq.receber')}</div><h2>Cópias automáticas</h2><div id="arq-copias">${lista}</div><div class="pilha arq-fim">${botao('Trocar tudo pela cópia', 'arq.trocar', { tipo: 'texto' })}</div>`,
  pronto: () => copias().then(cs => {
    lista = cs.length ? html`${cs.map(c => html`<div class="arq-copia">${linha({ titulo: c.chave === 'antes da versão nova' ? 'Antes da versão nova' : maiuscula(quando(c.em)), apoio: plural(c.n, 'orçamento', 'orçamentos') })}${botao('Voltar para esta', 'arq.voltar', { tipo: 'texto', d: { chave: c.chave, em: c.em } })}</div>`)}` : html`<p class="apoio">Ainda não há nenhuma. O app faz sozinho, uma por dia.</p>`;
    const el = $('#arq-copias'); if (el) el.innerHTML = lista + '';
  }).catch(() => {}) });
acao('arq.baixar', async () => { baixar(await ocupado('Juntando as fotos', montarArquivo())); avisar('Cópia baixada.'); });
acao('arq.voltar', async d => {
  if (await perguntar({ titulo: `Voltar para a cópia de ${quando(d.em)}?`, texto: 'O que está aqui agora fica guardado nas cópias automáticas.', opcoes: [[1, 'Voltar para esta'], [0, 'Cancelar', 'texto']] }) !== 1) return;
  try { if (await ocupado('Voltando', voltarPara(d.chave))) avisar(`Pronto. Voltou para a cópia de ${quando(d.em)}.`); } catch (e) { return naoAbri(e); }
});
const conta = hs => { hs = hs.filter(h => !h.rasc); const u = hs.map(h => h.date).sort().at(-1), q = u && haDias(u); return [hs.length, u ? `, o último ${/^(hoje|ontem)$/.test(q) ? q : 'em ' + dia(u)}` : '']; };
async function trocarPela(file) {
  let c; try { c = await conferir(file); } catch (e) { return naoAbri(e); }
  const [n, u] = conta(S.history), [m, v] = conta(c.dados.history);
  if (await perguntar({ titulo: 'Trocar tudo pela cópia?', texto: `Neste aparelho: ${plural(n, 'orçamento', 'orçamentos')}${u}. Na cópia: ${m}${v}.`, opcoes: [[1, 'Trocar pela cópia', 'perigo'], [0, 'Voltar']] }) !== 1) return;
  try { if (await ocupado('Trocando', aplicarArquivo(c, { trocar: true }))) avisar('Pronto. Trocado pela cópia.'); } catch (e) { return naoAbri(e); }
}
acao('arq.trocar', () => escolheCopia(trocarPela));

gancho('ajustes.linhas', () => [{ grupo: 'Seus dados', titulo: 'PC e celular', apoio: '', ir: 'ajustes/aparelhos' }, { grupo: 'Seus dados', titulo: 'Cópia de segurança', apoio: '', ir: 'ajustes/copias' }]);
Object.assign(window, { arqReceber });   // só arquivos.js usa: arquivo de troca solto na tela
})();
