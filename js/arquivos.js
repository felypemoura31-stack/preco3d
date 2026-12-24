/* v:20261224-100433 */
/* js/arquivos.js: do arquivo do fatiador às placas do orçamento, fotos, e os avisos "Você já orçou" e "peso do STL". */
(() => { 'use strict';
const EH_FOTO = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(f.name);
const EH_COPIA = f => /\.(json|txt)$/i.test(f.name), EH_PECA = f => /\.(3mf|gcode|stl)$/i.test(f.name);
const mesmaPeca = (a, b) => semAcento(limpaNome(a || '')) === semAcento(limpaNome(b || ''));
const horas = p => num(p.h) + num(p.m) / 60, gramas = p => soma(p.lines, l => num(l.g)), arred = g => String(Math.round(g * 10) / 10);
const vazia = p => !horas(p) && !gramas(p) && !p.photo && !p.arq && !(p.name || '').trim();

// ---------- Entrada ----------
function escolherArquivos({ somar = false } = {}) {
  const i = $('#arquivo');
  i.onchange = () => { const fs = [...i.files]; i.value = ''; receberArquivos(fs, { somar }).catch(quebrou); };
  i.click();
}
let fila = Promise.resolve();   // um lote por vez: dois arquivos soltos seguidos não se misturam
function receberArquivos(files, op = {}) { const r = fila.then(() => receber([...files], op)); fila = r.catch(() => {}); return r; }
async function receber(files, { somar }) {
  const fotos = files.filter(EH_FOTO), resto = files.filter(f => !EH_FOTO(f)), copia = resto.find(EH_COPIA), pecas = resto.filter(f => f !== copia);
  if (pecas.length) await receberPecas(pecas, somar && orc()?.id);
  if (fotos.length) await receberFotos(fotos);
  if (copia) await arqReceber(copia);
}

// ---------- Ler ----------
const ehBambu = nome => /bambu|a1|p1|x1/i.test(nome || '');
const impressoraDaVez = () => orc()?.calc.printer || S.history.find(h => S.printers.some(p => p.id === h.calc?.printer))?.calc.printer || S.printers[0]?.id || '';
const densDe = f => DENS[f?.material] || 1.24;
/* Peso e tempo sem fatiar: casca da área + miolo com o preenchimento. Constantes tiradas dos arquivos do dono (07-captura.md). */
function estimar(grupos, alt, { camada, infill }, bambu) {
  const casca = bambu ? 0.08 : 0.1, [preparo, a, b] = bambu ? [367, 100, 27.8] : [0, 305, 19.8], cheio = (infill ?? num(S.settings.infill)) / 100;
  const gs = grupos.map(x => { const c = Math.min(x.cm3, x.cm2 * casca); return x.dens * (c + (x.cm3 - c) * cheio); });
  return { gs, seconds: (preparo + a * soma(gs) + b * alt) * 0.2 / (camada || 0.2) };
}
async function fotoDe(p) {   // a do arquivo ou o desenho; sem nenhuma, a placa entra sem foto
  if (p.foto) { const d = await encolher(p.foto, 480).catch(() => ''); if (d) return d; }
  if (!p.px) return '';
  const cv = document.createElement('canvas'); cv.width = cv.height = ARQ_LADO;
  cv.getContext('2d').putImageData(new ImageData(p.px, ARQ_LADO, ARQ_LADO), 0, 0); return cv.toDataURL('image/jpeg', 0.8);
}
function linhaDe(x, stl, meuFil) {
  if (stl) return { fil: meuFil?.id || '', g: x.g ? arred(x.g) : '' };
  if (!x.type && !x.color) return x.cm3 && !x.est ? { fil: meuFil?.id || '', g: arred(x.cm3 * densDe(meuFil)), arq: { cm3: x.cm3 } } : { fil: meuFil?.id || '', g: x.g ? arred(x.g) : '' };   // Cura: só metros
  const arq = { type: x.type || '', color: x.color || '', ...(x.cm3 && { cm3: x.cm3 }) }, a = acharFilamento(arq, S.filaments, S.mapa);
  return { fil: a?.certeza ? a.id : '', g: x.g ? arred(x.g) : '', arq };
}
async function lerPlacas(file, comNome) {   // → placas prontas, com a foto ainda embutida
  const stl = /\.stl$/i.test(file.name), meuFil = S.filaments.find(f => f.id === ultimoFil()), r = await arqLer(file, meuFil?.color);
  const imp = arqImpressora(r.modelo, S.printers), usada = imp || S.printers.find(p => p.id === impressoraDaVez()), sai = [];
  for (const [i, p] of r.placas.entries()) {
    let seconds = p.seconds || 0, fs = p.filaments;
    if (p.grupos) {
      const ajustada = num(S.settings.density), grupos = p.grupos.map(g => ({ ...g, dens: g.dens || (stl ? ajustada && ajustada !== 1.24 ? ajustada : densDe(meuFil) : DENS[g.type] || 1.24) }));
      const e = estimar(grupos, p.alt, r, ehBambu(r.modelo) || (!r.modelo && ehBambu(usada?.name)));
      seconds = Math.max(60, e.seconds); fs = grupos.map((g, k) => ({ ...g, g: e.gs[k], cm3: e.gs[k] / g.dens, est: 1 }));   // cm3 do plástico gasto: trocar o filamento refaz o peso
    }
    const usados = (fs || []).filter(x => x.g > 0 || x.cm3 > 0), min = Math.round(seconds / 60);
    const nome = [comNome && limpaNome(file.name), r.placas.length > 1 && 'Placa ' + (p.index || i + 1)].filter(Boolean).join(' - ');
    sai.push({ iguais: p.iguais && p.n > 1 ? p.n : 0, imp: imp?.id, stl,
      placa: { ...novaPlaca(), name: nome, h: min >= 60 ? String(Math.floor(min / 60)) : '', m: min % 60 ? String(min % 60) : '', photo: await fotoDe(p), ...(r.est && p.grupos && { est: 1 }), ...(r.modelo && !imp && { modelo: r.modelo }),
        lines: (usados.length ? usados : fs?.length ? fs : [{}]).map(x => linhaDe(x, stl, meuFil)), arq: { nome: file.name, ...(p.mm && { mm: p.mm }), n: p.n, modelo: r.modelo } } });
  }
  return { file, placas: sai, juntou: r.juntou };
}

// ---------- Peças ----------
async function receberPecas(files, somarEm) {
  let lidos = []; const falhas = [];
  for (const f of files) {
    try {
      if (!EH_PECA(f)) { const ext = (f.name.match(/\.[^.]+$/) || [''])[0].toLowerCase(); throw new Error(`Não abro ${ext || 'este arquivo'}. Use 3MF, G-code ou STL.`); }
      lidos.push(await ocupado('Lendo ' + f.name, lerPlacas(f, files.length > 1 || !!somarEm)));
    } catch (e) { falhas.push([f, e.constructor === Error ? e.message : 'Não consegui ler este arquivo.']); }
  }
  if (!lidos.length) {
    const r = await perguntar({ titulo: files.length > 1 ? 'Nenhum arquivo entrou' : 'O arquivo não entrou', texto: falhas.map(([f, t]) => html`<b>${f.name}</b><br>${t}<br>`), opcoes: [[1, 'Digitar os dados dele'], [0, 'Fechar', 'texto']] });
    return r ? digitar(falhas, somarEm || orc()?.id) : undefined;
  }
  const entraram = lidos.length;
  lidos = await trocarEstimadas(lidos);
  if (lidos.length) await destino(lidos, falhas, entraram, somarEm);
  else if (falhas.length) faltou(falhas);
}
const nomes = falhas => falhas.map(([f]) => f.name).join(', ');
function faltou(falhas, texto = '') {   // com texto, é o aviso; sem, espera a vez do Desfazer e some sozinho
  const fn = () => { tirarAviso('arq'); digitar(falhas, orc()?.id); }, rotulo = 'Digitar os dados dele', frase = 'Falta ' + nomes(falhas) + '.';
  if (texto) return avisar(`${texto} ${frase}`, { rotulo, fn });
  tirarAviso('arq'); avisar(frase, { rotulo, fn, fixo: 'arq' }); setTimeout(() => tirarAviso('arq'), 20000);
}
function digitar(falhas, id) {
  const placas = falhas.map(([f]) => ({ ...novaPlaca(), name: limpaNome(f.name), lines: [{ fil: ultimoFil(), g: '' }] })), h = rascunho(id);
  if (!h) return void novoOrc({ nome: placas.length > 1 ? '' : placas[0].name, placas });
  mexer('', () => { h.calc.plates = [...h.calc.plates.filter(p => !vazia(p)), ...placas]; }); irPara(h);
}
function rascunho(id) { const h = id && S.history.find(h => h.id === id && h.calc); return h ? h.rasc ? h : corrigirOrc(h.id) : null; }   // mexer num guardado é sempre corrigir
const irPara = h => ir(`o/${h.id}/${proximaTela(h)}`);
function resumo(placas) {
  const ps = placas.map(x => x.placa), t = soma(ps, horas), g = soma(ps, gramas), aprox = ps.some(p => p.est) ? '≈ ' : '';
  const quem = ps.length > 1 ? `${ps.length} placas entraram` : `${ps[0].name || limpaNome(ps[0].arq.nome)} entrou`;
  return t || g ? `${quem}: ${[t && aprox + tempo(t), g && gr(g)].filter(Boolean).join(', ')}.` : quem + '. Falta o tempo.';
}
async function destino(lidos, falhas, entraram, somarEm) {
  const novas = lidos.flatMap(l => l.placas), nome = entraram + falhas.length > 1 ? '' : limpaNome(lidos[0].file.name);   // vários juntos: o nome do primeiro não é o da peça
  let id = somarEm || orc()?.id, como = somarEm ? 'somar' : 'novo';
  if (!somarEm && id) {
    como = !temConteudo(orc().calc) ? 'trocar' : await perguntar({ titulo: 'O que fazer com este arquivo?', opcoes: [['somar', 'Somar a este orçamento'], ['trocar', 'Trocar as placas', 'borda'], ['novo', 'Começar outro', 'borda']] });
    if (!como) return;
    if (como === 'somar') for (const l of lidos) for (const x of l.placas) if (!x.placa.name.startsWith(limpaNome(l.file.name))) x.placa.name = [limpaNome(l.file.name), x.placa.name].filter(Boolean).join(' - ');
  }
  let iguais = null; const n = novas.length === 1 && novas[0].iguais;
  if (n) iguais = await perguntar({ titulo: `Esta placa tem ${n} iguais. Cada uma é uma peça?`, opcoes: [['pecas', `Sim, são ${n} peças`], ['conj', 'Não, é um conjunto']] });
  for (const { placa } of novas) if (placa.photo) placa.photo = await guardarFoto(placa.photo);

  // daqui para baixo nada espera: ou entra tudo, ou nada
  const h = como === 'novo' ? null : rascunho(id), sobra = !h || como === 'trocar' ? [] : h.calc.plates.filter(p => !vazia(p));
  const imps = new Set(novas.map(x => x.imp || '')), unica = imps.size === 1 && [...imps][0], c = h?.calc, geral = !sobra.length ? unica || c?.printer || impressoraDaVez() : c.printer;
  for (const x of novas) if (x.imp && x.imp !== geral) x.placa.imp = x.imp;
  if (iguais === 'pecas') novas[0].placa.rende = String(n); else if (iguais === 'conj') novas[0].placa.conj = 1;
  const placas = novas.map(x => x.placa), qty = iguais === 'pecas' && !sobra.length ? n : 0;
  const base = falhas.length ? `${entraram} de ${entraram + falhas.length} arquivos entraram.` : resumo(novas), junto = lidos.some(l => l.juntou) ? ' Não consegui separar as placas. Estimei tudo junto.' : '';
  if (!h) { novoOrc({ nome, placas, printer: geral || undefined, ...(qty && { qty }) }); if (!falhas.length && (placas.length > 1 || junto)) avisar(base + junto); }   // uma placa só: a tela já mostra tudo
  else {
    mexer((falhas.length ? `${base} Falta ${nomes(falhas)}.` : base) + junto, () => {
      for (const p of sobra) if (!(p.name || '').trim() && p.arq?.nome) p.name = limpaNome(p.arq.nome);   // sozinha não precisava de nome; com outra, "Placa 1" não diz nada
      c.plates = [...sobra, ...placas]; if (!sobra.length) c.printer = geral;
      if (!(c.name || '').trim()) c.name = nome;
      if (qty) c.qty = qty;
      if (como === 'trocar') { if (placas.some(p => p.photo)) c.photos = []; if (c.fixado) { delete c.fixado; c.target = ''; } }   // o total travado era das placas antigas
    });
    irPara(h);
  }
  if (falhas.length) faltou(falhas, h ? '' : base + junto);
}

// ---------- Chegou o fatiado de uma estimada ----------
const relogio = t => { const m = Math.round(t * 60); return m < 60 ? m + 'min' : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
function trocaNumeros(velha, nova) {   // nome, foto, filamento escolhido e rende ficam
  const marca = l => l.arq && assinatura(l.arq), material = id => semAcento(S.filaments.find(f => f.id === id)?.material).replace('+', '');
  const lines = nova.lines.map((l, k) => {
    const era = velha.lines.find(x => marca(x) && marca(x) === marca(l)) || (velha.lines.length === nova.lines.length ? velha.lines[k] : null);
    const serve = era?.fil && (era.arq || !l.arq?.type || material(era.fil) === semAcento(l.arq.type).replace('+', ''));   // no STL o filamento era só o último usado: PETG não entra como PLA
    return serve ? { ...l, fil: era.fil } : l;
  });
  Object.assign(velha, { h: nova.h, m: nova.m, lines, arq: nova.arq, photo: velha.photo || nova.photo }); delete velha.est;
}
async function trocarEstimadas(lidos) {   // devolve os arquivos que seguem o caminho normal
  const seguem = [], abertos = [orc(), ...S.history].filter((h, i, l) => h?.rasc && h.calc && l.indexOf(h) === i);
  for (const l of lidos) {
    const doMesmo = h => h.calc.plates.filter(p => p.est && mesmaPeca(p.arq?.nome, l.file.name)), h = l.placas.some(x => x.placa.est || !horas(x.placa)) ? null : abertos.find(h => doMesmo(h).length === l.placas.length);
    if (!h) { seguem.push(l); continue; }
    const aplica = c => { c.plates.filter(p => p.est && mesmaPeca(p.arq?.nome, l.file.name)).forEach((p, i) => trocaNumeros(p, structuredClone(l.placas[i].placa))); return c; };
    const era = doMesmo(h), nome = limpaNome(l.file.name), depois = aplica(structuredClone(h.calc)), novas = l.placas.map(x => x.placa);
    const preco = faltas(h.calc).length || faltas(depois).length ? '' : `, preço ${brl(compute(h.calc).total)} → ${brl(compute(depois).total)}`;
    const r = await perguntar({ titulo: 'Chegou o arquivo fatiado', texto: `${nome}: tempo ${relogio(soma(era, horas))} → ${relogio(soma(novas, horas))}, peso ${mostraNum(soma(era, gramas), 1)} → ${gr(soma(novas, gramas))}${preco}.`, opcoes: [[1, 'Trocar os números'], [2, 'Manter']] });
    if (r !== 1 || !S.history.includes(h)) continue;
    for (const [i, x] of l.placas.entries()) if (x.placa.photo && !era[i].photo) x.placa.photo = await guardarFoto(x.placa.photo); else x.placa.photo = '';
    mexer('Números trocados.', () => { aplica(h.calc); }); irPara(h);
  }
  return seguem;
}

// ---------- Avisos na tela Preço ----------
gancho('preco.avisos', h => !S.avisoStl && h.calc.plates.some(p => p.est && /\.stl$/i.test(p.arq?.nome || '')) && nota(html`O peso estimado do STL ficou mais realista. Antes saía perto da metade. Orçamentos salvos não mudam.${botao('Entendi', 'arq.entendi')}`) || null);
acao('arq.entendi', () => mexer('', () => { S.avisoStl = 1; }));
const perto = (a, b) => Math.abs(a - b) <= Math.max(a, b) * 0.03;
function jaOrcou(h) {
  const c = h.calc; if (!h.rasc || h.corrige || c.antes || !(c.name || '').trim() || (c.ins || []).length || !c.plates.some(gramas)) return null;
  return S.history.find(v => v !== h && !v.rasc && v.calc && v.calc.plates.length === c.plates.length && mesmaPeca(v.calc.name, c.name) && v.calc.plates.every((p, i) => perto(horas(p), horas(c.plates[i])) && perto(gramas(p), gramas(c.plates[i]))));
}
const COPIA = ['ins', 'work', 'workPp', 'dims'];
gancho('preco.avisos', h => {
  const v = jaOrcou(h); if (!v) return null;
  const tem = COPIA.some(k => (Array.isArray(v.calc[k]) ? v.calc[k].length : v.calc[k]) && J(v.calc[k]) !== J(h.calc[k]));
  return nota(html`Você já orçou esta peça em ${dia(v.date)} (${brl(total(v))}).${tem ? botao('Usar os mesmos insumos e medidas', 'arq.mesmos', { d: { v: v.id } }) : ''}`);
});
acao('arq.mesmos', d => { const v = S.history.find(h => h.id === d.v), c = orc()?.calc; if (v && c) mexer('Insumos e medidas copiados.', () => { for (const k of COPIA) if (v.calc[k]) c[k] = structuredClone(v.calc[k]); }); });

// ---------- Fotos ----------
const CHEIO = '3 de 3 fotos. Apague uma para trocar.', NAO_LEU = 'Não consegui abrir essa foto. Tire um print dela e use o print.';
async function guardarFotos(files) { const refs = []; let falhou = false; for (const f of files) try { refs.push(await guardarFoto(await encolher(f, 1000))); } catch { falhou = true; } if (falhou) avisar(NAO_LEU); return refs; }
let largar = null;   // pedido anterior sem resposta (navegador antigo não avisa que a janela foi fechada)
function pegarFotos(max = 1) {
  if (!(max > 0)) { avisar(CHEIO); return Promise.resolve([]); }
  largar?.([]);
  return new Promise(ok => {
    largar = ok; const i = $('#imagem'); i.multiple = max > 1;
    i.oncancel = () => ok([]);
    i.onchange = async () => { const fs = [...i.files]; i.value = ''; const refs = await ocupado('Lendo a foto', guardarFotos(fs.slice(0, max))); if (fs.length > max) avisar(CHEIO); ok(refs); };
    i.click();
  });
}
async function receberFotos(files) {   // coladas ou soltas
  const id = orc()?.id; if (!id) return avisar('Abra um orçamento para colocar a foto.');
  const naFolha = $('#folha').open && $('#folha h2')?.textContent === 'Fotos';   // com a folha Fotos aberta, é lá que ele quer a imagem
  const refs = await ocupado('Lendo a foto', guardarFotos(files)); if (!refs.length) return;
  const aberto = S.history.find(h => h.id === id); if (!aberto) return;
  const lugar = c => naFolha || c.plates.length < 2 ? null : c.plates.find(p => !p.photo);
  if (!lugar(aberto.calc) && (aberto.calc.photos || []).length >= 3) return avisar(CHEIO);
  const h = rascunho(id), c = h.calc;
  mexer('Foto no orçamento.', () => {
    const onde = []; let cheio = false;
    for (const ref of refs) {
      const p = lugar(c); if (p) { p.photo = ref; onde.push(nomePlaca(p, c.plates.indexOf(p))); continue; }
      if ((c.photos || []).length >= 3) { cheio = true; break; }
      c.photos = [...(c.photos || []), ref];
    }
    if (cheio) return CHEIO;
    if (onde.length) return onde.length > 1 ? `Fotos em ${onde.join(', ')}.` : `Foto na ${onde[0]}.`;
    return refs.length > 1 ? plural(refs.length, 'foto', 'fotos') + ' no orçamento.' : undefined;
  });
}

Object.assign(window, { escolherArquivos, receberArquivos, pegarFotos });
})();
