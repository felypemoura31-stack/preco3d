/* v:20261224-100433 */
/* js/inicio.js: último arquivo. Abre o app, trata dado que não abre e versão nova. */

// ---------- Os dados não abriram ----------
function telaDefeito() {
  for (const id of ['#topo', '#pe', '#abas', '#faixa']) $(id).hidden = true;
  $('#tela').innerHTML = html`<h1>Seus dados não abriram</h1><p>Nada foi apagado.</p><div class="pilha" id="defeito">${botao('Baixar o arquivo com defeito', 'app.baixarDefeito')}${botao('Começar vazio', 'app.comecarVazio', { tipo: 'texto' })}</div>` + '';
  RAIZ.style.setProperty('--pe', '0px');
  copias().then(cs => { const c = cs[0], el = $('#defeito'); if (c && el) el.insertAdjacentHTML('afterbegin', botao(`Usar a cópia de ${haDias(c.em)}, ${diaHora(c.em).slice(-5)}`, 'app.usarCopia', { tipo: 'cheio', d: { chave: c.chave } }) + ''); }).catch(() => {});
}
acao('app.usarCopia', async d => { await voltarPara(d.chave); avisar('Pronto. Seus dados voltaram.'); });
acao('app.baixarDefeito', () => baixar(new File([bruto], 'preco3d-com-defeito.txt', { type: 'text/plain' })));
acao('app.comecarVazio', async () => {
  if (await perguntar({ titulo: 'Começar vazio?', texto: 'O arquivo com defeito fica guardado nas cópias deste aparelho.', opcoes: [[0, 'Voltar'], [1, 'Começar vazio', 'perigo']] }) !== 1) return;
  await sairDoDefeito(migrar(null)); await terminar();
});

// ---------- Tamanho do que fica preso embaixo ----------
const mede = new ResizeObserver(medePe); for (const id of ['#pe', '#abas', '#faixa']) mede.observe($(id));
const teclado = () => RAIZ.style.setProperty('--teclado', Math.max(0, Math.round(innerHeight - visualViewport.height - visualViewport.offsetTop)) + 'px');   // iPhone: o teclado cobre a página em vez de encolher
if (window.visualViewport) { visualViewport.addEventListener('resize', teclado); visualViewport.addEventListener('scroll', teclado); }

// ---------- Partida ----------
if (!history.state) history.replaceState({ n: 0 }, '');
S.history = S.history.filter(h => !h.rasc || h.id === lerRota().id || !vazioOuIgual(h));   // rascunho vazio que ficou de quando a página foi fechada
chegou();

// ---------- Versão nova: se ninguém mexeu ainda, troca sozinha; se está no meio de algo, avisa ----------
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, tinha = !!sw.controller; let mexeu = false, pediu = false, saiu = 0;
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { mexeu = true; }, true);
  const faixaVersao = fn => avisar('Tem versão nova.', { rotulo: 'Atualizar', fn, fixo: 'versao' });
  const trocar = novo => { pediu = true; novo ? novo.postMessage('trocar') : location.reload(); };
  sw.addEventListener('controllerchange', () => { if (pediu || (tinha && document.hidden && !PILHA.length)) location.reload(); else if (tinha) faixaVersao(() => trocar()); });
  sw.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const olha = () => { const n = reg.waiting; if (n && sw.controller) mexeu || PILHA.length ? faixaVersao(() => trocar(n)) : trocar(n); };
    olha();
    reg.addEventListener('updatefound', () => { const n = reg.installing; n.addEventListener('statechange', () => { if (n.state === 'installed') olha(); }); });
    document.addEventListener('visibilitychange', () => {   // app aberto há dias no celular: confere ao voltar
      if (document.hidden) { saiu = Date.now(); return; }
      if (Date.now() - saiu > 6e5) { mexeu = false; reg.update().catch(() => {}); }
    });
  }).catch(() => {});
}
