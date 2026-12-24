/* v:20261224-100433 */
/* js/ui.js: rotas, telas, faixa do total, folhas, avisos, ações e peças de tela. Contrato: seção 6 do PLANO. */

// ---------- Registros ----------
const TELAS = new Map(), ACOES = new Map(), CAMPOS = new Map(), GANCHOS = new Map();
const tela = (rota, def) => TELAS.set(rota, def);
const acao = (nome, fn) => ACOES.set(nome, fn);
const digitou = (nome, fn) => CAMPOS.set(nome, fn);
const gancho = (nome, fn) => GANCHOS.set(nome, [...(GANCHOS.get(nome) || []), fn]);
const usar = (nome, ...a) => (GANCHOS.get(nome) || []).map(f => { try { return f(...a); } catch (e) { console.error(nome, e); return null; } }).filter(x => x != null && x !== '');   // um módulo com erro não derruba a tela dos outros
const quebrou = e => { console.error(e); avisar('Algo deu errado. Nada foi apagado. Tente de novo.'); };

// ---------- Rotas ----------
const MAES = ['orcamentos', 'pedidos', 'caixa'], PASSOS = [['peca', 'Peça'], ['preco', 'Preço'], ['cliente', 'Cliente'], ['enviar', 'Enviar']];
function lerRota() {   // { chave: 'o/preco', id } ou { chave: 'ajustes/loja' }
  const p = location.hash.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  return p[0] === 'o' ? { chave: 'o/' + (p[2] || ''), id: p[1], passo: p[2] || '' } : { chave: p.filter(Boolean).join('/') || 'orcamentos' };
}
const profundidade = () => history.state?.n || 0;
const trocarRota = rota => history.replaceState({ n: profundidade() }, '', '#/' + rota);   // só o endereço: quem chama desenha
function ir(rota, trocar) {
  rota = String(rota).replace(/^#?\//, '');
  const passo = rota.match(/^o\/([^/]+)\/enviar$/), h = passo && S.history.find(h => h.id === passo[1]);
  if (h?.corrige) return guardarCorrecao(h);   // chegar em Enviar guarda a correção
  if ('#/' + rota !== location.hash) trocar ? trocarRota(rota) : history.pushState({ n: profundidade() + 1 }, '', '#/' + rota);
  chegou();
}
function voltar() {
  if (profundidade() > 0) return history.back();
  const { chave } = lerRota(); ir(chave.startsWith('ajustes/') ? 'ajustes' : 'orcamentos', true);
}
let rotaAtual = '', orcAberto = null, chegouEm = 0;
function chegou() {
  const r = lerRota();
  if (orcAberto && orcAberto !== r.id) saiuDoOrc(orcAberto);
  orcAberto = r.id || null; rotaAtual = location.hash; quantos.clear();
  fecharFolha(true);
  desenharTela(); scrollTo(0, 0); chegouEm = performance.now();
  const t = $('#tela h1'); if (t && document.activeElement?.tagName !== 'INPUT') { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}
addEventListener('popstate', () => {
  if (location.hash === rotaAtual) return;
  if (PILHA.length && folhaEl().matches(':modal')) { history.pushState({ n: profundidade() + 1 }, '', rotaAtual); return fecharFolha(); }   // o voltar do Android fecha só a folha
  if (!history.state) history.replaceState({ n: 1 }, '');   // chegou por um link <a href="#/...">
  chegou();
});

// ---------- Desenhar ----------
const poe = (el, h) => { const s = seguro(h); if (el.desenhado !== s) { el.innerHTML = s; el.desenhado = s; } el.hidden = !s; };
function desenharTela() {
  if (estragado) return telaDefeito();
  if (preparando) { for (const id of ['#topo', '#pe', '#abas', '#faixa']) $(id).hidden = true; $('#tela').innerHTML = '<p>Preparando seus dados.</p>'; return; }
  const r = lerRota(); let def = TELAS.get(r.chave), p = {};
  if (r.id !== undefined) {
    const h = S.history.find(h => h.id === r.id), certo = h && rotaCerta(h, r.passo);
    if (!h || !h.calc) { trocarRota('orcamentos'); orcAberto = null; rotaAtual = location.hash; desenharTela(); return avisar(h ? 'Este orçamento só guardou o preço.' : 'Este orçamento não existe mais.'); }
    if (certo !== `o/${h.id}/${r.passo}`) { trocarRota(certo); orcAberto = lerRota().id; rotaAtual = location.hash; return desenharTela(); }
    p = { h };
  } else if (!def) { trocarRota('orcamentos'); rotaAtual = location.hash; return desenharTela(); }
  const noOrc = !!p.h, mae = r.chave.split('/')[0], aba = def.aba || mae;
  document.title = (def.titulo ? def.titulo + ' · ' : '') + 'Preço 3D';
  $('#topo').className = noOrc ? 'passos' : 'topo';
  poe($('#topo'), noOrc
    ? html`<button class="ic" data-ac="app.voltar" aria-label="Voltar">${ic('voltar')}</button>${PASSOS.map(([k, t]) => html`<button class="passo" data-ac="app.passo" data-passo="${k}"${k === r.passo ? cru(' aria-current="step"') : ''}>${t}</button>`)}`
    : mae === 'ajustes' ? html`<button class="ic" data-ac="app.voltar" aria-label="Voltar">${ic('voltar')}</button><img src="logo.png" alt="π3D">`
    : html`<img src="logo.png" alt="π3D"><a class="ic" href="#/ajustes" aria-label="Ajustes">${ic('ajustes')}</a>`);
  const m = $('#tela');
  try { m.innerHTML = seguro([noOrc && p.h.corrige && html`<p class="apoio">${r.passo === 'preco' ? 'Corrigindo este orçamento' : 'Corrigindo: ' + p.h.name}</p>${botao('Descartar mudanças', 'app.descartar', { tipo: 'texto' })}`, def.titulo && html`<h1>${def.titulo}</h1>`, def.desenha(p)]); }
  catch (e) { m.innerHTML = '<p class="nota atencao">Esta tela não abriu. Seus dados estão guardados.</p>'; console.error(e); }
  poe($('#pe'), !noOrc && def.pe ? def.pe(p) : ''); $('#pe').className = 'acoes';
  poe($('#abas'), noOrc ? '' : [['orcamentos', 'Orçamentos'], ['pedidos', 'Pedidos'], ['caixa', 'Caixa']].map(([k, t]) => html`<a class="aba" href="#/${k}"${k === aba ? cru(' aria-current="page"') : ''}>${ic(k)}${t}</a>`));
  pintaFaixa(); medePe();
  if (def.pronto) try { def.pronto(p); } catch (e) { console.error(e); }
}
function redesenhar() {
  if (!$('#tela')) return;
  const volta = guardaFoco(), y = scrollY, d = folhaEl(), dy = d.scrollTop;
  desenharTela(); scrollTo(0, y);
  if (PILHA.length) { desenharFolha(); d.scrollTop = dy; }
  volta();
}
/* Redesenhar troca os elementos: o foco, o cursor e o que foi digitado sem ter sido guardado têm de passar de um para o outro. */
const marcaDe = el => el && el !== document.body && (el.name ? 'n:' + el.name + J(el.dataset) : el.dataset?.ac ? 'a:' + J(el.dataset) : '');
const acharMarca = (marca, raiz = document) => marca ? $$('[name],[data-ac]', raiz).find(e => marcaDe(e) === marca) : null;
const mesmoNumero = (a, b, fino) => a === b || (lerNum(a, fino) !== null && lerNum(a, fino) === lerNum(b, fino));
function guardaFoco() {
  const a = document.activeElement, marca = marcaDe(a), noDialogo = folhaEl().contains(a), raiz = () => noDialogo ? folhaEl() : $('body');
  const sel = 'selectionStart' in (a || {}) ? [a.selectionStart, a.selectionEnd] : null, txt = a?.value, titulo = a?.matches?.('h1,h2') && noDialogo;
  const soltos = $$('#tela [name]:not([data-ac]),#folha [name]:not([data-ac])').filter(e => e.type !== 'file' && e.value !== inicial(e)).map(e => [marcaDe(e), inicial(e), e.value]);
  return () => {
    for (const [m, era, v] of soltos) { const e = acharMarca(m); if (e && inicial(e) === era) e.value = v; }   // campo de folha que só é lido no "Guardar"
    const e = titulo ? $('h2', folhaEl()) : acharMarca(marca, raiz()); if (!e || e === document.activeElement) return;
    e.focus({ preventScroll: true });
    if (sel && e.tagName !== 'SELECT') { if (e.dataset.tipo && mesmoNumero(txt, e.value, e.dataset.tipo === 'fino')) e.value = txt; try { e.setSelectionRange(...sel); } catch {} }   // "12," continua "12," enquanto ele digita
  };
}
const inicial = e => e.tagName === 'SELECT' ? ($$('option', e).find(o => o.defaultSelected) || e.options[0] || {}).value : e.defaultValue;

// ---------- Faixa do total ----------
function pintaFaixa() {
  usar('faixa.pintou');
  const r = lerRota(), h = r.id !== undefined && S.history.find(h => h.id === r.id), f = $('#faixa'); if (!h || !h.calc || estragado) return poe(f, '');
  const def = TELAS.get(r.chave) || {}, falta = h.rasc ? textoFalta(h.calc) : '', c = h.rasc ? compute(h.calc) : h.r;
  let b = def.botao ? def.botao(h) : null;
  if (falta && r.passo !== 'peca') b = { rotulo: 'Completar', ac: 'app.completar' };
  else if (h.corrige && ['preco', 'cliente'].includes(r.passo)) b = { rotulo: 'Guardar correção', ac: 'app.correcao' };
  const valor = (temEstimativa(h.calc) ? '≈ ' : '') + brl(total(h));
  poe(f, html`${falta ? html`<div class="total"><span class="falta">${falta}</span></div>` : html`<button class="total" data-ac="app.conta"><span>${num(h.calc.target) && !h.calc.fixado ? 'Valor fechado' : 'Total'}${r.passo === 'preco' ? html` <u>Mudar</u>` : ''}</span><output class="num">${valor}</output></button>`}${
    !falta && c.sobra < -0.005 ? html`<p>Confira o valor</p>` : ''}${!falta && c.qty > 1 ? html`<p class="num">${c.qty} × ${brl(c.unit ?? c.price)}${num(c.frete) ? ' + frete' : ''}</p>` : ''}${b ? botao(b.rotulo, b.ac, { tipo: 'cheio', d: b.d }) : ''}`);
}
const RAIZ = document.documentElement;
function medePe() { const alto = $$('#pe,#abas,#faixa').reduce((a, e) => a + (e.hidden ? 0 : e.offsetHeight), 0); RAIZ.style.setProperty('--pe', alto + 'px'); }

// ---------- Folha ----------
const PILHA = [], folhaEl = () => $('#folha');
let dentroDaFolha = false;   // o último toque foi na folha? (no PC ela fica ao lado e a tela continua viva)
const textoDe = t => typeof t === 'function' ? t() : t;
function folha(f) {
  const d = folhaEl(), modal = !matchMedia('(min-width:1100px)').matches;
  if (PILHA.length && !(d.matches(':modal') || dentroDaFolha)) fecharFolha(true);
  if (PILHA.length) PILHA.at(-1).y = d.scrollTop;
  PILHA.push(f); f.dono = marcaDe(document.activeElement);
  if (avisoPassa) { avisoPassa = null; pintaAviso(); }   // cobriria os campos da folha, e o toque neles desfaria o passo anterior
  if (!d.open) modal ? d.showModal() : d.show();
  dentroDaFolha = true; $('.corpo', d).innerHTML = ''; desenharFolha(); d.scrollTop = 0; moveAviso();
  if (!d.contains(document.activeElement) || !document.activeElement.matches('input,textarea,select')) $('h2', d).focus({ preventScroll: true });
}
function desenharFolha() {
  const f = PILHA.at(-1), d = folhaEl(); if (!f) return;
  $('header', d).innerHTML = html`${PILHA.length > 1 ? html`<button class="ic" data-ac="app.folhaVoltar" aria-label="Voltar">${ic('voltar')}</button>` : ''}<h2 id="t-folha" tabindex="-1">${textoDe(f.titulo)}</h2><button class="ic" data-ac="app.folhaFechar" aria-label="Fechar">${ic('fechar')}</button>`;
  try { $('.corpo', d).innerHTML = seguro(f.corpo()); $('footer', d).innerHTML = f.rodape ? seguro(f.rodape()) : ''; } catch (e) { fecharFolha(); return quebrou(e); }
  if (f.pronto) try { f.pronto(); } catch (e) { console.error(e); }
}
function fecharFolha(todas) {   // fecha a de cima; volta para a de baixo, se houver
  const d = folhaEl(); if (!PILHA.length) return;
  const saem = PILHA.splice(todas ? 0 : -1), dono = saem[0].dono;
  if (PILHA.length) { $('.corpo', d).innerHTML = ''; desenharFolha(); d.scrollTop = PILHA.at(-1).y || 0; }
  else { moveAviso(true); if (d.open) d.close(); dentroDaFolha = false; }
  (acharMarca(dono, PILHA.length ? d : $('body')) || (PILHA.length ? $('h2', d) : null))?.focus({ preventScroll: true });
  for (const f of saem.reverse()) if (f.aoFechar) try { f.aoFechar(); } catch (e) { console.error(e); }   // sempre avisa: quem espera uma resposta não pode ficar esperando para sempre
}
folhaEl().addEventListener('cancel', e => { if (e.target === folhaEl()) { e.preventDefault(); fecharFolha(); } });   // Esc e o voltar do Android
folhaEl().addEventListener('close', () => { if (PILHA.length && !folhaEl().open) fecharFolha(true); });   // o navegador pode fechar sem perguntar
function perguntar({ titulo, texto, opcoes }) {
  return new Promise(ok => {
    folha({ titulo, aoFechar: () => ok(null), resposta: i => { ok(opcoes[i][0]); fecharFolha(); },
      corpo: () => html`${texto ? html`<p>${texto}</p>` : ''}<div class="pilha">${opcoes.map(([, rotulo, tipo], i) => botao(rotulo, 'app.resposta', { tipo: tipo || (i ? 'borda' : 'cheio'), d: { i } }))}</div>` });
  });
}

// ---------- Avisos ----------
let avisoPassa = null, relogioAviso = 0; const avisosFixos = new Map();   // um por vez; o fixo volta quando o passageiro acaba
function avisar(texto, { rotulo, fn, fixo } = {}) {
  const a = { texto, rotulo, fn };
  if (fixo) { if (avisosFixos.get(fixo)?.texto === texto) return; avisosFixos.set(fixo, a); }
  else { avisoPassa = a; clearTimeout(relogioAviso); relogioAviso = setTimeout(() => { avisoPassa = null; pintaAviso(); }, rotulo ? 8000 : 4000); }
  pintaAviso();
}
function tirarAviso(fixo) { if (avisosFixos.delete(fixo)) pintaAviso(); }
function tirarDesfazer(fn) { if (avisoPassa?.fn === fn) { avisoPassa = null; clearTimeout(relogioAviso); pintaAviso(); } }
const avisoAtual = () => avisoPassa || [...avisosFixos.values()].at(-1);
function pintaAviso() { const a = avisoAtual(), el = $('#aviso'); el.hidden = !a; el.innerHTML = a ? html`<span>${a.texto}</span>${a.rotulo ? html`<button data-ac="app.aviso">${a.rotulo}</button>` : ''}` + '' : ''; moveAviso(); }
function moveAviso(sair) {   // com folha modal aberta, fora dela o toque é bloqueado
  const el = $('#aviso'), d = folhaEl(), nela = !sair && d.open && d.matches(':modal'), casa = nela ? d : document.body;
  if (el.parentNode !== casa) casa.append(el);
  el.style.bottom = nela ? $('footer', d).offsetHeight + 12 + 'px' : '';
}
function ocupado(texto, promessa) {
  const t = setTimeout(() => avisar(texto, { fixo: 'ocupado' }), 300), fim = () => { clearTimeout(t); tirarAviso('ocupado'); };
  promessa.then(fim, fim); return promessa;
}

// ---------- Toque e digitação ----------
const andando = new Set();   // ação em andamento: o segundo toque não vale
async function rodar(el) {
  const { ac, ...d } = el.dataset, fn = ACOES.get(ac), k = J(el.dataset);
  if (!fn) return console.error('Ação sem dono: ' + ac);
  if (andando.has(k)) return;
  andando.add(k);
  try { const r = fn(d, el); if (r?.then) { el.setAttribute('aria-busy', 'true'); await r; } } catch (e) { quebrou(e); } finally { andando.delete(k); el.removeAttribute('aria-busy'); }
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, e => { if (e.target.closest) dentroDaFolha = !!e.target.closest('#folha'); }, true);
let toqueAntes = { t: 0 };
function toqueDuplo(e) {   // o segundo toque no mesmo lugar, com a tela já trocada, era para o botão que estava ali
  const a = toqueAntes, t = performance.now(); toqueAntes = { t, x: e.clientX, y: e.clientY };
  return e.detail > 0 && chegouEm > a.t && t - a.t < 350 && Math.hypot(a.x - e.clientX, a.y - e.clientY) < 30;   // detail 0 = teclado
}
document.addEventListener('click', e => {
  if (toqueDuplo(e)) return e.preventDefault();
  const a = e.target.closest('a[href^="#/"]'); if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); return ir(a.getAttribute('href')); }
  const el = e.target.closest('[data-ac]'); if (el && !el.disabled && !el.matches('input,select,textarea')) rodar(el);
  if (e.target === folhaEl() && folhaEl().matches(':modal')) { const r = e.target.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) fecharFolha(); }   // toque no escuro
});
const NAO_NUM = 'Digite só o número, por exemplo 12,90.';
function lerCampo(el) {   // [valor em texto com ponto, está errado]
  const t = el.value.trim(), tipo = el.dataset.tipo;
  if (!tipo) return [el.value, false];
  if (!t) return ['', false];
  const n = lerNum(t, tipo === 'fino');
  return n === null || n < 0 || /\d\s*[a-z:]+\s*\d/i.test(t) ? ['', !/^[.,]$/.test(t)] : [String(n), false];   // "4h53m" não é 453
}
function erroNo(nome, texto) {
  const el = typeof nome === 'string' ? $$(`[name="${CSS.escape(nome)}"]`, PILHA.length ? folhaEl() : document)[0] : nome; if (!el) return;
  const c = el.closest('.campo'), f = c.nextElementSibling?.matches('.falha') ? c.nextElementSibling : null;
  const aj = $('.ajuda', c)?.id || '';
  if (f) f.remove(); el.removeAttribute('aria-invalid'); aj ? el.setAttribute('aria-describedby', aj) : el.removeAttribute('aria-describedby');
  if (!texto) return;
  const id = 'erro-' + el.name; el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', (id + ' ' + aj).trim());
  c.insertAdjacentHTML('afterend', html`<p class="falha" role="alert" id="${id}">${texto}</p>` + '');
}
function aoDigitar(e) {
  const el = e.target; if (!el.matches?.('input[name],textarea[name],select[name]') || el.type === 'file') return;
  if (e.type === 'change' && el.tagName !== 'SELECT') return;
  if (e.type === 'input' && el.tagName === 'SELECT') return;
  if (el.hasAttribute('aria-invalid')) erroNo(el, '');
  const { ac, tipo, ...d } = el.dataset, fn = CAMPOS.get(ac), marca = marcaDe(el);
  if (fn) { try { fn(lerCampo(el)[0], d, el); } catch (x) { quebrou(x); } salvar(); pintaFaixa(); }
  else if (ac) console.error('Campo sem dono: ' + ac);
  const agora = el.isConnected ? el : acharMarca(marca);   // o dono pode ter redesenhado, ou trocado o texto colado
  if (agora && lerCampo(agora)[1]) erroNo(agora, NAO_NUM);
}
addEventListener('input', aoDigitar); addEventListener('change', aoDigitar);
addEventListener('focusout', e => { const el = e.target; if (el.dataset?.tipo && el.value && !lerCampo(el)[1]) el.value = numNoCampo(lerCampo(el)[0], el.dataset.tipo); });
addEventListener('keydown', e => {
  const el = e.target;
  if (e.key === 'Escape' && PILHA.length && !folhaEl().matches(':modal')) return fecharFolha();
  if (e.key !== 'Enter' || e.isComposing || !el.matches?.('input[name]')) return;
  e.preventDefault();
  const raiz = el.closest('#folha') || $('#tela'), todos = $$('input[name]:not([type=file]),textarea[name],select[name]', raiz).filter(x => x.offsetParent), prox = todos[todos.indexOf(el) + 1];
  if (prox) { prox.focus(); return prox.select?.(); }
  const b = $('.bt.cheio:not(:disabled)', raiz) || (raiz.id === 'tela' && ($('#faixa .bt.cheio') || $('#pe .bt.cheio'))); if (b) { el.blur(); b.click(); }
});

