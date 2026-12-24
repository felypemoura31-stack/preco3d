/* v:20261224-100433 */
/* js/envio.js: as mensagens, o WhatsApp e a tela Enviar. O que o cliente recebe vem de publico(h), em documento.js. */
(() => { 'use strict';
// Tudo é texto com {variável}
const TEXTOS = {
  orcamento: `Oi, {nome}! Fiz o orçamento que você pediu: *{peca}*

{item}: *{total}* {cada}
Fica pronto em {prazo}
Pra começar, {entrada} de entrada no Pix. O resto, só na entrega
Esse preço vale até {validade}

Posso colocar na fila?`,
  quantidades: `Oi, {nome}! Fiz o orçamento que você pediu: *{peca}*

{faixas}

Fica pronto em {prazo}
Pra começar, {pct} de entrada no Pix. O resto, só na entrega
Esse preço vale até {validade}

Quantas você quer?`,
  opcoes: `Oi, {nome}! Separei as opções do seu pedido: *{peca}*

{opcoes}

Fica pronto em {prazo}
Esse preço vale até {validade}

Qual você prefere?`,
  lembrar: `Oi, {nome}! Conseguiu ver o orçamento? *{peca}*, {total}. Se quiser mudar cor, tamanho ou quantidade, me fala que eu refaço na hora.`,
  vencendo: `Oi, {nome}! O preço do seu orçamento (*{peca}*, {total}) vale até {validade}. Quer que eu já coloque na fila?`,
  encerrar: `Oi, {nome}! Vou deixar seu orçamento (*{peca}*) guardado aqui por enquanto, tá? Quando quiser retomar, é só me chamar que eu atualizo rapidinho.`,
  renovar: `Oi, {nome}! Atualizei seu orçamento: *{peca}*, hoje fica em *{total}*. O preço vale até {validade}. Quer seguir?`,
  baixou: `{nome}, consigo fazer por *{total}* se a gente fechar até {validade}. Fica bom pra você?`,
  levemais: `{nome}, se você levar {faixa}, cada uma sai por {cada}. Quer assim?`,
  entrada: `Fechado, {nome}! Pra eu começar, falta só a entrada de *{entrada}*. Vou te mandar o código Pix na próxima mensagem: é só copiar e colar no app do banco.`,
  fechado: `Fechado, {nome}! Seu pedido (*{peca}*) já está na fila e deve ficar pronto até {previsao}. Te aviso por aqui.`,
  recebi: `Recebi aqui, {nome}, valeu! Seu pedido (*{peca}*) já está na fila e deve ficar pronto até {previsao}. Te aviso assim que sair da impressora.`,
  andamento: `Oi, {nome}! Seu pedido (*{peca}*) está em produção e a previsão é {previsao}. Te aviso assim que ficar pronto.`,
  atrasou: `Oi, {nome}! Seu pedido (*{peca}*) vai atrasar um pouquinho: a nova previsão é {previsao}. Desculpa o transtorno, te aviso assim que ficar pronto.`,
  pronto: `Oi, {nome}! Seu pedido ficou pronto: *{peca}*
Pode buscar em {retirada}
Falta acertar {resto}: pode ser no Pix ou na hora de buscar`,
  enviar: `Oi, {nome}! Seu pedido ficou pronto: *{peca}*
Vou enviar para {endereco}. Está certinho?
Antes do envio, falta acertar {resto}`,
  cobrar: `Oi, {nome}! Tudo bem? Passando para lembrar do pedido *{peca}*, entregue em {entregue}. Falta {resto}.`,
  cobrar2: `Oi, {nome}! Passando pra lembrar dos {resto} do seu pedido (*{peca}*). Consegue acertar essa semana? Se for melhor outro dia, me fala que a gente combina.`,
  recibo: `Recebido, {nome}! {pago} do pedido nº {n} (*{peca}*). Valeu pela confiança!`,
  depois: `Oi, {nome}! Deu certo com a peça? Se tiver uma foto dela em uso, me manda? E se precisar de mais, é só falar: o arquivo já está guardado aqui.
Se puder deixar uma avaliação, me ajuda muito: {avaliacao}`,
  repetir: `Oi, {nome}! Faço sim: *{peca}*, {item}. Sai por *{total}*, pronto em {prazo}. Posso colocar na fila?`,
  porque: `Tranquilo, {nome}! Só pra eu melhorar aqui: pesou mais o preço, o prazo ou outra coisa?`
};
const dinheiro = n => brl(n).replace(/\s/g, ' ');
const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
const maisDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
// shortcut: pula sábado e domingo, não conhece feriado; trocar por tabela se ele reclamar de feriado
const maisUteis = (d, n) => { let x = new Date(d); while (n > 0) { x = maisDias(x, 1); if (x.getDay() % 6) n--; } return x; };
const dCurta = d => {   // "hoje", "amanhã" ou "02/01 (sábado)"
  const dif = Math.round((new Date(d).setHours(12, 0, 0, 0) - new Date().setHours(12, 0, 0, 0)) / 864e5);
  return ['hoje', 'amanhã'][dif] || `${dia(d)} (${d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')})`;
};
function variaveis(p) {
  const opcao = (o, antes, depois = '') => `*${antes}${o.nome}:* ${dinheiro(o.total)}${o.cada ? ` (${o.aprox ? 'cerca de ' : ''}${dinheiro(o.cada)} cada)` : ''}${depois}`;
  return {
    nome: p.cliente.chama, peca: p.peca, n: p.n, total: dinheiro(p.total),
    item: plural(p.qtd, 'unidade', 'unidades') + (p.material.length ? ' em ' + lista(p.material) : ''),
    cada: p.frete ? '(com frete)' : p.qtd > 1 && !p.descontos.length ? `(${cent(p.unit * p.qtd) === p.sub ? '' : 'cerca de '}${dinheiro(p.unit)} cada)` : ' ',
    prazo: p.prazo ? `até ${plural(p.prazo, 'dia útil', 'dias úteis')}${p.entrada ? ' depois da entrada' : ''}` : '',
    previsao: p.prazo ? dCurta(maisUteis(p.data, p.prazo)) : '', validade: p.validade ? dCurta(p.validade) : '',
    entrada: p.entrada ? dinheiro(p.entrada) : '', pct: p.entrada ? p.loja.entrada + '%' : '', resto: p.total - p.pago > 0.004 ? dinheiro(p.total - p.pago) : '', pago: dinheiro(p.pago || p.total), entregue: p.entregue || '',
    retirada: p.loja.retirada, endereco: p.cliente.endereco, avaliacao: p.loja.avaliacao,
    faixas: (p.opcoes || []).map(o => opcao(o, '')).join('\n'),
    opcoes: (p.opcoes || []).map((o, i) => opcao(o, 'ABCDEF'[i] + ') ', o.desc ? '. ' + o.desc : '')).join('\n')
  };
}
// linha com variável vazia some; sem nome, "Oi, {nome}!" vira "Oi!"
function mensagem(qual, p, extra = {}) {
  if (qual === 'orcamento' && p.opcoes) qual = 'quantidades';
  const v = { ...variaveis(p), ...extra };
  let t = (S.loja.textos || {})[qual] || TEXTOS[qual] || qual;
  if (!v.nome) t = t.replace(/^\{nome\}, (.)/, (_, l) => l.toUpperCase()).replace(/, \{nome\}/g, '');
  if (!v.entregue) t = t.replace(/, entregue em \{entregue\}/g, '');
  return t.split('\n').filter(l => ![...l.matchAll(/\{(\w+)\}/g)].some(m => !v[m[1]]))
    .map(l => l.replace(/\{(\w+)\}/g, (_, k) => v[k]).trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- WhatsApp ----------
// api.whatsapp.com/send e não wa.me: o redirecionamento do wa.me troca emoji por "?". Devolve false se ele desistir na pergunta
async function abrirZap(fone, texto) {
  let onde = aparelho() === 'celular' ? 'https://api.whatsapp.com/send' : { web: 'https://web.whatsapp.com/send', app: 'whatsapp://send' }[pref('zap')];
  if (!onde) {
    const r = await perguntar({ titulo: 'Onde você usa o WhatsApp neste computador?', opcoes: [['web', 'No navegador', 'borda'], ['app', 'No programa', 'borda']] });
    if (!r) return false;
    pref('zap', r); return abrirZap(fone, texto);
  }
  const loja = foneWa(S.loja.fone), n = foneWa(fone, loja.startsWith('55') ? loja.slice(2, 4) : '');
  const url = `${onde}?${n ? `phone=${n}&` : ''}text=${encodeURIComponent(texto.toWellFormed?.() ?? texto)}`;
  url.startsWith('https:') ? window.open(url, '_blank', 'noopener') : window.open(url, '_self');
  return true;
}

// ---------- Imagem e PDF prontos antes do toque: o navegador só deixa compartilhar logo depois dele ----------
let feito = {};
function montar(h) {
  const chave = JSON.stringify([h.id, publico(h).entrada, h.calc, S.loja, dia(new Date())]); if (feito.chave === chave) return feito;
  if (feito.url) URL.revokeObjectURL(feito.url);
  const f = feito = { chave }, avisa = (k, file) => { f[k] = file; if (f !== feito) return; if (k === 'img') f.url = URL.createObjectURL(file); if (orc() === h && lerRota().passo === 'enviar') redesenhar(); };
  f.imagem = imagemDe(h); f.pdf = f.imagem.catch(() => {}).then(() => pdfDe(h));
  for (const [k, promessa] of [['img', f.imagem], ['doc', f.pdf]]) promessa.then(x => avisa(k, x), e => { console.error(e); f.chave = ''; });   // falhou: o próximo toque tenta de novo
  return f;
}

// ---------- No PC, ao lado: o que o cliente vai receber ----------
const largo = matchMedia('(min-width:1100px)'); let ladoDe = '', ladoUrl = '';
const visivel = () => { const h = largo.matches && !estragado && lerRota().id !== undefined && orc(); return h && h.calc && !(h.rasc && textoFalta(h.calc)) && total(h) > 0 ? h : null; };
const pintaLado = esperar(async () => {
  const h = visivel(), el = $('#lado'); if (!h) return;
  const chave = JSON.stringify([h.id, publico(h), S.loja]);
  if (chave !== ladoDe) {
    ladoDe = chave; let url; try { url = URL.createObjectURL(await imagemDe(h)); } catch (e) { ladoDe = ''; return console.error(e); }
    if (chave !== ladoDe) return URL.revokeObjectURL(url);   // mudou enquanto desenhava: a próxima já vem
    if (ladoUrl) URL.revokeObjectURL(ladoUrl); ladoUrl = url;
    el.innerHTML = html`<p class="apoio">O que o cliente recebe</p><img src="${url}" alt="Imagem do orçamento">` + '';
  }
  el.hidden = visivel() !== h;
}, 400);
gancho('faixa.pintou', () => { if (!visivel()) $('#lado').hidden = true; pintaLado(); });
largo.addEventListener('change', () => pintaLado());

// ---------- Mensagem deste envio ----------
// shortcut: o texto mudado só para um envio vive até fechar o app; guardar no orçamento se ele sentir falta
const mudados = new Map();   // id → { de, texto }; mudou o orçamento ou o modelo, vale o texto novo: o antigo teria o preço velho
const textoDe = h => { const de = mensagem('orcamento', publico(h)), m = mudados.get(h.id); return m && m.de === de && m.texto.trim() ? m.texto : de; };
const primeiro = h => (h.calc.cname || '').trim().split(/\s+/)[0];

// ---------- Tela ----------
const celular = () => aparelho() === 'celular';
tela('o/enviar', {
  desenha({ h }) {
    const p = publico(h), f = montar(h), nome = primeiro(h), o = pedidoDo(h), quem = celular() ? 'Mandar' : 'Baixar';
    const img = botao(f.img ? (celular() ? 'Mandar imagem' : 'Copiar imagem') : 'Montando a imagem', celular() ? 'envio.mandar' : 'envio.copiarImagem', { d: { qual: 'imagem' } });
    const pdf = botao(f.doc ? quem + ' PDF' : 'Montando o PDF', celular() ? 'envio.mandar' : 'envio.baixar', { d: { qual: 'pdf' } });
    return html`<h1>${nome ? 'Enviar para ' + nome : 'Orçamento pronto'}</h1>
      <div class="envio-previa"><button type="button" data-ac="envio.ampliar" aria-label="Ampliar a imagem">${f.url ? html`<img src="${f.url}" alt="Imagem do orçamento: ${p.peca}, ${brl(p.total)}">` : ''}</button>
      <div><p class="envio-texto">${textoDe(h)}</p>${botao('Mudar texto', 'envio.mudar', { tipo: 'texto' })}</div></div>
      <div class="envio-botoes">${img}${pdf}${celular() ? '' : botao('Copiar texto', 'envio.copiarTexto')}</div>
      ${usar('enviar.extra', h)}
      ${foneWa(S.loja.fone) ? '' : linha({ titulo: 'Ponha o seu WhatsApp no PDF', ir: 'ajustes/loja' })}
      <div class="pilha">${o ? html`${etq('Aprovado', 'certo')}${botao('Ver pedido', 'envio.pedido')}` : html`${botao('Cliente aprovou', 'envio.aprovou')}${botao('Só guardar', 'envio.guardar', { tipo: 'texto' })}`}</div>`;
  },
  botao: h => ({ rotulo: primeiro(h) ? 'Abrir conversa com ' + primeiro(h) : 'Abrir WhatsApp', ac: 'envio.abrir' })
});

// ---------- Enviar ----------
async function pode(h) {   // antes de qualquer envio
  const ruim = precoRuim(h.calc); if (ruim) { avisar(ruim); return false; }
  const n = h.calc.plates.filter(p => p.est).length;
  return !n || await perguntar({ titulo: n === 1 ? '1 placa ainda é estimada.' : `${n} placas ainda são estimadas.`, opcoes: [[true, 'Mandar assim'], [false, 'Voltar']] }) === true;
}
const guardar = h => h.rasc && mexer('', () => concluirOrc(h));
const marcar = h => mexer('Marcado como enviado.', () => { if (!concluirOrc(h)) return false; h.envEm = new Date().toISOString(); const v = publico(h).validade; h.ate = v ? v.toISOString() : ''; });   // ate: a data dita ao cliente, para o lembrete não seguir o ajuste novo
const baixou = (h, file, qual) => { baixar(file); guardar(h); avisar(qual === 'pdf' ? 'Baixei o PDF. Anexe na conversa.' : 'Baixei a imagem. Anexe na conversa.'); };

acao('envio.abrir', async () => { const h = orc(); if (await pode(h) && await abrirZap(h.calc.phone, textoDe(h))) marcar(h); });
acao('envio.mandar', async ({ qual }) => {
  const h = orc(); if (!await pode(h)) return;
  const file = await montar(h)[qual], r = await compartilhar([file], textoDe(h));
  if (r === 'foi') marcar(h); else if (r === 'sem') baixou(h, file, qual);
});
acao('envio.copiarImagem', async () => {
  const h = orc(); if (!await pode(h)) return;
  const file = await montar(h).imagem;
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]); } catch { return baixou(h, file, 'imagem'); }
  guardar(h); avisar('Imagem copiada. Na conversa, aperte Ctrl+V.');
});
acao('envio.baixar', async () => { const h = orc(); if (!await pode(h)) return; baixou(h, await montar(h).pdf, 'pdf'); });
acao('envio.copiarTexto', async () => {
  const h = orc(); if (!await pode(h)) return;
  try { await navigator.clipboard.writeText(textoDe(h)); } catch { return avisar('Não consegui copiar. Toque em Mudar texto e copie de lá.'); }
  guardar(h); avisar('Texto copiado. Na conversa, aperte Ctrl+V.');
});
acao('envio.aprovou', () => aprovar(orc()));
acao('envio.pedido', () => folhaPedido(pedidoDo(orc()).id));
acao('envio.guardar', () => { const h = orc(); if (h.rasc ? mexer('Orçamento guardado.', () => concluirOrc(h)) === false : avisar('Orçamento guardado.')) return; ir('orcamentos'); });
acao('envio.ampliar', async () => { const f = montar(orc()); await f.imagem; folha({ titulo: 'Imagem', corpo: () => html`<img class="envio-grande" src="${feito.url}" alt="Imagem do orçamento">` }); });

// ---------- Mudar texto ----------
const modelo = () => (S.loja.textos || {}).orcamento || TEXTOS.orcamento;
const pronto = () => botao('Pronto', 'app.folhaFechar', { tipo: 'cheio' });
acao('envio.mudar', () => { const h = orc(); folha({ titulo: 'Mudar texto', rodape: pronto, aoFechar: redesenhar,
  corpo: () => html`${campo({ nome: 'texto', rotulo: 'Só neste envio', tipo: 'area', valor: textoDe(h), ac: 'envio.texto' })}${botao('Mudar o texto de todos', 'envio.todos', { tipo: 'texto' })}` }); });
digitou('envio.texto', v => { const h = orc(); mudados.set(h.id, { de: mensagem('orcamento', publico(h)), texto: v }); });
acao('envio.todos', () => folha({ titulo: 'Texto de todos', rodape: pronto, aoFechar: redesenhar,
  corpo: () => html`${campo({ nome: 'modelo', rotulo: 'Texto', tipo: 'area', valor: modelo(), ac: 'envio.modelo', ajuda: 'O que está entre chaves é trocado pelo dado de cada orçamento.' })}
    ${fichas({ rotulo: 'Pôr no texto', valor: null, opcoes: ['nome', 'peca', 'total', 'prazo', 'validade'].map(k => [`{${k}}`, `{${k}}`]), ac: 'envio.ficha' })}${botao('Voltar ao texto original', 'envio.original', { tipo: 'texto' })}` }));
digitou('envio.modelo', v => { mudados.delete(orc().id); const t = S.loja.textos ||= {}; if (v.trim() && v !== TEXTOS.orcamento) t.orcamento = v; else delete t.orcamento; });
acao('envio.ficha', d => { const el = $('#folha textarea'); el.setRangeText(d.valor, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); });
acao('envio.original', () => { mudados.delete(orc().id); mexer('Texto original de volta.', () => { delete (S.loja.textos || {}).orcamento; }); });

Object.assign(window, { mensagem, TEXTOS, abrirZap });
})();
