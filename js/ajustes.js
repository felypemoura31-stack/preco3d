/* v:20261224-090526 */
/* js/ajustes.js: a tela Ajustes, Meu preço, Minha loja, Arquivos sem fatiar, Lixeira e "Onde foi parar cada coisa". */
(() => { 'use strict';
const curto = n => brl(n).replace(',00', '');

// ---------- Ajustes ----------
tela('ajustes', { titulo: 'Ajustes', desenha() {
  const s = S.settings, l = (titulo, secao, apoio, direita) => ({ titulo, apoio, direita, ir: 'ajustes/' + secao }), n = k => String(S[k].length);
  const grupos = new Map([
    ['Preço', [l('Meu preço', 'preco', `Lucro ${mostraNum(s.margin)}%, luz ${brl(s.kwh)}`), l('Filamentos', 'filaments', '', n('filaments')), l('Insumos', 'insumos', '', n('insumos')), l('Descontos', 'discounts', '', n('discounts')), l('Impressoras', 'printers', '', n('printers')), l('Arquivos sem fatiar', 'estimativa', `Preenchimento ${mostraNum(s.infill)}%`)]],
    ['Clientes e loja', [l('Clientes', 'clients', '', n('clients')), l('Minha loja', 'loja', S.loja.nome)]], ['Seus dados', []]]);
  for (const x of usar('ajustes.linhas').flat()) grupos.set(x.grupo, [...(grupos.get(x.grupo) || []), x]);
  grupos.get('Seus dados').push(l('Lixeira', 'lixeira')); grupos.set('Ajuda', [l('Onde foi parar cada coisa', 'mapa')]);
  return [[...grupos].map(([g, ls]) => html`<h2>${g}</h2>${ls.map(linha)}`), html`<p class="apoio aj-versao">Versão ${($('script[src*="ajustes.js"]')?.src || '').split('v=')[1] || ''}</p>`];
} });

// ---------- Números de Meu preço e de Arquivos sem fatiar ----------
const TETO = { fee: 95, fail: 90, infill: 100 };
const valor = (k, rotulo, tipo, ajuda) => campo({ nome: k, rotulo, tipo, ajuda, valor: S.settings[k], ac: 'aj.valor' });
const ajudaLucro = () => `Cada R$ 10 de custo viram ${curto(10 + num(S.settings.margin) / 10)} de preço.`;
function exemplo() {
  const f = maisUsados('filaments')[0], c = { ...calcVazio(), printer: maisUsados('printers')[0]?.id || '', plates: [{ ...novaPlaca(), h: '5', lines: [{ fil: f?.id || 'exemplo', g: '100' }] }] };
  if (!f) c.base = { filaments: [{ id: 'exemplo', name: 'PLA Preto', material: 'PLA', price: 120, weight: 1000 }] };
  return `100 g de ${f?.name || 'PLA Preto'} em 5 horas sai por ${brl(compute(c).total)}.`;
}
let entrou = {};   // o valor de quando o campo recebeu o foco: é para ele que o campo vazio volta
addEventListener('focusin', e => { const { ac } = e.target.dataset || {}, k = e.target.name; if (ac === 'aj.valor' && entrou.k !== k) entrou = { k, v: S.settings[k] }; });
addEventListener('focusout', e => { const el = e.target; if (el.dataset?.ac !== 'aj.valor') return; el.value = numNoCampo(S.settings[el.name], el.dataset.tipo); erroNo(el, ''); entrou = {}; });
digitou('aj.valor', (v, d, el) => {
  const k = el.name, teto = TETO[k];
  S.settings[k] = v === '' || (k === 'density' && !num(v)) ? entrou.v ?? S.settings[k] : Math.min(num(v), teto ?? Infinity);
  if (num(v) > teto) erroNo(el, `No máximo ${teto}.`);
  if (k === 'margin') $('#aj-margin').textContent = ajudaLucro();
  if ($('#aj-exemplo')) $('#aj-exemplo').textContent = exemplo();
});
acao('aj.redondo', d => { mexer('', () => { S.settings.round = d.valor; }); });
acao('aj.falhaTudo', () => { mexer('', () => { S.settings.falhaTudo = !S.settings.falhaTudo; }); });

tela('ajustes/preco', { titulo: 'Meu preço', desenha: () => [
  html`<div class="cartao"><p id="aj-exemplo" aria-live="polite">${exemplo()}</p></div><p class="apoio aj-solto">Vale para orçamentos novos. Os já enviados não mudam.</p>`,
  valor('margin', 'Lucro (%)', 'numero', ajudaLucro()),
  valor('kwh', 'Luz (R$ por kWh)', 'fino', 'Está na sua conta de luz.'),
  valor('machine', 'Desgaste da impressora (R$ por hora)', 'dinheiro', 'Preço da impressora dividido pelas horas que ela deve durar.'),
  valor('labor', 'Minha hora (R$)', 'dinheiro', 'Para montar, lixar, pintar.'),
  valor('fail', 'Perda com falhas (%)', 'numero', 'De cada 100 g impressos, quantos vão para o lixo.'),
  valor('maint', 'Manutenção (% do material)', 'numero'), valor('finish', 'Acabamento (% do material)', 'numero'),
  valor('fee', 'Taxa do cartão, da loja ou imposto (%)', 'numero', 'O preço sobe para você receber o valor cheio.'),
  valor('minPedido', 'Mínimo por pedido (R$)', 'dinheiro', '0 desliga.'),
  fichas({ rotulo: 'Arredondar sempre', valor: S.settings.round, opcoes: [['', 'Não'], ['0.9', ',90'], ['4.9', '4,90 ou 9,90'], ['5', 'De 5 em 5']], ac: 'aj.redondo' }),
  chave({ rotulo: 'Contar luz e desgaste na perda', ligada: S.settings.falhaTudo, ac: 'aj.falhaTudo' })] });

tela('ajustes/estimativa', { titulo: 'Arquivos sem fatiar', desenha: () => [html`<p class="apoio">Só para STL e projeto ainda não fatiado.</p>`, valor('density', 'Densidade (g/cm³)', 'fino'), valor('infill', 'Preenchimento (%)', 'numero')] });

// ---------- Minha loja ----------
const loja = (k, rotulo, tipo) => campo({ nome: k, rotulo, tipo, valor: S.loja[k], ac: 'aj.loja' });
tela('ajustes/loja', { titulo: 'Minha loja', desenha: () => [html`<p class="apoio">Aparece no PDF e na imagem. Vazio não aparece.</p>`,
  loja('nome', 'Nome', 'nome'), loja('fone', 'WhatsApp', 'fone'), loja('insta', 'Instagram', 'texto'), loja('cidade', 'Cidade', 'nome'), loja('retirada', 'Retirada'), loja('pagamento', 'Pagamento'), loja('garantia', 'Garantia'),
  dupla(loja('prazo', 'Prazo (dias úteis)', 'inteiro'), loja('validade', 'Validade (dias)', 'inteiro')), html`<h2>Observações</h2>`,
  [0, 1, 2].map(i => campo({ nome: 'obs' + i, rotulo: 'Observação ' + (i + 1), tipo: 'area', valor: (S.loja.obs || [])[i], ac: 'aj.obs', d: { i } }))] });
digitou('aj.loja', (v, d, el) => { S.loja[el.name] = v; });
digitou('aj.obs', (v, d) => { const o = S.loja.obs || []; S.loja.obs = [0, 1, 2].map(i => i === +d.i ? v : o[i] || ''); });

// ---------- Lixeira ----------
const TIPO = { filaments: ['Filamento', 'o'], insumos: ['Insumo', 'o'], discounts: ['Desconto', 'o'], printers: ['Impressora', 'a'], clients: ['Cliente', 'o'], history: ['Orçamento', 'o'], orders: ['Pedido', 'o'], cash: ['Lançamento', 'o'], perdas: ['Perda', 'a'], contagens: ['Contagem', 'a'] };
let itens = null;   // o que lixeira() devolveu; null = ainda não veio
const nomeItem = x => x.reg.name || x.reg.cname || x.reg.desc || TIPO[x.lista][0], quantosOrc = () => S.history.filter(h => !h.corrige).length;
async function trazer() {
  let l; try { const vistos = new Set(); l = (await lixeira()).filter(x => { const k = x.lista + x.reg.id; return !vistos.has(k) && vistos.add(k); }); } catch (e) { console.warn(e); return avisar('A Lixeira não abriu neste aparelho.'); }
  if (location.hash !== '#/ajustes/lixeira' || (itens && J(itens.map(x => x.chave)) === J(l.map(x => x.chave)))) return;
  itens = l; redesenhar();
}
tela('ajustes/lixeira', { titulo: 'Lixeira', pronto: trazer, desenha: () => [
  !itens ? html`<p class="apoio">Abrindo.</p>` : !itens.length ? vazio('Vazia. O que você apagar fica aqui até você esvaziar.')
    : aosPoucos(itens, x => { const [t, o] = x.reg.corrige ? ['Correção', 'a'] : TIPO[x.lista]; return linha({ titulo: nomeItem(x), apoio: `${t}, ${x.motivo.replace(/^apagado/, 'apagad' + o)} ${haDias(x.em)}`, direita: botao('Devolver', 'aj.devolver', { tipo: 'texto', d: { chave: x.chave } }) }); }),
  html`<div class="pilha">${itens?.length ? botao(`Apagar ${plural(itens.length, 'item', 'itens')} de vez`, 'aj.esvaziar', { tipo: 'perigo' }) : ''}${quantosOrc() ? botao('Apagar todos os orçamentos', 'aj.apagarTodos', { tipo: 'texto' }) : ''}</div>`] });
acao('aj.devolver', async d => { const x = itens.find(x => x.chave === +d.chave); avisar(await devolver(+d.chave) ? `Devolvido: ${nomeItem(x)}.` : 'Isto não está mais na Lixeira.'); });
acao('aj.apagarTodos', async () => {
  const n = quantosOrc(), quais = n === 1 ? '1 orçamento' : `${n} orçamentos`;
  if (await perguntar({ titulo: n === 1 ? 'Apagar o orçamento?' : `Apagar os ${quais}?`, texto: `${n === 1 ? 'Ele vai' : 'Eles vão'} para a Lixeira. Pedidos e caixa não mudam.`, opcoes: [[1, `Apagar ${quais}`, 'perigo'], [0, 'Voltar', 'borda']] }) !== 1) return;
  mexer(n === 1 ? 'Orçamento apagado.' : `${quais} apagados.`, () => { S.history = []; });
  salvarJa(); await trazer();   // é ao gravar que os apagados entram na Lixeira
});
acao('aj.esvaziar', async () => {
  const t = `Apagar ${plural(itens.length, 'item', 'itens')} de vez`;
  if (await perguntar({ titulo: t + '?', texto: 'Isto não tem volta.', opcoes: [[1, t, 'perigo'], [0, 'Voltar', 'borda']] }) !== 1) return;
  await esvaziarLixeira(); avisar('Lixeira vazia.'); await trazer();
});

// ---------- Onde foi parar cada coisa ----------
const MAPA = [['Histórico', 'Orçamentos', 'orcamentos'], ['Aprovar, editar e excluir', 'Toque no orçamento', 'orcamentos'], ['Limpar histórico', 'Ajustes, Lixeira', 'ajustes/lixeira'], ['Importar .3mf, .gcode e .stl', 'Orçamentos, Abrir arquivo', 'orcamentos'],
  ['Placa manual', 'Orçamentos, Sem arquivo', 'orcamentos'], ['Nome, tempo, gramas e foto', 'Na tela Preço, toque no nome ou na placa', 'orcamentos'], ['Desconto, frete, insumos, mão de obra', 'Na tela Preço, + Adicionar', 'orcamentos'], ['Preço final desejado', 'Toque no total', 'orcamentos'],
  ['Resultado detalhado', 'Toque no total', 'orcamentos'], ['Exportar PDF', 'Na tela Enviar', 'orcamentos'], ['Produção', 'Pedidos', 'pedidos'], ['Recebimentos e gastos', 'Caixa', 'caixa'],
  ['Filamentos, Insumos, Descontos, Clientes', 'Ajustes', 'ajustes'], ['Config', 'Ajustes, Meu preço', 'ajustes/preco'], ['Backup', 'Ajustes, Cópia de segurança', 'ajustes/copias']];
tela('ajustes/mapa', { titulo: 'Onde foi parar cada coisa', desenha: () => MAPA.map(([titulo, apoio, ir]) => linha({ titulo, apoio, ir })) });
})();