// ---------- Soltar e colar ----------
function solte(liga) { const x = $('.solte'); if (liga && !x) document.body.insertAdjacentHTML('beforeend', '<div class="solte">Solte aqui: 3MF, G-code, STL ou foto</div>'); if (!liga && x) x.remove(); }
const temArquivo = e => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragover', e => { if (temArquivo(e)) { e.preventDefault(); solte(true); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) solte(false); });
addEventListener('drop', e => { solte(false); if (temArquivo(e)) { e.preventDefault(); Promise.resolve(receberArquivos([...e.dataTransfer.files])).catch(quebrou); } });
addEventListener('paste', e => {
  const fs = [...(e.clipboardData?.files || [])];
  if (!fs.length || (e.target.matches?.('input,textarea') && e.clipboardData.types.includes('text/plain'))) return;   // Excel copia texto e imagem juntos: no campo vale o texto
  e.preventDefault(); Promise.resolve(receberArquivos(fs)).catch(quebrou);
});

// ---------- Peças de tela ----------
const ICONES = {
  voltar: '<path d="M15 5l-7 7 7 7"/>', fechar: '<path d="M6 6l12 12M18 6L6 18"/>', ajustes: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>',
  orcamentos: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>', pedidos: '<path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>', caixa: '<path d="M3 7h18v12H3zM3 7l3-3h12l3 3M16 13h2"/>',
  foto: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>', ir: '<path d="M9 5l7 7-7 7"/>', certo: '<path d="M5 13l4 4L19 7"/>', mais: '<path d="M12 5v14M5 12h14"/>', apagar: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', buscar: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>'
};
const ic = nome => cru(`<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[nome] || ''}</svg>`);
const atrib = (ac, d = {}) => [ac && html` data-ac="${ac}"`, Object.entries(d || {}).filter(([, v]) => v != null).map(([k, v]) => html` data-${cru(k.replace(/[A-Z]/g, x => '-' + x.toLowerCase()))}="${v}"`)];
const numNoCampo = (v, tipo) => v === '' || v == null ? '' : num(v).toLocaleString('pt-BR', { useGrouping: tipo !== 'fino', maximumFractionDigits: 4, minimumFractionDigits: tipo === 'dinheiro' && num(v) % 1 ? 2 : 0 });
const TIPOS = {   // atributos que chamam o teclado certo
  dinheiro: 'inputmode="decimal"', numero: 'inputmode="decimal"', fino: 'inputmode="decimal"', inteiro: 'inputmode="numeric"', texto: 'autocapitalize="sentences"', nome: 'autocapitalize="words"', fone: 'type="tel" inputmode="tel"', email: 'type="email" inputmode="email" autocapitalize="off"', data: 'type="date"', area: 'autocapitalize="sentences"'
};
function campo({ nome, rotulo, valor = '', tipo = 'texto', ajuda, dica, ac, d }) {
  const ehNum = ['dinheiro', 'numero', 'fino', 'inteiro'].includes(tipo), at = html`name="${nome}" autocomplete="off" ${cru(TIPOS[tipo] || '')}${dica ? html` placeholder="${dica}"` : ''}${ajuda ? html` aria-describedby="aj-${nome}"` : ''}${atrib(ac, d)}`;
  return html`<label class="campo"><span>${rotulo}</span>${tipo === 'area' ? html`<textarea ${at}>\n${valor ?? ''}</textarea>`
    : html`<input ${at} enterkeyhint="next"${ehNum ? html` data-tipo="${tipo}"` : ''} value="${ehNum ? numNoCampo(valor, tipo) : valor ?? ''}">`}${ajuda ? html`<span class="ajuda" id="aj-${nome}">${ajuda}</span>` : ''}</label>`;
}
const escolha = ({ nome, rotulo, valor, opcoes, ac, d }) => html`<label class="campo"><span>${rotulo}</span><select name="${nome}"${atrib(ac, d)}>${opcoes.map(([v, t]) => html`<option value="${v}"${String(v) === String(valor ?? '') ? cru(' selected') : ''}>${t}</option>`)}</select></label>`;
const fichas = ({ rotulo, valor, opcoes, ac, d }) => html`<fieldset class="fichas">${rotulo ? html`<legend>${rotulo}</legend>` : ''}${opcoes.map(([v, t]) => html`<button type="button" class="ficha" aria-pressed="${(Array.isArray(valor) ? valor : [valor ?? '']).some(x => String(x) === String(v)) ? 'true' : 'false'}"${atrib(ac, { ...d, valor: v })}>${t}</button>`)}</fieldset>`;
const chave = ({ rotulo, ajuda, ligada, ac, d }) => html`<button type="button" class="chave" role="switch" aria-checked="${ligada ? 'true' : 'false'}"${atrib(ac, d)}><span>${rotulo}${ajuda ? html`<span class="apoio">${ajuda}</span>` : ''}</span><i></i></button>`;
const botao = (rotulo, ac, { tipo = 'borda', d } = {}) => html`<button type="button" class="bt ${tipo}"${atrib(ac, d)}>${rotulo}</button>`;
const etq = (texto, tipo = '') => html`<span class="etq ${tipo}">${texto}</span>`;
const hexa = cor => html`<svg class="hex" viewBox="0 0 28 26" aria-hidden="true"><polygon points="7.5,1.5 20.5,1.5 26.5,13 20.5,24.5 7.5,24.5 1.5,13" stroke-width="1.5" stroke="var(--contorno)" fill="${cor || 'none'}"/></svg>`;
const miniatura = ref => ref ? html`<img class="mini" alt="" data-foto="${ref}"${foto(ref) ? html` src="${foto(ref)}"` : ''}>` : html`<span class="mini vazia">${ic('foto')}</span>`;
function linha({ titulo, apoio, direita, foto: f, falta, hexa: cor, etiqueta, ac, d, ir: rota }) {   // foto: '' mostra o lugar vazio; sem foto, nada
  const dentro = html`${f !== undefined ? miniatura(f) : ''}<span class="meio"><b>${titulo}</b>${apoio ? html`<span class="apoio">${apoio}</span>` : ''}${falta ? html` ${etq(falta, 'atencao')}` : ''}${etiqueta ? html` ${etiqueta instanceof Html || Array.isArray(etiqueta) ? etiqueta : etq(etiqueta)}` : ''}</span>${cor ? (Array.isArray(cor) ? cor : [cor]).map(hexa) : ''}${direita ? html`<span class="num">${direita}</span>` : ''}`;
  return rota ? html`<a class="linha" href="#/${rota}"${atrib('', d)}>${dentro}</a>` : ac ? html`<button type="button" class="linha"${atrib(ac, d)}>${dentro}</button>` : html`<div class="linha">${dentro}</div>`;
}
const dupla = (a, b) => html`<div class="dupla"><div>${a}</div><div>${b}</div></div>`;   // cada campo com a sua mensagem de erro embaixo
const nota = (h, tipo = '') => html`<div class="nota ${tipo}">${h}</div>`;
const vazio = (texto, botoes) => html`<div class="vazio"><p>${texto}</p>${botoes ? html`<div class="pilha">${botoes}</div>` : ''}</div>`;
const contas = linhas => html`<dl class="contas">${linhas.filter(Boolean).map(([r, v, tipo]) => html`<div class="${tipo || ''}"><dt>${r}</dt><dd>${v}</dd></div>`)}</dl>`;
const valores = (raiz = PILHA.length ? folhaEl() : $('#tela')) => Object.fromEntries($$('[name]:not([type=file])', raiz).map(e => [e.name, lerCampo(e)[0]]));
const quantos = new Map();   // lista grande: 40 linhas e "Mostrar mais"
const aosPoucos = (itens, f, nome = 'lista') => { const n = quantos.get(nome) || 40; return html`${itens.slice(0, n).map(f)}${itens.length > n ? html`<div class="pilha">${botao('Mostrar mais', 'app.mais', { d: { nome } })}</div>` : ''}`; };

