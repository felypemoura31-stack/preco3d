/* MUDOU QUALQUER ARQUIVO? Rode "node publicar.js" antes de publicar. Sem isso o celular de quem já usa o app NÃO atualiza:
   ele só baixa de novo quando VERSAO muda, e recusa a versão nova se um js ou css não trouxer a mesma VERSAO na primeira linha. */
const VERSAO = '20261224-100433';
const CACHE = 'preco3d-' + VERSAO;
const COM_VERSAO = ["index.html","css/app.css","css/01.css","css/02.css","css/03.css","css/04.css","css/05.css","css/06.css","css/07.css","css/08.css","js/util.js","js/calculo.js","js/juntar.js","js/migrar.js","js/dados.js","js/ui.js","js/orc.js","js/leitor.js","js/arquivos.js","js/aparelhos.js","js/peca.js","js/extras.js","js/documento.js","js/envio.js","js/contas.js","js/pedidos.js","js/caixa.js","js/orcamentos.js","js/cadastros.js","js/ajustes.js","js/estoque.js","js/venda.js","js/inicio.js"];   // cada um traz a VERSAO escrita dentro; publicar.js preenche a partir do index.html
const ARQUIVOS = [...COM_VERSAO, 'manifest.webmanifest', 'icon.svg', 'logo.png'];
// Baixa a versão nova inteira para uma gaveta separada. Falhou um arquivo? Nada muda: a antiga, completa, continua valendo.
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all(ARQUIVOS.map(async a => {
    const r = await fetch(a + '?v=' + VERSAO, { cache: 'no-store' });   // o servidor pode devolver arquivo velho por até 10 minutos: a conferência abaixo recusa
    if (!r.ok) throw new Error(a + ': ' + r.status);
    if (COM_VERSAO.includes(a) && !(await r.clone().text()).includes(VERSAO)) throw new Error(a + ' ainda é de outra versão');
    await c.put(a, r);
  }));
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('preco3d-') && k !== CACHE) await caches.delete(k);   // só as gavetas deste app
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'trocar') self.skipWaiting(); });   // só a página decide a hora

// Aparelho primeiro: abre na hora, com ou sem internet, e nunca mistura versões
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true }) || fetch(e.request);
  })());
});
