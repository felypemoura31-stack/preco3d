/* v:20261224-093049 */
/* js/estoque.js: quanto resta de cada filamento e insumo. Guarda só a última certeza (S.contagens) e calcula o resto pelos pedidos prontos.
   Nunca muda preço sozinho nem impede nada; sem nenhuma contagem, só existem os dois botões do cadastro. Prova: ferramentas/t07_estoque.js */
(() => { 'use strict';
// ---------- Contas ----------
const fil = id => S.filaments.find(x => x.id === id), item = id => fil(id) || S.insumos.find(x => x.id === id), tipo = x => fil(x.id) ? 'f' : 'i';
const pacote = x => num(tipo(x) === 'f' ? x.weight : x.qty) || (tipo(x) === 'f' ? 1000 : 1);   // rolo sem peso: nunca divide por zero
/* S.contagens: contagem { x, g, em, tara } diz quanto há; compra { x, mais, em } soma. Compra é registro à parte para valer a dos dois aparelhos e não apagar a contagem do outro. */
const dele = x => S.contagens.filter(c => c.x === x.id).sort((a, b) => (b.em || '').localeCompare(a.em || '')), contada = x => dele(x).find(c => c.mais === undefined);   // contou nos dois aparelhos: vale a mais recente
const visto = x => dele(x)[0].em;   // última vez que ele contou ou comprou
const est = x => { const c = contada(x), l = c ? [] : dele(x); return c || (l.length ? { ...l.at(-1), g: 0 } : null); };   // comprou sem nunca contar: zero antes da primeira compra
function conta(x, g, tara) {   // única escrita de contagem
  let c = contada(x); if (!c) S.contagens.push(c = { id: uid(), x: x.id });
  Object.assign(c, { g: cent(g), em: new Date().toISOString() }); if (tara !== undefined) c.tara = tara;
}
const comprou = (x, g, id = uid()) => S.contagens.push({ id, x: x.id, mais: cent(g - Math.min(0, resta(x) ?? 0)), em: new Date().toISOString() });   // dívida nas contas não passa para o rolo novo
const junta = (u, id, v) => { if (id && v) u[id] = (u[id] || 0) + v; };
function usoDoCalc(c) {   // { id: gramas ou unidades } do orçamento inteiro
  const u = {}, q = Math.max(1, Math.floor(num(c.qty)) || 1);
  for (const p of c.plates || []) for (const l of p.lines) junta(u, l.fil, num(l.g) * q / Math.max(1, Math.floor(num(p.rende)) || 1));
  for (const x of c.ins || []) junta(u, x.id, num(x.q) * (x.pp ? 1 : q));
  return u;
}
function usoDe(o) {   // no pedido, as gramas já vêm por peça
  const u = {}, q = o.qty || 1;
  if (!o.placas) return u;
  for (const p of o.placas) for (const m of p.mats || []) junta(u, m.id, num(m.g) * q);
  for (const x of o.ins || []) junta(u, x.id, num(x.q) * (x.pp ? 1 : q));
  return u;
}
function resta(x) {   // null = este item não é contado
  const c = est(x); if (!c) return null;
  const vale = p => p.item === x.id && p.em > c.em && !(p.fim && S.orders.some(o => o.id === p.pedido));   // pedido cancelado que voltou (Lixeira, outro aparelho) já desconta sozinho
  return num(c.g) + soma(S.contagens.filter(m => m.x === x.id && m.em >= c.em), m => m.mais || 0) - soma(S.orders.filter(o => o.pronto && o.prontoEm > c.em), o => usoDe(o)[x.id] || 0) - soma(S.perdas.filter(vale), p => num(p.g));
}
const tem = x => Math.max(0, resta(x) ?? 0);
const naFila = o => !o.pronto && !o.cancelado, preso = (x, vale = () => true) => soma(S.orders.filter(o => naFila(o) && vale(o)), o => usoDe(o)[x.id] || 0);
const velha = x => Date.now() - Date.parse(visto(x)) > 90 * 864e5;
const NUCLEO = 0.425, CHEIO = 0.854;   // carretel comum de 1 kg: núcleo de 85 mm e enrolado cheio de 171 mm num disco de 200 mm
const raio = nivel => NUCLEO + (CHEIO - NUCLEO) * nivel, parteDoPeso = nivel => (raio(nivel) ** 2 - NUCLEO ** 2) / (CHEIO ** 2 - NUCLEO ** 2);   // meia espessura é 42% do peso

function faltaMaterial(c) {   // o que não dá para este orçamento; o pior primeiro
  return Object.entries(usoDoCalc(c)).map(([id, g]) => {
    const x = item(id); if (!x || !est(x) || velha(x)) return null;
    const livre = Math.max(0, tem(x) - preso(x)), falta = livre < g - 1e-6;
    return (falta || tipo(x) === 'f' && livre < g * 1.05 + 20) && { x, g, livre, falta };
  }).filter(Boolean).sort((a, b) => b.falta - a.falta || a.livre / a.g - b.livre / b.g);
}
function compras() {
  const recentes = new Set(S.history.filter(h => h.calc && Date.now() - Date.parse(h.date) < 60 * 864e5).flatMap(h => Object.keys(usoDoCalc(h.calc))));
  return [...S.filaments, ...S.insumos].map(x => {
    if (!est(x)) return null;
    const falta = preso(x) - tem(x), baixo = -falta < pacote(x) * 0.15 && (tipo(x) === 'i' || recentes.has(x.id));
    const n = falta > 1e-6 ? Math.max(1, acima(falta / pacote(x))) : baixo ? 1 : 0;
    return n && { x, falta, n, reais: n * num(x.price) };
  }).filter(Boolean).sort((a, b) => (b.falta > 1e-6) - (a.falta > 1e-6));
}
const palavra = nome => (nome || '').trim().split(/[\s_-]/)[0];
function kitsDoHistorico() {   // a mesma combinação de insumos em 2 orçamentos com a mesma primeira palavra
  const k = {};
  for (const h of S.history) {
    const nome = palavra(h.calc?.name), ins = (h.calc?.ins || []).filter(x => item(x.id) && num(x.q)); if (h.rasc || !nome || !ins.length) continue;
    const id = JSON.stringify([semAcento(nome), ...ins.map(x => x.id + ':' + num(x.q) + (x.pp ? 'p' : '')).sort()]);
    (k[id] ??= { n: 0, nome: semAcento(nome), itens: ins.map(({ id, q, pp }) => pp ? { id, q, pp } : { id, q }) }).n++;
  }
  return Object.values(k).filter(x => x.n > 1).sort((a, b) => b.n - a.n);
}
function roloDe(desc, lista = S.filaments) {   // o item que a descrição do gasto cita; empate = não sei
  const t = semAcento(desc).match(/[a-z0-9]{3,}/g) || [], nota = f => (semAcento(f.name).match(/[a-z0-9]{3,}/g) || []).filter(x => t.includes(x)).length;
  const [a, b] = lista.map(f => [nota(f), f]).sort((a, b) => b[0] - a[0]);
  return a && a[0] && a[0] !== b?.[0] ? a[1] : null;
}

// ---------- Texto ----------
const acima = v => Math.ceil(v - 1e-6), abaixo = v => Math.floor(v + 1e-6);
const g10 = (g, arred = Math.round) => (arred(g / 10) * 10).toLocaleString('pt-BR') + ' g';   // a conta é de "cerca de": de 10 em 10
const qto = (x, g, arred) => tipo(x) === 'f' ? g10(g, arred) : mostraNum(g);
const kg = g => g >= 1000 ? mostraNum(g / 1000) + ' kg' : mostraNum(g) + ' g';
const reais = n => n && n < 0.1 ? 'R$ ' + mostraNum(n, 4) : brl(n);
const embala = (x, n) => tipo(x) === 'f' ? plural(n, 'rolo', 'rolos') : plural(n, 'pacote', 'pacotes');
const bt = (rotulo, ac, x) => botao(rotulo, ac, { d: { x: x.id } }), conferir = x => bt(tipo(x) === 'f' ? 'Conferir o rolo' : 'Conferir', 'est.quanto', x);
const sumiu = html`<p>Este item não existe mais.</p>`;

gancho('filamento.apoio', x => {
  if (!item(x.id) || !est(x)) return '';
  const r = resta(x), f = tipo(x) === 'f', p = preso(x);
  if (velha(x)) return 'Sem conferir desde ' + dia(visto(x));
  if (r < (f ? 5 : 1e-6)) return 'Acabou nas contas';
  if (!f) return `${r === 1 ? 'Resta' : 'Restam'} ${mostraNum(r)}`;
  if (r < pacote(x) * 0.15) return `Acabando: cerca de ${g10(r)}`;
  return `Resta cerca de ${g10(r)}` + (p ? `, ${g10(p)} já prometidos` : '');
});
gancho('cadastro.extra', (lista, x) => ['filaments', 'insumos'].includes(lista) ? html`<div class="est-bts">${bt('Quanto resta?', 'est.quanto', x)}${bt('Comprei', 'est.comprei', x)}</div>` : '');

// ---------- Quanto resta? ----------
const TARAS = [['voolt', 187], ['bambu', 250], ['esun', 240], ['creality', 188], ['sunlu', 189], ['elegoo', 154], ['polymaker', 140], ['overture', 155], ['geeetech', 180]];
const taraDe = x => est(x)?.tara ?? TARAS.find(([m]) => semAcento(x.name).includes(m))?.[1];
function rolo(cor, nivel) {
  const c = /^#[\da-f]{6}/i.test(cor || '') ? cor.slice(0, 7) : '#8A8D8F', carretel = distCor(c, '#ffffff') < distCor(c, '#000000') ? '#555555' : '#e0e0e0';   // o carretel contrasta com o filamento: preto no tema escuro sumia
  return html`<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="${carretel}"/>${nivel ? html`<circle cx="50" cy="50" r="${48 * raio(nivel)}" fill="${c}"/>` : ''}<circle cx="50" cy="50" r="${48 * NUCLEO}" fill="${carretel}"/><circle cx="50" cy="50" r="7"/></svg>`;
}
let q = null;   // { id, fechados, balanca }
acao('est.quanto', d => {
  q = { id: d.x, fechados: 0, balanca: false };
  folha({ titulo: 'Quanto resta?', corpo: corpoQuanto, rodape: () => { const x = item(q.id); return x && (tipo(x) === 'i' || q.balanca) ? botao('Guardar', 'est.guarda', { tipo: 'cheio' }) : ''; } });
});
function corpoQuanto() {
  const x = item(q.id); if (!x) return sumiu;
  if (tipo(x) === 'i') return html`<p>${x.name}</p>${campo({ nome: 'est-un', rotulo: 'Quantas restam?', tipo: 'numero' })}`;
  const tara = taraDe(x);
  return html`<p>${x.name}</p><div class="est-fechados"><span>Rolos fechados</span><div class="qtd"><button type="button" data-ac="est.fechado" data-n="-1" aria-label="Um a menos"${q.fechados ? '' : cru(' disabled')}>−</button><span aria-live="polite">${q.fechados}</span><button type="button" data-ac="est.fechado" data-n="1" aria-label="Um a mais">+</button></div></div>
    <p class="est-qual">Qual parece o rolo aberto?</p><div class="est-rolos">${[1, 0.75, 0.5, 0.25, 0].map(n => html`<button type="button" data-ac="est.nivel" data-n="${n}">${rolo(x.color, n)}<span>${n === 1 ? 'Cheio' : n ? '≈ ' + g10(parteDoPeso(n) * pacote(x)) : 'Acabou'}</span></button>`)}</div>
    ${q.balanca ? html`${campo({ nome: 'est-bruto', rotulo: 'Peso com o carretel (g)', tipo: 'numero' })}${campo({ nome: 'est-tara', rotulo: 'Carretel vazio (g)', tipo: 'numero', valor: tara ?? 190, ajuda: tara === undefined ? 'Pode errar 50 g.' : undefined })}` : botao('Tenho balança', 'est.balanca', { tipo: 'texto' })}`;
}
acao('est.fechado', d => { q.fechados = Math.max(0, q.fechados + +d.n); redesenhar(); });
acao('est.balanca', () => { q.balanca = true; redesenhar(); $('#folha [name="est-bruto"]')?.focus(); });
function guardaConta(g, tara) {   // g do rolo aberto; no insumo, unidades
  const x = item(q.id); if (!x) return fecharFolha();
  const f = tipo(x) === 'f', v = f ? Math.round(g) + q.fechados * pacote(x) : g;
  fecharFolha();
  mexer(f ? v ? `${x.name}: cerca de ${g10(v)}.` : `${x.name}: acabou.` : `${x.name}: ${v === 1 ? 'resta' : 'restam'} ${mostraNum(v)}.`, () => conta(x, v, tara));
}
acao('est.nivel', d => { const x = item(q.id); guardaConta(x ? parteDoPeso(+d.n) * pacote(x) : 0); });
acao('est.guarda', () => {
  const x = item(q.id), v = valores(); if (!x) return fecharFolha();
  if (tipo(x) === 'i') return v['est-un'] === '' ? erroNo('est-un', 'Digite quantas restam, por exemplo 14.') : guardaConta(num(v['est-un']));
  if (v['est-bruto'] === '') return erroNo('est-bruto', 'Digite o peso, por exemplo 690.');
  if (v['est-tara'] === '') return erroNo('est-tara', 'Digite o peso do carretel vazio, por exemplo 190.');
  const bruto = num(v['est-bruto']), tara = num(v['est-tara']);
  if (bruto < tara) return erroNo('est-bruto', 'Com o carretel tem que pesar mais que o carretel vazio.');
  guardaConta(bruto - tara, tara === (taraDe(x) ?? 190) ? undefined : tara);
});

// ---------- Comprei ----------
const ROLOS = [1000, 500, 250];
const lancados = cat => S.cash.filter(x => x.kind === 'out' && !x.comp && Date.now() - Date.parse(x.date) < 7 * 864e5 && contas05.catDe(x) === cat);   // gastos da semana lançados à mão
let c = null;   // { id, n, outroN, q, outroQ, total, ja, caixa }; ja = gasto que parece ser esta compra
acao('est.comprei', d => {
  const x = item(d.x); if (!x) return;
  const f = tipo(x) === 'f', ja = lancados(f ? 'fil' : 'ins').findLast(g => roloDe(g.desc, f ? S.filaments : S.insumos) === x);
  c = { id: x.id, n: 1, outroN: false, q: pacote(x), outroQ: !ROLOS.includes(pacote(x)), total: '', ja, caixa: !ja };
  folha({ titulo: 'Comprei', corpo: corpoCompra, rodape: rodapeCompra });
});
function contaCompra() {
  const x = item(c.id), n = Math.floor(num(c.n)), total = num(c.total), q = num(c.q), k = tipo(x) === 'f' ? 1000 : 1;
  const era = num(x.price) / pacote(x) * k, novo = n > 0 && q > 0 ? total / (n * q) * k : 0;
  return { x, n, q, total, era, novo, muda: !novo || era && Math.abs(novo / era - 1) <= 0.01 ? '' : novo > era ? 'subiu' : 'caiu' };
}
const vivoCompra = () => { const { x, era, novo, muda } = contaCompra(), un = tipo(x) === 'f' ? 'o quilo' : 'cada';
  return novo ? html`<p>Deu ${reais(novo)} ${un}.${era ? ` No cadastro está ${reais(era)}.` : ''}</p>${muda === 'caiu' ? html`<p class="apoio">Promoção passa: o próximo ${tipo(x) === 'f' ? 'rolo' : 'pacote'} pode voltar a custar ${reais(era)}.</p>` : ''}` : ''; };
function corpoCompra() {
  const x = item(c.id); if (!x) return sumiu;
  const f = tipo(x) === 'f', digita = (nome, rotulo, tipo, k) => campo({ nome, rotulo, tipo, valor: c[k], ac: 'est.compra', d: { k } });
  return html`<p>${x.name}</p>${fichas({ rotulo: f ? 'Quantos rolos?' : 'Quantos pacotes?', valor: c.outroN ? 'outro' : c.n, opcoes: [1, 2, 3, 4].map(n => [n, n]).concat([['outro', 'Outro']]), ac: 'est.ficha', d: { k: 'n' } })}${c.outroN ? digita('est-n', 'Quantos?', 'inteiro', 'n') : ''}
    ${f ? fichas({ rotulo: 'Peso de cada um', valor: c.outroQ ? 'outro' : c.q, opcoes: [[1000, '1 kg'], [500, '500 g'], [250, '250 g'], ['outro', 'Outro']], ac: 'est.ficha', d: { k: 'q' } }) : ''}${!f || c.outroQ ? digita('est-q', f ? 'Peso em gramas' : 'Quantas vieram em cada um?', 'numero', 'q') : ''}
    ${digita('est-total', 'Total pago, com frete (R$)', 'dinheiro', 'total')}<div class="est-vivo" id="est-vivo" aria-live="polite">${vivoCompra()}</div>
    ${chave({ rotulo: 'Lançar no Caixa', ajuda: c.ja && `Já está lá: ${c.ja.desc}, ${brl(c.ja.value)}. Ligue se for outra compra.`, ligada: c.caixa, ac: 'est.caixa' })}<p class="apoio est-fim">Orçamentos já enviados não mudam.</p>`;
}
function rodapeCompra() {
  if (!item(c.id)) return '';
  const { era, novo, muda } = contaCompra(), b = (rotulo, preco, tipo) => botao(rotulo, 'est.guardaCompra', { tipo, d: { preco } });
  const cobrar = tipo => b(`Guardar e cobrar ${reais(novo)}${muda === 'subiu' ? ' daqui para frente' : ''}`, 1, tipo), fica = tipo => b(`Guardar e continuar com ${reais(era)}`, 0, tipo);
  return !muda ? b('Guardar compra', 0, 'cheio') : html`<div class="est-pe">${muda === 'subiu' ? [cobrar('cheio'), era ? fica('texto') : ''] : [fica('cheio'), cobrar('texto')]}</div>`;
}
digitou('est.compra', (v, d) => { c[d.k] = v; if (!item(c.id)) return; $('#est-vivo').innerHTML = seguro(vivoCompra()); $('#folha footer').innerHTML = seguro(rodapeCompra()); });
acao('est.ficha', d => {
  const outro = d.valor === 'outro'; c[d.k === 'n' ? 'outroN' : 'outroQ'] = outro; c[d.k] = outro ? '' : +d.valor; redesenhar();
  if (outro) $(`#folha [name="est-${d.k}"]`)?.focus();
});
acao('est.caixa', () => { c.caixa = !c.caixa; redesenhar(); });
acao('est.guardaCompra', d => {
  if (!item(c.id)) return fecharFolha();
  const { x, n, q, total } = contaCompra(), t = tipo(x), { caixa, ja } = c;
  if (!(n > 0)) return erroNo('est-n', 'Digite quantos, por exemplo 5.');
  if (!(q > 0)) return erroNo('est-q', t === 'f' ? 'Digite o peso, por exemplo 750.' : 'Digite quantas, por exemplo 50.');
  if (!(total > 0) && caixa) return erroNo('est-total', 'Digite quanto pagou, por exemplo 99,00.');
  fecharFolha();
  mexer('Compra guardada.', () => {
    comprou(x, n * q);
    if (+d.preco) Object.assign(x, { price: cent(total / n), [t === 'f' ? 'weight' : 'qty']: q });   // preço e tamanho andam juntos
    if (caixa) S.cash.push({ id: uid(), kind: 'out', cat: t === 'f' ? 'fil' : 'ins', desc: `${embala(x, n)} de ${x.name}`, value: cent(total), date: new Date().toISOString(), comp: { t, id: x.id, g: n * q } });
    else { const g = ja && S.cash.find(g => g.id === ja.id); if (g) g.comp = { t, id: x.id, g: n * q }; }   // já somado: a Caixa não pergunta de novo
  });
});

// ---------- Tela Preço ----------
gancho('preco.avisos', h => {
  if (!S.contagens.length || pedidoDo({ id: h.corrige || h.id })) return '';
  return faltaMaterial(h.calc).slice(0, 2).map(({ x, g, livre, falta }) => { const usa = tipo(x) === 'f' ? mostraNum(g, 0) + ' g' : mostraNum(g), ha = tipo(x) === 'f' ? 'cerca de ' + g10(livre, abaixo) : mostraNum(livre);
    return nota(html`${falta ? `Falta ${x.name}: esta impressão usa ${usa} e ${livre < (tipo(x) === 'f' ? 10 : 1e-6) ? 'não há nada livre' : `há ${ha} livres`}.` : `${x.name} no limite: usa ${usa} e há ${ha}.`}${conferir(x)}`, falta ? 'atencao' : ''); });
});
const kitDe = h => S.contagens.length && !(h.calc.ins || []).length && kitsDoHistorico().find(k => k.nome === semAcento(palavra(h.calc.name)));
const minusc = s => /^.[a-zà-ú]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
gancho('preco.avisos', h => {
  const k = kitDe(h); if (!k) return '';
  const l = k.itens.map(x => `${mostraNum(num(x.q))} ${minusc(item(x.id).name)}${x.pp ? ' por pedido' : ''}`), fim = l.pop();
  return nota(html`${palavra(h.calc.name)} costuma levar ${l.length ? l.join(', ') + ' e ' : ''}${fim}.${botao('Pôr no orçamento', 'est.kit')}`);
});
acao('est.kit', () => { const h = orc(), k = h && kitDe(h); if (k) mexer('Insumos incluídos.', () => { h.calc.ins = k.itens; }); });

// ---------- Pedido ----------
const pedido = id => S.orders.find(o => o.id === id);
gancho('pedido.extra', o => {
  if (!naFila(o)) return '';
  const antes = p => p === o || (p.approved || '') < (o.approved || '') || p.approved === o.approved && p.id < o.id;   // quem foi aprovado antes usa o rolo primeiro
  const uso = usoDe(o), meus = Object.keys(uso).map(item).filter(x => x && est(x)); if (!meus.length) return '';
  return [meus.map(x => { const falta = Math.min(uso[x.id], preso(x, antes) - tem(x));
    return falta > 1e-6 ? nota(html`Falta ${x.name} para este pedido: ${qto(x, falta, acima)}.<div class="est-bts">${bt('Comprei', 'est.comprei', x)}${conferir(x)}</div>`, 'atencao') : ''; }),
    meus.some(x => tipo(x) === 'f') ? html`<div class="pilha">${botao('Uma placa falhou', 'est.falhou', { d: { o: o.id } })}</div>` : ''];
});
let p = null;   // { id, placa, parte }
const perdeu = () => { const o = pedido(p.id), x = o?.placas?.[p.placa]; return x && p.parte ? (x.mats || []).filter(m => m.id).map(m => ({ item: m.id, g: cent(num(m.g) * (x.rende || 1) * p.parte) })) : []; };
acao('est.falhou', d => {
  p = { id: d.o, placa: pedido(d.o).placas.length > 1 ? undefined : 0, parte: 0 };
  folha({ titulo: 'Uma placa falhou',
    corpo: () => { const o = pedido(p.id), l = perdeu(); if (!o) return html`<p>Este pedido não existe mais.</p>`;
      return html`${o.placas.length > 1 ? fichas({ rotulo: 'Qual placa?', valor: p.placa, opcoes: o.placas.map((x, i) => [i, x.name]), ac: 'est.perda', d: { k: 'placa' } }) : ''}
        ${fichas({ rotulo: 'Parou em', valor: p.parte, opcoes: [[0.25, '¼'], [0.5, 'Metade'], [0.75, '¾'], [1, 'No fim']], ac: 'est.perda', d: { k: 'parte' } })}
        <p class="est-vivo" aria-live="polite">${l.length ? `Perdeu cerca de ${g10(soma(l, x => x.g))}. O preço do cliente não muda.` : ''}</p>`; },
    rodape: () => { const b = botao('Anotar perda', 'est.anotaPerda', { tipo: 'cheio' }); return perdeu().length ? b : cru(String(b).replace('<button', '<button disabled')); } });
});
acao('est.perda', d => { p[d.k] = +d.valor; redesenhar(); });
acao('est.anotaPerda', () => { const l = perdeu(), { id } = p; fecharFolha(); if (l.length) mexer('Perda anotada.', () => { const em = new Date().toISOString(); S.perdas.push(...l.map(x => ({ id: uid(), t: 'f', ...x, em, pedido: id }))); }); });
gancho('pedido.mudou', (o, campo) => {   // pedido pronto e sem dinheiro some da lista, mas o material foi gasto
  if (campo !== 'cancelado') return;
  S.perdas = S.perdas.filter(y => !(y.fim && y.pedido === o.id));   // de um cancelamento anterior, se o pedido voltou da Lixeira
  if (!o.pronto || !o.prontoEm || recebido(o) || !S.contagens.length) return;
  for (const [id, g] of Object.entries(usoDe(o))) if (item(id)) S.perdas.push({ id: `fim-${o.id}-${id}`, t: tipo(item(id)), item: id, g, em: o.prontoEm, pedido: o.id, fim: 1 });   // id fixo: cancelado nos dois aparelhos, conta uma vez
});

// ---------- Caixa ----------
const semResposta = () => lancados('fil').filter(x => !x.semEst)
  .map(x => ({ x, f: roloDe(x.desc) })).filter(({ x, f }) => f && est(f) && x.date > est(f).em);   // gasto de antes da contagem: o rolo já foi contado
gancho('caixa.extra', () => {
  if (!S.contagens.length) return '';
  const l = compras(), g = semResposta();
  return [g.map(({ x, f }) => nota(html`${x.desc}: somar ${kg(pacote(f))} ao estoque?<div class="est-bts">${botao('Somar', 'est.somar', { d: { g: x.id } })}${botao('Não', 'est.naoSomar', { d: { g: x.id } })}</div>`)),
    l.length ? html`<h2>Comprar</h2>${l.map(({ x, falta, n, reais: v }) => { const pedidos = S.orders.filter(o => naFila(o) && usoDe(o)[x.id]).length;
      return html`<div class="est-item"><p>${x.name}: ${falta > 1e-6 ? `faltam ${qto(x, falta, acima)} para ${plural(pedidos, 'pedido', 'pedidos')}` : 'acabando'}. ${embala(x, n)}, cerca de ${brl(v)}.</p>${bt('Comprei', 'est.comprei', x)}</div>`; })}
      <div class="est-item"><p>Tudo: cerca de ${brl(soma(l, x => x.reais))}.</p>${botao('Copiar lista', 'est.copiar')}</div>` : ''];
});
acao('est.copiar', async () => {   // pode ir para a loja: nomes e quantidades, sem preço
  try { await navigator.clipboard.writeText(compras().map(({ x, n }) => `${embala(x, n)} de ${x.name}`).join('\n')); avisar('Lista copiada.'); } catch { avisar('Não deu para copiar. Tente de novo.'); }
});
acao('est.somar', d => { const r = semResposta().find(r => r.x.id === d.g); if (r) mexer(`${kg(pacote(r.f))} no estoque.`, () => { comprou(r.f, pacote(r.f), 'soma-' + d.g); r.x.comp = { t: 'f', id: r.f.id, g: pacote(r.f) }; }); });
acao('est.naoSomar', d => { mexer('Não somado.', () => { S.cash.find(x => x.id === d.g).semEst = 1; }); });
})();