// ---------- Ações da base ----------
acao('app.voltar', voltar);
acao('app.ir', d => ir(d.rota));
acao('app.passo', d => { const { id } = lerRota(); if (d.passo === 'enviar' && textoFalta(orc().calc)) avisar(textoFalta(orc().calc) + '.'); return ir(`o/${id}/${d.passo}`); });
acao('app.completar', () => ir(`o/${lerRota().id}/peca`));
acao('app.conta', () => folhaConta(orc()));
acao('app.correcao', () => guardarCorrecao(orc()));
acao('app.descartar', () => descartarOrc(orc()));
acao('app.folhaVoltar', () => fecharFolha());
acao('app.folhaFechar', () => fecharFolha(true));
acao('app.resposta', d => PILHA.at(-1)?.resposta?.(+d.i));
document.addEventListener('click', e => { if (avisoPassa && e.target.closest('#aviso') && !e.target.closest('button')) { avisoPassa = null; clearTimeout(relogioAviso); pintaAviso(); } });   // tocar no aviso tira ele da frente
acao('app.aviso', () => { const a = avisoAtual(); if (!a) return; if (a === avisoPassa) { avisoPassa = null; clearTimeout(relogioAviso); pintaAviso(); } return a.fn?.(); });
acao('app.mais', d => { quantos.set(d.nome, (quantos.get(d.nome) || 40) + 40); redesenhar(); });
