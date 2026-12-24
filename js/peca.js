/* v:20261224-100433 */
/* js/peca.js: telas Peça (uma pergunta por vez) e Preço, e as folhas da placa, do nome, da quantidade e do filamento. */
(() => { 'use strict';
const MATERIAIS = ['PLA', 'PLA+', 'PETG', 'ABS', 'ASA', 'TPU', 'Nylon', 'Outro'];
const placaDe = id => orc()?.calc.plates.find(p => p.id === id);
const fil = l => l.fil && achar(orc().calc, 'filaments', l.fil);
const nomeFil = (l, k) => fil(l)?.name || [l.arq?.type, nomeCor(l.arq?.color)].filter(Boolean).join(' ') || 'cor ' + (k + 1);
const horas = p => num(p.h) + num(p.m) / 60, gramas = p => soma(p.lines, l => num(l.g));
const sinal = l => l.arq ? 'a:' + assinatura(l.arq) : 'f:' + l.fil;   // filamento apagado do cadastro também vira pergunta
const semFil = c => c.plates.flatMap(p => (p.sem || {}).filamento ? [] : p.lines.filter(l => !achar(c, 'filaments', l.fil) && (num(l.g) || p.lines.length === 1)));
const imprDe = (c, p) => achar(c, 'printers', p.imp) || achar(c, 'printers', c.printer);

// ---------- Aplicar um filamento ----------
function aplicar(l, id) {
  l.fil = id; const f = S.filaments.find(f => f.id === id), d = f && DENS[f.material];
  if (l.arq?.cm3 && d) l.g = String(Math.round(l.arq.cm3 * d * 10) / 10);
}
let busca = '';
function ordenados(arq) {
  const uso = maisUsados('filaments'), a = arq && acharFilamento(arq, S.filaments, S.mapa), primeiro = a?.id ?? a;
  if (!arq) return uso;
  const cor = x => /^#[\da-f]{6}/i.test(x || ''), nota = f => f.id === primeiro ? -1 : arq.type && semAcento(f.material) === semAcento(arq.type) ? (cor(arq.color) && cor(f.color) ? distCor(arq.color, f.color) : 1e4) : 1e6;
  return uso.map(f => [nota(f), f]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const achados = arq => { const q = semAcento(busca).trim(), l = ordenados(arq).filter(f => semAcento(f.name + ' ' + f.material).includes(q));
  return l.length ? aosPoucos(l, f => linha({ titulo: f.name, apoio: [brl(f.price / f.weight * 1000) + ' o quilo', ...usar('filamento.apoio', f)].filter(Boolean).join('. '), hexa: f.color || 'none', ac: 'peca.escolhe', d: { f: f.id } }), 'fil') : html`<p class="apoio">Nenhum filamento com esse nome.</p>`; };
let arqDaLista = null, escolheu = null;   // a lista aparece na folha e na tela Peça; o toque chama quem a abriu
const listaFil = (arq, atual) => { arqDaLista = arq; return html`${S.filaments.length > 8 ? campo({ nome: 'peca-busca', rotulo: 'Procurar', valor: busca, ac: 'peca.busca' }) : ''}<div class="peca-fil" data-atual="${atual || ''}">${achados(arq)}</div>${linha({ titulo: '+ Filamento novo', ac: 'peca.filNovo' })}`; };
digitou('peca.busca', (v, d, el) => { busca = el.value; $('.peca-fil', el.closest('#folha,#tela')).innerHTML = achados(arqDaLista) + ''; });
acao('peca.escolhe', d => escolheu?.(d.f));
acao('peca.filNovo', async () => { const usa = escolheu, id = await abrirCadastro('filaments', null, { ...(arqDaLista?.type && { material: arqDaLista.type }), ...(arqDaLista?.color && { color: arqDaLista.color.slice(0, 7) }) }); if (id) usa?.(id); });
function escolherFilamento({ arq = null, atual = '' } = {}) {
  return new Promise(ok => {
    const antes = escolheu, minha = id => { ok(id); fecharFolha(); };
    busca = '';
    folha({ titulo: 'Qual filamento?', corpo: () => { escolheu = minha; return listaFil(arq, atual); }, aoFechar: () => { escolheu = antes; busca = ''; ok(null); } });
  });
}

// ---------- Campos de uma placa: servem à tela Peça e à folha da placa ----------
const lerTempo = t => {
  const so = String(t).match(/^\s*(\d+)\s*m(?:in\w*)?\.?\s*$/i); if (so) return { h: 0, m: +so[1] };
  const m = String(t).match(/^\s*(?:(\d+)\s*d\w*\s*)?(?:(\d+)\s*(?:h[a-z]*|:)\s*)?(?:(\d+)\s*(?:m\w*)?)?\s*(?:\d+\s*s\w*)?\s*$/i);
  return m && (m[1] || m[2]) ? { h: +(m[1] || 0) * 24 + +(m[2] || 0), m: +(m[3] || 0) } : null;
};
const camposTempo = p => dupla(campo({ nome: 'h-' + p.id, rotulo: 'Horas', tipo: 'numero', valor: p.h, ac: 'peca.h', d: { p: p.id } }), campo({ nome: 'm-' + p.id, rotulo: 'Minutos', tipo: 'numero', valor: p.m, ac: 'peca.m', d: { p: p.id } }));
const demais = p => gramas(p) > 5000 ? `Confira: ${mostraNum(gramas(p) / 1000, 0)} kg nesta placa?` : horas(p) > 200 ? `Confira: ${mostraNum(horas(p), 0)} h nesta placa?` : '';   // "96.234" é lido como noventa e seis mil
const confira = p => demais(p) ? nota(demais(p), 'atencao') : '';
const foiUltimo = l => !l.arq && S.history.find(h => h !== orc() && h.calc?.plates.some(p => p.lines.some(x => x.fil)))?.calc.plates.some(p => p.lines.some(x => x.fil === l.fil));
function camposFil(p) {
  if (!p.lines.length) p.lines.push({ fil: ultimoFil(), g: '' });   // placa antiga sem nenhuma linha de filamento
  const varios = p.lines.length > 1;
  return html`${p.lines.map((l, k) => { const f = fil(l), d = { p: p.id, k };
    return html`${campo({ nome: `g-${p.id}-${k}`, rotulo: varios ? 'Gramas de ' + nomeFil(l, k) : 'Gramas', tipo: 'numero', valor: l.g, ac: 'peca.g', d })}${f ? html`<div class="peca-fil">${linha({ titulo: f.name, apoio: (foiUltimo(l) ? 'Usado da última vez. ' : '') + 'Toque para trocar.', hexa: f.color || 'none', ac: 'peca.troca', d })}</div>` : ''}${varios ? botao('Tirar esta cor', 'peca.tiraCor', { tipo: 'texto', d }) : ''}`; })}${
    S.filaments.length && p.lines.length < 4 ? botao('+ Outra cor', 'peca.maisCor', { tipo: 'texto', d: { p: p.id } }) : ''}<div data-confira="${p.id}">${confira(p)}</div>`;
}
function vivo() {   // o que muda enquanto ele digita, sem trocar os campos de lugar
  const h = orc(); if (!h) return;
  const e = $('[data-metade]'); if (e && preso) e.hidden = !temMetade(h.calc.plates.filter(p => preso.ids.includes(p.id)));
  const l = $('#tela .peca-placas'); if (l) l.innerHTML = placas(h, 'preco' in l.dataset) + '';
  const pr = $('#folha [data-ac="peca.pronto"]'); if (pr) pr.textContent = pronto(h);
  for (const e of $$('[data-cabe]')) { const p = placaDe(e.dataset.cabe); if (p) { e.innerHTML = cabe(h, p) + ''; } }
  for (const e of $$('[data-confira]')) { const p = placaDe(e.dataset.confira); if (p) e.innerHTML = confira(p) + ''; }
  for (const e of $$('[data-est]')) e.hidden = !placaDe(e.dataset.est)?.est;
}
function mudou(p, tipo) { delete p.est; if (p.sem) delete p.sem[tipo]; vivo(); }
function poeTempo(p, t, el) {
  const [h, m] = $$('input', el.closest('.dupla'));
  p.h = t.h ? String(t.h) : ''; p.m = t.m ? String(t.m) : ''; h.value = mostraNum(p.h, 4); m.value = mostraNum(p.m, 4); erroNo(h, ''); erroNo(m, '');
}
digitou('peca.h', (v, d, el) => {
  const p = placaDe(d.p), t = lerTempo(el.value); if (!p) return;
  if (t) { p.h = String(t.h || ''); p.m = String(t.m || ''); if (/[h:]\s*\d\d|\d\s*m/i.test(el.value)) { poeTempo(p, t, el); const m = $$('input', el.closest('.dupla'))[1]; m.focus(); m.setSelectionRange(9, 9); } }   // o resto ("min") cai em Minutos
  else p.h = v;
  mudou(p, 'tempo');
});
digitou('peca.m', (v, d) => { const p = placaDe(d.p); if (p) { p.m = v; mudou(p, 'tempo'); } });
digitou('peca.g', (v, d) => { const p = placaDe(d.p), l = p?.lines[d.k]; if (l) { l.g = v; if (l.arq) delete l.arq.cm3; mudou(p, 'gramas'); } });   // o que ele digitou vale mais que o volume do arquivo
addEventListener('focusout', e => {
  const el = e.target, ac = el.dataset?.ac; if (ac !== 'peca.h' && ac !== 'peca.m') return;
  const p = placaDe(el.dataset.p); if (!p) return;
  const t = ac === 'peca.h' ? lerTempo(el.value) : num(p.m) >= 60 ? { h: num(p.h) + Math.floor(num(p.m) / 60), m: num(p.m) % 60 } : null;
  if (t) { poeTempo(p, t, el); salvar(); }
});
acao('peca.troca', async d => {
  const l = placaDe(d.p)?.lines[d.k]; if (!l) return;
  const id = await escolherFilamento({ arq: l.arq, atual: l.fil }), agora = placaDe(d.p)?.lines[d.k];
  if (id && agora) mexer('', () => aplicar(agora, id));
});
acao('peca.maisCor', async d => {
  const id = await escolherFilamento(), p = placaDe(d.p); if (!id || !p) return;
  mexer('', () => { p.lines.push({ fil: id, g: '' }); });
  $$(`[name="g-${p.id}-${p.lines.length - 1}"]`).at(-1)?.focus();
});
acao('peca.tiraCor', d => mexer('Cor tirada.', () => { placaDe(d.p).lines.splice(d.k, 1); }));

// ---------- Tela Peça ----------
let preso = null, atual = '', rolo = null;   // preso: as placas da pergunta A ficam na tela até "Ver preço", mesmo já preenchidas
const aqui = () => location.hash + '|' + (history.state?.n || 0);
function situ(h) {
  const c = h.calc, f = faltas(c), novas = f.filter(x => x.tipo === 'tempo' || x.tipo === 'gramas').map(x => c.plates[x.n].id);
  if (preso?.k !== aqui()) preso = null;
  if (novas.length) preso = { k: aqui(), ids: [...new Set([...(preso?.ids || []), ...novas])] };
  if (preso && c.plates.some(p => preso.ids.includes(p.id))) return 'A';
  if (f.some(x => x.tipo === 'impressora')) return 'B';
  if (f.some(x => x.tipo === 'filamento')) return S.filaments.length ? 'D' : 'C';
  return 'E';
}
const daVez = c => semFil(c)[0];
const temMetade = ps => ps.some(p => !horas(p) !== !gramas(p));   // só um dos dois: aí vale oferecer a conta sem o outro
const PERGUNTA = {
  A: h => { const c = h.calc, ps = c.plates.filter(p => preso.ids.includes(p.id));
    return html`<h1>O que o fatiador mostra?</h1>${ps.map(p => html`${c.plates.length > 1 ? html`<h2 class="peca-qual">${p.photo ? miniatura(p.photo) : ''}${nomePlaca(p, c.plates.indexOf(p))}</h2>` : ''}${camposTempo(p)}${camposFil(p)}`)}<div data-metade${temMetade(ps) ? '' : cru(' hidden')}>${botao('Não sei o resto, calcular assim', 'peca.semIsso', { tipo: 'texto' })}</div>`; },
  B: h => { const m = h.calc.plates.find(p => p.modelo && !p.imp).modelo;
    return html`<h1>“${m}” é qual das suas impressoras?</h1>${S.printers.map(i => linha({ titulo: i.name, ac: 'peca.ehEsta', d: { i: i.id, m } }))}${linha({ titulo: '+ Impressora nova', ac: 'peca.impNova', d: { m } })}`; },
  C: h => { const l = daVez(h.calc);
    if (rolo?.k !== h.id) rolo = { k: h.id, peso: 1000, mat: l?.arq?.type || 'PLA', abre: false };
    return html`<h1>Quanto custou o rolo${rolo.mat === 'Outro' ? '' : ' de ' + rolo.mat}?</h1>${campo({ nome: 'rolo', rotulo: 'Preço do rolo (R$)', tipo: 'dinheiro' })}${fichas({ valor: rolo.peso, opcoes: [[1000, '1 kg'], [500, '500 g'], [250, '250 g'], ['outro', 'Outro']], ac: 'peca.peso' })}${rolo.peso === 'outro' ? campo({ nome: 'rolo-peso', rotulo: 'Peso do rolo, em gramas', tipo: 'inteiro' }) : ''}${
      rolo.abre ? fichas({ rotulo: 'Material', valor: rolo.mat, opcoes: MATERIAIS.map(m => [m, m]), ac: 'peca.mat' }) : botao(`Não é ${rolo.mat}?`, 'peca.naoE', { tipo: 'texto' })}`; },
  D: h => { const c = h.calc, l = daVez(c), s = sinal(l), ls = semFil(c).filter(x => sinal(x) === s), n = c.plates.filter(p => p.lines.some(x => ls.includes(x))).length;
    escolheu = id => { const x = orc(); mexer('', () => {
      for (const y of semFil(x.calc).filter(y => sinal(y) === s)) aplicar(y, id);
      if (l.arq?.type || l.arq?.color) S.mapa[assinatura(l.arq)] = id;
    }); busca = ''; segue(x); };
    return html`<h1>Qual dos seus filamentos é este?</h1><p class="apoio peca-do">No arquivo: ${[l.arq?.type, nomeCor(l.arq?.color)].filter(Boolean).join(' ')}${l.arq?.color && !nomeCor(l.arq.color) ? hexa(l.arq.color) : ''}${l.arq?.type || l.arq?.color ? ', ' : ''}${gr(soma(ls, x => num(x.g)))}${c.plates.length > 1 ? ' em ' + plural(n, 'placa', 'placas') : ''}</p>${listaFil(l.arq)}`; },
  E: h => h.calc.plates.length > 1 ? html`<h1>Placas</h1><div class="peca-placas">${placas(h)}</div>` : html`<h1>Peça</h1>${corpoPlaca(h, 0)}`
};
tela('o/peca', {
  desenha: ({ h }) => { atual = situ(h); return PERGUNTA[atual](h); },
  botao: h => { const c = h.calc, mais = atual === 'A' ? semFil(c).length || c.plates.some(p => p.modelo && !p.imp) : atual === 'C' && semFil(c).some(l => l.arq && sinal(l) !== sinal(daVez(c)));
    return atual === 'B' || atual === 'D' ? null : { rotulo: mais ? 'Continuar' : 'Ver preço', ac: 'peca.segue' }; }   // em B e D o toque na linha já avança
});
function segue(h) {
  preso = null;
  if (!faltas(h.calc).length) return ir(`o/${h.id}/preco`);
  redesenhar(); scrollTo(0, 0); chegouEm = performance.now(); const t = $('#tela h1'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}
function vazios(c) {   // campos que ainda precisam de resposta, na ordem da tela
  return c.plates.flatMap(p => { const nada = !gramas(p), s = p.sem || {};
    return [...(!horas(p) && !s.tempo ? [['h-' + p.id, 'Falta o tempo.']] : []), ...(s.gramas ? [] : p.lines.map((l, k) => (nada ? k === 0 : !num(l.g)) && [`g-${p.id}-${k}`, 'Faltam os gramas.']).filter(Boolean))]; })
    .filter(([n]) => document.getElementsByName(n).length);
}
function acusa(lista, h) {   // campo ainda vazio não é erro: a faixa já diz o que falta, e aqui ele só recebe o foco
  for (const [n, t] of lista) if (!h || !textoFalta(h.calc) || document.getElementsByName(n)[0].value.trim()) erroNo(n, t);
  document.getElementsByName(lista[0][0])[0].focus(); }
acao('peca.segue', () => {
  const h = orc(), c = h.calc;
  if (atual === 'C') return criarRolo(h);
  const v = vazios(c); if (v.length) return acusa(v, h);
  segue(h);
});
acao('peca.semIsso', () => {
  const h = orc(), c = h.calc;
  if (!c.plates.some(p => horas(p) || gramas(p))) return acusa(vazios(c).slice(0, 1), h);   // sem nada não há preço
  mexer('', () => { for (const { n, tipo } of faltas(c)) if (tipo === 'tempo' || tipo === 'gramas') (c.plates[n].sem ||= {})[tipo] = 1; });
  segue(h);
});
function ehEsta(id, m) {
  const h = orc(), c = h.calc;
  mexer('', () => {
    const i = S.printers.find(i => i.id === id); i.modelos = [...new Set([...(i.modelos || []), m])];
    for (const p of c.plates) if (p.modelo === m) { p.imp = id; delete p.modelo; }
    const usadas = new Set(c.plates.map(p => p.modelo && !p.imp ? null : p.imp || c.printer));
    if (usadas.size === 1 && !usadas.has(null)) { c.printer = [...usadas][0]; for (const p of c.plates) delete p.imp; }
  });
  segue(h);
}
acao('peca.ehEsta', d => ehEsta(d.i, d.m));
acao('peca.impNova', async d => { const id = await abrirCadastro('printers', null, { name: d.m }); if (id && orc()) ehEsta(id, d.m); });
acao('peca.peso', d => { rolo.peso = d.valor; redesenhar(); });
acao('peca.mat', d => { rolo.mat = d.valor; redesenhar(); });
acao('peca.naoE', () => { rolo.abre = true; redesenhar(); });
function criarRolo(h) {
  const v = valores($('#tela')), price = num(v.rolo), weight = rolo.peso === 'outro' ? num(v['rolo-peso']) : +rolo.peso, falta = [];
  if (!price) falta.push(['rolo', 'Falta o preço do rolo.']);
  if (!weight) falta.push(['rolo-peso', 'Falta o peso do rolo.']);
  if (falta.length) return acusa(falta);
  const l = daVez(h.calc), s = sinal(l), cor = (l.arq?.color || '').slice(0, 7), mat = rolo.mat;
  mexer('', () => {
    const f = { id: uid(), name: [mat === 'Outro' ? 'Filamento' : mat, nomeCor(cor)].filter(Boolean).join(' '), material: mat, color: cor, price, weight };
    S.filaments.push(f);
    for (const x of semFil(h.calc).filter(x => !x.arq || sinal(x) === s)) aplicar(x, f.id);
    if (l.arq?.type || l.arq?.color) S.mapa[assinatura(l.arq)] = f.id;
  });
  rolo = null; segue(h);
}

// ---------- Tela Preço ----------
function placas(h, comPreco) {
  const c = h.calc, varias = c.plates.length > 1, precos = comPreco && varias ? precosCliente(compute(c)) : [];
  return c.plates.map((p, i) => {
    const imp = imprDe(c, p), fs = p.lines.map(fil).filter(Boolean), cores = fs.slice(0, 4).map(f => f.color || 'none'), nomes = [...new Set(fs.map(f => f.name))].join(' + '), falta = textoFalta({ ...c, plates: [p] });
    const etqs = [falta && etq(falta, 'atencao'), varias && !p.photo && etq('Falta a foto', 'atencao'), p.est && etq('Estimado', 'atencao'), demais(p) && etq(demais(p), 'atencao'),
      p.sem?.tempo && !horas(p) && etq('Sem o tempo, o preço está menor.', 'atencao'), p.sem?.gramas && !gramas(p) && etq('Sem os gramas, o preço está menor.', 'atencao')].filter(Boolean);
    const conta = [horas(p) && tempo(horas(p)), gramas(p) && gr(gramas(p)), num(p.rende) > 1 && num(p.rende) + ' por placa', imp && (!varias || p.imp) && 'na ' + imp.name].filter(Boolean).join(', ');
    return linha({ titulo: !varias && nomes || nomePlaca(p, i), foto: p.photo || !varias && (c.photos || [])[0] || '', apoio: varias && nomes ? html`${conta}<br>${nomes}` : conta, etiqueta: etqs.length ? etqs.map((e, k) => html`${k ? ' ' : ''}${e}`) : '', hexa: cores.length ? cores : undefined, direita: precos.length && !falta ? brl(precos[i]) : '', ac: 'peca.placa', d: { i } });
  });
}
tela('o/preco', {
  desenha: ({ h }) => { const c = h.calc, n = compute(c).qty, ps = c.plates, imps = [...new Set(ps.map(p => imprDe(c, p)?.name).filter(Boolean))]; preso = null;
    return html`<h1><button class="peca-nome" data-ac="peca.nome">${(c.name || '').trim() || html`<u>Dar nome à peça</u>`}</button></h1>
      <div class="qtd peca-qtd"><button data-ac="peca.menos" aria-label="Uma a menos"${n < 2 ? cru(' disabled') : ''}>−</button><button class="peca-n" data-ac="peca.qtd">${plural(n, 'peça', 'peças')}</button><button data-ac="peca.mais" aria-label="Uma a mais">+</button></div>
      ${ps.length > 1 ? html`<p class="apoio">${plural(ps.length, 'placa', 'placas')}, ${tempo(soma(ps, horas))}, ${gr(soma(ps, gramas))}${imps.length ? ', na ' + imps.join(' e na ') : ''}${n > 1 ? html`<br>Preço de cada placa, por peça.` : ''}</p>` : ''}
      <div class="peca-placas" data-preco>${placas(h, true)}</div>${usar('preco.linhas', h)}${usar('preco.avisos', h)}${linha({ titulo: '+ Adicionar', apoio: 'desconto, frete, insumos, medidas, foto', ac: 'peca.adicionar' })}`; },
  botao: h => h.calc.cname || h.calc.semCli ? { rotulo: 'Ver orçamento pronto', ac: 'app.passo', d: { passo: 'enviar' } } : { rotulo: 'Escolher cliente', ac: 'app.passo', d: { passo: 'cliente' } }
});
const poeQtd = n => { orc().calc.qty = n; salvar(); redesenhar(); };
acao('peca.menos', () => poeQtd(Math.max(1, compute(orc().calc).qty - 1)));
acao('peca.mais', () => poeQtd(compute(orc().calc).qty + 1));
acao('peca.adicionar', () => folhaAdicionar());
acao('peca.placa', d => folhaPlaca(+d.i));
acao('peca.nome', () => folhaNome());
acao('peca.qtd', () => folhaQuantidade());
acao('peca.pronto', () => fecharFolha());

// ---------- Folha da placa ----------
const pronto = h => 'Pronto' + (textoFalta(h.calc) ? '' : ', ' + (temEstimativa(h.calc) ? '≈ ' : '') + brl(total(h)));
function cabe(h, p) {
  const r = Math.floor(num(p.rende)), q = compute(h.calc).qty; if (r < 2 || q % r === 0) return '';
  const n = Math.ceil(q / r) * r; return nota(html`Cabem ${r} por placa e o pedido é de ${q}.${botao(`Fazer ${n} peças`, 'peca.fazer', { d: { n } })}`);
}
const limpo = s => semAcento(s).replace(/[^a-z\d]/g, '');
function outraImpressora(c, p) {
  const m = limpo(p.arq?.modelo), i = imprDe(c, p); if (!m || !i) return false;
  const n = limpo(i.name); return !(n.includes(m) || m.includes(n) || (i.modelos || S.printers.find(x => x.id === i.id)?.modelos || []).some(x => limpo(x) === m));
}
function corpoPlaca(h, i) {
  const c = h.calc, p = c.plates[i], d = { p: p.id }, imp = p.imp || c.printer, lista = S.printers.some(x => x.id === imp) ? S.printers : [achar(c, 'printers', imp) || { id: '', name: 'Escolha' }, ...S.printers];
  return html`<div data-est="${p.id}"${p.est ? '' : cru(' hidden')}>${nota('Estimado sem fatiar. Fatie antes de imprimir.', 'atencao')}</div>
    ${p.photo ? html`<img class="peca-foto" alt="Foto da ${nomePlaca(p, i)}" data-foto="${p.photo}"${foto(p.photo) ? html` src="${foto(p.photo)}"` : ''}>` : ''}
    <div class="peca-botoes">${p.photo ? [botao('Trocar foto', 'peca.foto', { d }), botao('Tirar foto', 'peca.tiraFoto', { d })] : botao('Colocar foto', 'peca.foto', { d })}</div>
    ${campo({ nome: 'nome-' + p.id, rotulo: 'Nome da placa', valor: p.name, dica: 'Placa ' + (i + 1), ac: 'peca.nomePlaca', d })}${camposTempo(p)}${camposFil(p)}
    ${campo({ nome: 'rende-' + p.id, rotulo: 'Quantas peças saem desta placa?', tipo: 'inteiro', valor: p.rende, ajuda: 'Vazio vale 1. O tempo e as gramas são da placa inteira.', ac: 'peca.rende', d })}<div data-cabe="${p.id}">${cabe(h, p)}</div>
    ${escolha({ nome: 'imp-' + p.id, rotulo: 'Impressora', valor: imp, opcoes: lista.map(x => [x.id, x.name]), ac: 'peca.imp', d })}${outraImpressora(c, p) ? nota('Fatiado para outra impressora: o tempo pode mudar.', 'atencao') : ''}
    ${c.plates.length > 1 ? html`${chave({ rotulo: 'Só nesta placa', ligada: !!p.imp, ac: 'peca.soNesta', d })}<div class="pilha">${botao('Apagar placa', 'peca.apagar', { tipo: 'perigo', d })}</div>` : ''}`;
}
function folhaPlaca(i) {
  const id = orc()?.calc.plates[i]?.id; if (!id) return;
  const n = () => orc()?.calc.plates.findIndex(p => p.id === id) ?? -1;
  folha({ titulo: () => n() < 0 ? 'Placa' : nomePlaca(placaDe(id), n()), corpo: () => n() < 0 ? 'Esta placa não existe mais.' : corpoPlaca(orc(), n()), rodape: () => orc() ? botao(pronto(orc()), 'peca.pronto', { tipo: 'cheio' }) : '',
    aoFechar: () => { const p = placaDe(id); if (!p) return; if (gramas(p) && p.lines.some(l => !num(l.g))) { p.lines = p.lines.filter(l => num(l.g)); salvar(); } redesenhar(); } });   // cor aberta e deixada sem gramas não foi usada
}
digitou('peca.nomePlaca', (v, d) => { const p = placaDe(d.p); if (p) { p.name = v; vivo(); } });
digitou('peca.rende', (v, d) => { const p = placaDe(d.p); if (p) { p.rende = v; vivo(); } });
acao('peca.fazer', d => poeQtd(+d.n));
acao('peca.foto', d => { pegarFotos(1).then(([ref]) => { const p = placaDe(d.p); if (ref && p) mexer('', () => { p.photo = ref; }); }); });   // sem devolver a promessa: navegador antigo não avisa que a janela foi fechada, e o botão ficaria preso
acao('peca.tiraFoto', d => { const p = placaDe(d.p); mexer(`Foto da ${nomePlaca(p, orc().calc.plates.indexOf(p))} apagada.`, () => { p.photo = ''; }); });
digitou('peca.imp', (v, d) => {
  const c = orc().calc, p = placaDe(d.p); if (!v) return;
  if (p.imp) p.imp = v; else { c.printer = v; for (const x of c.plates) { delete x.imp; delete x.modelo; } }
  delete p.modelo; redesenhar();
});
acao('peca.soNesta', d => { const c = orc().calc, p = placaDe(d.p); mexer('', () => { if (p.imp) delete p.imp; else p.imp = c.printer || S.printers[0]?.id; }); });
acao('peca.apagar', d => {
  const c = orc().calc, i = c.plates.findIndex(p => p.id === d.p); if (i < 0) return;
  const nome = nomePlaca(c.plates[i], i); fecharFolha();
  mexer(`${nome} apagada.`, () => { c.plates.splice(c.plates.findIndex(p => p.id === d.p), 1); });
});

// ---------- Folhas do nome e da quantidade ----------
const redesenha = () => { if (orc()) redesenhar(); };
function folhaNome() {
  folha({ titulo: 'Nome da peça', corpo: () => campo({ nome: 'peca-nome', rotulo: 'Nome', valor: orc()?.calc.name, ac: 'peca.nomeDigita' }), rodape: () => botao('Pronto', 'peca.pronto', { tipo: 'cheio' }), aoFechar: redesenha });
  $('#folha [name="peca-nome"]')?.focus();
}
digitou('peca.nomeDigita', v => { orc().calc.name = v; });
const tabela = c => num(c.target) ? nota('O valor está fechado: o total não muda com a quantidade.') : textoFalta(c) ? '' : [1, 2, 5, 10, 20, 50].map(q => { const r = compute({ ...c, qty: q }); return linha({ titulo: plural(q, 'peça', 'peças'), apoio: brl(r.unit) + ' cada' + (r.frete ? ', mais o frete' : ''), direita: brl(r.total), ac: 'peca.poeQtd', d: { q } }); });
function folhaQuantidade() {
  folha({ titulo: 'Quantidade', corpo: () => { const h = orc(); return h ? html`${campo({ nome: 'peca-qty', rotulo: 'Quantas peças?', tipo: 'inteiro', valor: h.calc.qty, ac: 'peca.qtdDigita' })}${tabela(h.calc)}${usar('quantidade.extra', h)}` : ''; }, rodape: () => orc() ? botao(pronto(orc()), 'peca.pronto', { tipo: 'cheio' }) : '', aoFechar: redesenha });
}
digitou('peca.qtdDigita', v => { orc().calc.qty = v; vivo(); });
acao('peca.poeQtd', d => { orc().calc.qty = +d.q; salvar(); fecharFolha(); });

Object.assign(window, { escolherFilamento, folhaPlaca, folhaNome, folhaQuantidade });
})();
