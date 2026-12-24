/* v:20261224-100433 */
/* js/extras.js: + Adicionar, uma folha por extra, a conta do dono e a tela Cliente. A conta vem pronta de compute(c). */
(() => { 'use strict';
const calc = () => orc().calc;
const taxas = c => congelado(c) ? c.base.settings : S.settings;
const reais = v => v < 0 ? '− ' + brl(-v) : brl(v);
const minutos = n => mostraNum(n) + ' min';

// ---------- O que muda enquanto ele digita: só estas partes são refeitas, para o campo em foco não ser trocado ----------
const PARTES = new Map();
const parte = (nome, fn) => { PARTES.set(nome, fn); return html`<div data-parte="${nome}">${fn()}</div>`; };
function vivo() {
  for (const e of $$('[data-parte]')) if (e.closest('dialog')?.open ?? true) e.innerHTML = seguro(PARTES.get(e.dataset.parte)());
  const d = $('#folha'), y = scrollY;
  if (d.contains(document.activeElement) && !d.matches(':modal')) { desenharTela(); scrollTo(0, y); }   // PC: a tela ao lado acompanha
}
const pronto = h => botao('Pronto' + (h.rasc && !textoFalta(h.calc) ? `, ${temEstimativa(h.calc) ? '≈ ' : ''}${brl(total(h))}` : ''), 'app.folhaFechar', { tipo: 'cheio' });
const abre = f => folha({ rodape: () => parte('pronto', () => orc() ? pronto(orc()) : ''), aoFechar: redesenhar, ...f });
const doCalc = (k, rotulo, tipo, mais = {}) => campo({ nome: k, rotulo, tipo, valor: calc()[k], ac: 'extra.calc', d: { k }, ...mais });
digitou('extra.calc', (v, { k }) => { calc()[k] = v; if (k === 'target') delete calc().fixado; vivo(); });
acao('extra.poe', ({ k, valor }) => mexer(k === 'semMin' ? 'Sem o valor mínimo neste orçamento.' : '', () => { calc()[k] = valor; if (k === 'target') delete calc().fixado; }));

// ---------- O que já tem: serve à folha Adicionar e à tela Preço ----------
function resumo(h) {   // { qual: [título, texto curto, linha da tela Preço] }; sem texto = não tem
  const c = h.calc, r = compute(c), ins = c.ins || [], ds = dIds(c).map(id => achar(c, 'discounts', id)).filter(Boolean), fs = c.photos || [];
  const mao = [num(c.work) && minutos(num(c.work)) + (r.qty > 1 || num(c.workPp) ? ' por peça' : ''), num(c.workPp) && minutos(num(c.workPp)) + ' no pedido'].filter(Boolean).join(', ');
  const outros = num(c.extra) || num(c.extraPp) ? 'incluídos' : '', { prazo, validade } = Object.fromEntries(['prazo', 'validade'].map(k => [k, num(c[k] || S.loja[k])]));
  const quando = [prazo && plural(prazo, 'dia útil', 'dias úteis'), validade && 'vale ' + plural(validade, 'dia', 'dias')].filter(Boolean).join(', ');
  return {
    desconto: ['Desconto', ds.length ? mostraNum(Math.min(100, soma(ds, d => d.pct))) + '%' : '', { apoio: ds.map(d => `${d.name}, ${mostraNum(d.pct)}%`).join(' · ') + (r.target ? '. Com valor fechado, os descontos não contam.' : r.noMinimo ? '. Não entra no valor mínimo do pedido.' : ''), direita: r.discount ? reais(-r.discount * r.qty) : '' }],
    frete: ['Frete', r.frete ? brl(r.frete) : '', { direita: brl(r.frete) }],
    insumos: ['Insumos', ins.length ? String(ins.length) : '', { apoio: r.insumos.map(x => `${mostraNum(x.q)} ${x.name}${x.pp ? ' por pedido' : r.qty > 1 ? ' por peça' : ''}`).join(', '), direita: r.insumos.length ? 'incluídos' : '' }],
    mao: ['Mão de obra', mao, { apoio: mao, direita: r.labor ? 'incluída' : '' }],
    outros: ['Embalagem e outros', outros, { direita: outros }],
    medidas: ['Medidas', (c.dims || '').trim(), { apoio: c.dims }],
    fotos: ['Fotos', fs.length ? plural(fs.length, 'foto', 'fotos') : '', { direita: plural(fs.length, 'foto', 'fotos') }],
    prazo: ['Prazo e validade', quando, { apoio: quando }]
  };
}
gancho('preco.linhas', h => { const r = resumo(h); return ['insumos', 'mao', 'outros', 'desconto', 'frete', 'medidas', 'fotos', 'prazo'].filter(q => r[q][1]).map(q => linha({ titulo: r[q][0], ...r[q][2], ac: 'extra.abrir', d: { qual: q } })); });
gancho('preco.avisos', h => {
  const c = h.calc, r = compute(c);
  return [r.qty > 1 && (c.ins || []).map((x, i) => {
    const f = achar(c, 'insumos', x.id), nome = semAcento(f?.name); if (!num(x.q) || x.pp || !/\b(caixa|saco|envelope|etiqueta|cartao)/.test(nome)) return '';
    return nota(html`${f.name} está sendo ${/\b(caixa|etiqueta)/.test(nome) ? 'cobrada' : 'cobrado'} ${mostraNum(num(x.q) * r.qty)} vezes.${botao('Cobrar 1 por pedido', 'extra.umPorPedido', { d: { i } })}`, 'atencao');
  }), (num(c.work) || num(c.workPp)) && !num(taxas(c).labor) ? nota(html`A mão de obra está sem valor.${botao('Dizer quanto vale 1 hora', 'extra.abrir', { d: { qual: 'mao' } })}`, 'atencao') : ''];
});
acao('extra.umPorPedido', d => mexer('Cobrando 1 por pedido.', () => { Object.assign(calc().ins[d.i], { q: '1', pp: 1 }); }));

// ---------- + Adicionar ----------
function folhaAdicionar() {
  const l = (r, q, apoio) => linha({ titulo: r[q][0], apoio, direita: r[q][1], ac: 'extra.abrir', d: { qual: q } });
  abre({ titulo: 'Adicionar', corpo: () => {
    const r = resumo(orc());
    return html`<div class="extra-lista"><h2 class="extra-grupo">Muda o preço</h2>${linha({ titulo: 'Outra placa, do arquivo', ac: 'extra.doArquivo' })}${linha({ titulo: 'Outra placa, sem arquivo', ac: 'extra.semArquivo' })}${l(r, 'desconto')}${l(r, 'frete')}${l(r, 'insumos', 'ímã, argola, parafuso')}${l(r, 'mao')}${l(r, 'outros')}
      <h2 class="extra-grupo">Só aparece no orçamento</h2>${l(r, 'medidas')}${l(r, 'fotos')}${l(r, 'prazo')}</div>`;
  } });
}
acao('extra.abrir', d => folhaExtra(d.qual));
acao('extra.doArquivo', () => { fecharFolha(true); return escolherArquivos({ somar: true }); });
acao('extra.semArquivo', () => {
  const h = orc(); mexer('', () => { h.calc.plates.push({ ...novaPlaca(), lines: [{ fil: ultimoFil(), g: '' }] }); });
  ir(`o/${h.id}/peca`);
});

// ---------- Uma folha por extra ----------
let pedeHora = false, escolhendo = false, busca = '';
const FOLHAS = {
  desconto: ['Desconto', () => {
    const c = calc(), ids = dIds(c), todos = [...new Set([...S.discounts.map(d => d.id), ...ids])].map(id => achar(c, 'discounts', id)).filter(Boolean), meus = todos.filter(d => ids.includes(d.id));
    return [num(c.target) ? nota('Com valor fechado, os descontos não contam.') : '', todos.length ? '' : vazio('Nenhum desconto guardado. Exemplo: Pedido de 3 peças, 10%.'),
      todos.map(d => chave({ rotulo: `${d.name}, ${mostraNum(d.pct)}%`, ligada: ids.includes(d.id), ac: 'extra.desconto', d: { id: d.id } })),
      meus.length > 1 ? html`<p class="extra-frase">Somam ${mostraNum(Math.min(100, soma(meus, d => d.pct)))}%</p>` : '', botao('+ Desconto novo', 'extra.descontoNovo', { tipo: 'texto' })];
  }],
  frete: ['Frete', () => doCalc('frete', 'Frete (R$)', 'dinheiro', { ajuda: 'Entra no total, separado da peça.' })],
  insumos: ['Insumos', () => {
    const c = calc(), ins = c.ins || [], lista = escolhendo || !ins.length;
    return [ins.map((x, i) => {
      const f = achar(c, 'insumos', x.id);
      return html`<div class="cartao"><b>${f ? f.name : 'Insumo apagado'}</b>${f && f.qty ? html`<p class="apoio">${brl(f.price / f.qty)} cada</p>` : ''}${campo({ nome: 'q' + i, rotulo: 'Quantidade', tipo: 'numero', valor: x.q, ac: 'extra.insQ', d: { i } })}${fichas({ valor: x.pp ? 1 : 0, opcoes: [[0, 'Por peça'], [1, '1 por pedido']], ac: 'extra.insPp', d: { i } })}${botao('Tirar', 'extra.insTira', { tipo: 'texto', d: { i } })}</div>`;
    }), !S.insumos.length ? (ins.length ? '' : vazio('Nenhum insumo. Exemplo: 50 ímãs por R$ 10,00 viram R$ 0,20 cada.'))
      : !lista ? html`<div class="pilha">${botao('+ Insumo', 'extra.insLista')}</div>`
      : [S.insumos.length > 8 ? campo({ nome: 'busca', rotulo: 'Buscar', valor: busca, ac: 'extra.busca' }) : '', parte('insumos', () => aosPoucos(maisUsados('insumos').filter(f => semAcento(f.name).includes(semAcento(busca.trim()))), f => linha({ titulo: f.name, direita: f.qty ? brl(f.price / f.qty) : '', ac: 'extra.insPoe', d: { id: f.id } }), 'insumos'))],
    lista ? botao('+ Insumo novo', 'extra.insNovo', { tipo: 'texto' }) : ''];
  }],
  mao: ['Mão de obra', () => {
    const vale = k => parte('vale-' + k, () => html`<output>${brl(num(calc()[k]) / 60 * num(taxas(calc()).labor))}</output>`);
    return [pedeHora ? campo({ nome: 'hora', rotulo: 'Quanto vale 1 hora sua? (R$)', tipo: 'dinheiro', valor: num(taxas(calc()).labor) || '', ac: 'extra.hora' }) : '',
      html`<div class="extra-lado">${doCalc('work', 'Minutos por peça', 'numero')}${vale('work')}</div><div class="extra-lado">${doCalc('workPp', 'Minutos uma vez no pedido', 'numero')}${vale('workPp')}</div>`];
  }],
  outros: ['Embalagem e outros', () => [doCalc('extra', 'Valor por peça (R$)', 'dinheiro'), doCalc('extraPp', 'Valor uma vez no pedido (R$)', 'dinheiro', { ajuda: 'Entra na conta da peça. Para frete, use Frete.' })]],
  medidas: ['Medidas', () => {
    const mm = [...new Set(calc().plates.filter(p => p.arq?.mm?.length === 3).map(p => p.arq.mm.map(n => mostraNum(n, 0)).join(' × ') + ' mm'))];
    return [doCalc('dims', 'Medidas', 'texto', { dica: '80 × 40 × 120 mm' }), mm.length ? html`<div class="pilha">${mm.map(m => botao('Usar ' + m, 'extra.poe', { d: { k: 'dims', valor: m } }))}</div>` : ''];
  }],
  fotos: ['Fotos', () => {
    const fs = calc().photos || [];
    return [html`<div class="fotos">${fs.map((f, i) => html`<div class="extra-foto"><img alt="Foto ${i + 1}" data-foto="${f}"${foto(f) ? html` src="${foto(f)}"` : ''}>${botao('Tirar', 'extra.fotoTira', { tipo: 'texto', d: { i } })}</div>`)}</div>`,
      fs.length > 1 ? botao('Tirar todas', 'extra.fotoTira', { tipo: 'texto' }) : '',
      fs.length >= 3 ? html`<p class="apoio">3 de 3 fotos. Apague uma para trocar.</p>` : html`<div class="pilha">${botao('Colocar foto', 'extra.fotoPoe')}</div>${aparelho() === 'PC' ? html`<p class="apoio">Ou aperte Ctrl+V.</p>` : ''}`];
  }],
  prazo: ['Prazo e validade', () => [['prazo', 'Fica pronto em (dias úteis)'], ['validade', 'O preço vale por (dias)']].map(([k, rotulo]) => [
    doCalc(k, rotulo, 'inteiro', { valor: calc()[k] || S.loja[k] }),
    parte('todos-' + k, () => { const meu = calc()[k], deTodos = S.loja[k];
      return meu || deTodos ? [!meu && html`<p class="apoio">Vale o de todos: ${deTodos}.</p>`, chave({ rotulo: 'Usar em todos', ligada: !!deTodos && num(meu || deTodos) === num(deTodos), ac: 'extra.todos', d: { k } })] : html`<p class="apoio">Vazio: não aparece para o cliente.</p>`; })])]
};
function folhaExtra(qual) {
  const [titulo, corpo] = FOLHAS[qual];
  pedeHora = qual === 'mao' && !num(taxas(calc()).labor); escolhendo = false; busca = '';
  abre({ titulo, corpo });
}
acao('extra.desconto', ({ id }) => mexer('', () => { const c = calc(), ids = dIds(c); c.discs = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]; }));
acao('extra.descontoNovo', async () => { const id = await abrirCadastro('discounts'); if (id && orc()) mexer('', () => { calc().discs = [...new Set([...dIds(calc()), id])]; }); });
digitou('extra.insQ', (v, d) => { calc().ins[d.i].q = v; vivo(); });
acao('extra.insPp', d => mexer('', () => { calc().ins[d.i].pp = +d.valor; }));
acao('extra.insTira', d => mexer('Insumo tirado.', () => { calc().ins.splice(d.i, 1); }));
acao('extra.insLista', () => { escolhendo = true; redesenhar(); });
digitou('extra.busca', v => { busca = v; vivo(); });
function poeInsumo(id) {
  escolhendo = false; busca = '';
  mexer('', () => { const ins = calc().ins ||= [], x = ins.find(x => x.id === id); if (x) x.q = String(num(x.q) + 1); else ins.push({ id, q: '1' }); });
}
acao('extra.insPoe', d => poeInsumo(d.id));
acao('extra.insNovo', async () => { const id = await abrirCadastro('insumos'); if (id && orc()) poeInsumo(id); });
digitou('extra.hora', v => { S.settings.labor = num(v); if (congelado(calc())) calc().base.settings.labor = num(v); vivo(); });
acao('extra.fotoPoe', () => { const h = orc(); pegarFotos(3 - (h.calc.photos || []).length).then(novas => { if (novas.length) mexer('', () => { h.calc.photos = [...(h.calc.photos || []), ...novas].slice(0, 3); }); }); });   // não devolve a promessa, como em peca.foto
acao('extra.fotoTira', d => mexer(d.i ? 'Foto apagada.' : 'Fotos apagadas.', () => { d.i ? calc().photos.splice(d.i, 1) : calc().photos = []; }));
acao('extra.todos', ({ k }) => mexer('', () => {
  const c = calc(), v = c[k] || S.loja[k], ligada = num(v) === num(S.loja[k]);
  c[k] = v; S.loja[k] = ligada ? '' : v;
}));

// ---------- A conta: só o dono vê ----------
const abertos = new Set(), vivoAqui = h => h.rasc && h === orc();   // aberta da lista, a conta é só leitura
const recolhe = (k, rotulo, dentro) => html`<button type="button" class="linha extra-abre" data-ac="extra.recolhe" data-k="${k}" aria-expanded="${abertos.has(k) ? 'true' : 'false'}"><span class="meio"><b>${rotulo}</b></span></button>${abertos.has(k) ? dentro() : ''}`;
acao('extra.recolhe', ({ k }) => { abertos.delete(k) || abertos.add(k); redesenhar(); if (abertos.has(k)) $(`#folha .extra-abre[data-k="${k}"]`)?.scrollIntoView({ block: 'start' }); });   // aberto no fim da folha, o conteúdo ficaria fora da vista
function contaDe(h) {   // com valor fechado o arredondamento não vale: assim o ajuste sai inteiro numa linha só
  if (h.calc) return compute(num(h.calc.target) ? { ...h.calc, round: '' } : h.calc);
  const r = h.r, qty = r.qty || 1, total = r.total ?? r.price;   // só guardou o resultado
  return { ...r, qty, total, sobra: total - num(r.frete) - (num(r.cost) + num(r.fee)) * qty };
}
function frase(h) {
  const r = contaDe(h), c = h.calc, mexe = vivoAqui(h), falta = mexe && textoFalta(c), custo = num(r.cost) * r.qty, horas = num(r.hours) * r.qty;
  const empata = String(cent(r.piso)), ruim = r.sobra < -0.005, pouco = !ruim && r.sobra < custo * 0.2;
  return [falta ? nota(html`${falta}.${botao('Completar', 'app.completar')}`, 'atencao') : '', c && menorQueFrete(c) ? nota(FRETE_MAIOR, 'atencao') : '',
    custo ? html`<p class="extra-frase">Custa ${brl(custo)} para fazer.${ruim || pouco ? '' : ` Sobram ${brl(r.sobra)} para você${horas ? `, ${brl(r.sobra / horas)} por hora de impressora` : ''}.`}</p>` : '',
    custo && ruim ? nota(html`Prejuízo de ${brl(-r.sobra)}.${r.piso ? ` Para empatar, cobre ${brl(r.piso)}.` : ''}${mexe && r.piso ? botao('Cobrar ' + brl(r.piso), 'extra.poe', { d: { k: 'target', valor: empata } }) : ''}`, 'atencao') : '',
    custo && pouco ? nota(`Quase no custo: sobram só ${brl(Math.max(0, r.sobra))}.`, 'atencao') : '',
    r.noMinimo ? nota(html`Subi para o seu mínimo de ${brl(num(taxas(c).minPedido))}.${mexe ? botao('Cobrar só ' + brl(compute({ ...c, semMin: 1 }).total), 'extra.poe', { d: { k: 'semMin', valor: 1 } }) : ''}`) : ''];
}
function arredondar(c) {
  if (num(c.target)) return '';
  const preco = round => cent(compute({ ...c, round }).price), sem = preco(''), op = [['', 'Não', sem]];
  for (const r of ['0.9', '4.9', '5']) { const v = preco(r); if (!op.some(o => o[2] === v)) op.push([r, brl(v).replace(/^R\$\s*/, ''), v]); }
  const agora = cent(compute(c).price);
  return op.length > 1 ? fichas({ rotulo: 'Arredondar', valor: op.find(o => o[2] === agora)?.[0], opcoes: op, ac: 'extra.poe', d: { k: 'round' } }) : '';
}
const porDez = c => { const v = 10 * (1 + num(c.margin === undefined || c.margin === '' ? taxas(c).margin : c.margin) / 100); return `Cada R$ 10 de custo viram ${v % 1 ? brl(v) : 'R$ ' + mostraNum(v)} de preço.`; };
function completa(h) {
  const r = contaDe(h), v = k => num(r[k]), pressa = h.calc ? num(h.calc.pressa) : 0, preco = v('price'), gross = r.gross ?? preco, lucro = v('profit'), comPressa = (v('cost') + lucro) * pressa / 100;
  const pct = x => ` (${mostraNum(x)}%)`, L = (rotulo, valor, tipo) => tipo || Math.abs(valor) >= 0.005 ? [rotulo, reais(valor), tipo] : null;
  const placas = r.plates || [], fil = new Map(); for (const m of r.mats || []) fil.set(m.name, (fil.get(m.name) || 0) + m.g);
  return html`${r.qty > 1 ? html`<p class="apoio">Por peça.</p>` : ''}${contas([
    L(`Material (${gr(r.grams)})`, v('material')), L('Insumos', v('insumoCost')), L(`Energia (${mostraNum(r.kWh)} kWh)`, v('energy')), L('Desgaste da impressora', v('machine')), L('Mão de obra', v('labor')), L('Embalagem e outros', v('extra')),
    L('Manutenção', v('maint')), L('Acabamento', v('finish')), L('Perda com falhas', v('failure')), L('Custo', v('cost'), 'soma'),
    L('Lucro' + (v('cost') ? pct(lucro / r.cost * 100) : ''), lucro), L('Pressa' + pct(pressa), comPressa), L('Taxa' + pct(gross ? v('fee') / gross * 100 : 0), v('fee')),
    h.calc && L('Arredondamento e mínimo', gross - v('cost') - lucro - comPressa - v('fee')),
    ...(r.discList || [{ name: 'Desconto', pct: v('discPct'), value: v('discount') }]).map(d => L(d.name + pct(d.pct), -d.value)), L('Preço da peça', preco, 'soma'),
    r.qty > 1 && L('× ' + plural(r.qty, 'peça', 'peças'), preco * r.qty), L('Frete', v('frete')), L('Ajuste do valor fechado', v('target') ? v('adj') : 0), L('Total', r.total, 'soma')])}
    ${placas.length ? html`<h2 class="extra-grupo">Cada placa${r.qty > 1 ? ', por peça' : ''}</h2>${placas.map(p => linha({ titulo: p.name, apoio: `${tempo(p.hours)}, ${gr(p.grams)}, custo ${brl(p.cost)}`, direita: brl(p.price) }))}${v('restPrice') >= 0.005 ? linha({ titulo: 'Insumos, mão de obra e outros', direita: brl(r.restPrice) }) : ''}` : ''}
    ${fil.size ? html`<h2 class="extra-grupo">Filamento${r.qty > 1 ? ', por peça' : ''}</h2>${contas([...fil].map(([n, g]) => [n, gr(g)]))}` : ''}`;
}
function folhaConta(h) {
  abertos.clear(); const id = h.id, este = () => S.history.find(x => x.id === id) || h;   // desfazer e juntar podem trocar o registro
  abre({ titulo: 'De onde vem este preço', rodape: () => parte('pronto', () => pronto(este())), corpo: () => {
    const h = este(), c = h.calc;
    return [html`<p class="apoio">Só você vê esta parte.</p>`, parte('frase', () => frase(este())),
      vivoAqui(h) && [doCalc('target', 'Fechar por outro valor', 'dinheiro', { ajuda: 'O cliente vê só o total novo. Os descontos param de contar.' }),
        parte('voltar', () => num(calc().target) ? botao('Voltar ao preço calculado', 'extra.poe', { tipo: 'texto', d: { k: 'target', valor: '' } }) : ''),
        parte('arredondar', () => arredondar(calc())),
        recolhe('so', 'Só neste orçamento', () => [doCalc('margin', 'Lucro (%)', 'numero', { dica: 'Em Ajustes: ' + mostraNum(taxas(c).margin) }), parte('dez', () => html`<p class="apoio">${porDez(calc())}</p>`),
          fichas({ rotulo: 'Tem pressa?', valor: num(c.pressa) || '', opcoes: [['', 'Não'], [20, '+20%'], [30, '+30%'], [50, '+50%']], ac: 'extra.poe', d: { k: 'pressa' } })])],
      recolhe('tudo', 'Ver a conta completa', () => parte('conta', () => completa(este()))), usar('conta.extra', h)];
  } });
}

// ---------- Tela Cliente ----------
const DADOS = ['cname', 'phone', 'email', 'addr'];
let escrevendo = '', maisDados = '';   // id do orçamento em que ele está digitando um nome novo; e em que abriu "Mais dados"
const campoCli = (k, rotulo, tipo) => campo({ nome: k, rotulo, tipo, valor: calc()[k], ac: 'extra.cliente', d: { k } });
const contato = () => [campoCli('phone', 'Telefone', 'fone'), campoCli('email', 'E-mail', 'email'), campoCli('addr', 'Endereço', 'texto')];
function recentes(h) {
  const nomes = new Map(S.clients.map(x => [semAcento(x.cname), x])), vistos = new Set();
  for (const o of S.history) { const x = o !== h && nomes.get(semAcento((o.calc?.cname || '').trim())); if (x) vistos.add(x); if (vistos.size >= 6) break; }
  return [...new Set([...vistos, ...S.clients])].slice(0, 6);
}
function lista(h) {
  const nome = (h.calc.cname || '').trim(), q = semAcento(nome), so = s => String(s || '').replace(/\D/g, ''), n = so(nome);
  const acha = q ? S.clients.filter(x => [x.cname, x.phone, x.email].some(t => semAcento(t).includes(q)) || (n.length > 3 && so(x.phone).includes(n))) : recentes(h);
  return [aosPoucos(acha, x => linha({ titulo: x.cname, apoio: x.phone || x.email, ac: 'extra.escolhe', d: { id: x.id } }), 'clientes'),
    maisDados === h.id ? contato() : q ? [acha.length ? '' : campoCli('phone', 'Telefone', 'fone'), botao('Mais dados', 'extra.maisDados', { tipo: 'texto' })] : '',
    navigator.contacts ? linha({ titulo: 'Pegar dos contatos', ac: 'extra.contatos' }) : '', linha({ titulo: 'Sem cliente', ac: 'extra.semCliente' })];
}
tela('o/cliente', {
  titulo: 'Para quem é?',
  desenha: ({ h }) => [campoCli('cname', 'Nome', 'nome'), (h.calc.cname || '').trim() && escrevendo !== h.id ? [contato(), botao('Trocar de cliente', 'extra.trocar', { tipo: 'texto' })] : parte('clientes', () => lista(orc()))],
  pronto: ({ h }) => { if (aparelho() === 'PC' && !h.calc.cname && !$('#folha').open && !document.activeElement.matches('input')) $('[name=cname]').focus({ preventScroll: true }); },
  botao: () => ({ rotulo: 'Ver orçamento pronto', ac: 'extra.pronto' })
});
digitou('extra.cliente', (v, { k }) => {
  const h = orc(), c = h.calc; if (k === 'cname' && !(c.cname || '').trim()) escrevendo = h.id;
  c[k] = v; if (v.trim()) delete c.semCli;
  if (k === 'cname' && escrevendo === h.id) vivo();
});
function avancar(h, dados) {
  Object.assign(h.calc, dados); escrevendo = maisDados = ''; salvar();
  const f = textoFalta(h.calc); ir(`o/${h.id}/enviar`); if (f) avisar(f + '.');
}
const vazios = () => Object.fromEntries(DADOS.map(k => [k, '']));
acao('extra.escolhe', ({ id }) => { const x = S.clients.find(x => x.id === id), h = orc(); delete h.calc.semCli; avancar(h, Object.fromEntries(DADOS.map(k => [k, x[k] || '']))); });
acao('extra.semCliente', () => avancar(orc(), { ...vazios(), semCli: 1 }));
acao('extra.trocar', () => { const h = orc(); mexer('Cliente tirado.', () => { Object.assign(h.calc, vazios()); }); scrollTo(0, 0); });
acao('extra.maisDados', () => { maisDados = orc().id; redesenhar(); $('[name=phone]')?.focus(); });
acao('extra.contatos', async () => {
  const h = orc(); let x; try { [x] = await navigator.contacts.select(['name', 'tel']); } catch { return avisar('Não consegui abrir os contatos. Digite o nome.'); }
  if (!x) return;
  delete h.calc.semCli; Object.assign(h.calc, vazios(), { cname: x.name?.[0] || '', phone: x.tel?.[0] || '' }); redesenhar(); guardaCliente(h);
});
function guardaCliente(h) {
  const x = salvarCliente(h.calc);
  if (!x && !h.calc.semCli) { erroNo('cname', 'Digite o nome ou toque em Sem cliente.'); return $('[name=cname]').focus(); }
  avancar(h, x ? Object.fromEntries(DADOS.map(k => [k, (h.calc[k] || '').trim() || x[k] || ''])) : {});   // digitou o nome inteiro sem tocar na lista: completa com o que já estava guardado
}
acao('extra.pronto', () => guardaCliente(orc()));

Object.assign(window, { folhaAdicionar, folhaExtra, folhaConta });
})();
