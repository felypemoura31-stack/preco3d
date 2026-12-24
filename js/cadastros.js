/* v:20261224-100433 */
/* js/cadastros.js: filamentos, insumos, descontos, clientes e impressoras: a lista em Ajustes e a folha de cada um. */
(() => { 'use strict';
const MATERIAIS = ['PLA', 'PLA+', 'PETG', 'ABS', 'ASA', 'TPU', 'Nylon', 'Outro'], ROLOS = [1000, 500, 250];
const reais = n => n && n < 0.1 ? 'R$ ' + mostraNum(n, 4) : brl(n);   // parafuso de meio centavo não pode aparecer como R$ 0,00
const quilo = x => num(x.price) > 0 && num(x.weight) > 0 ? brl(num(x.price) / num(x.weight) * 1000) : '';
const cada = x => num(x.price) > 0 && num(x.qty) > 0 ? reais(num(x.price) / num(x.qty)) + ' cada' : '';
const semMudar = f => f.id ? 'Orçamentos já enviados não mudam.' : undefined;
const c = (f, nome, rotulo, tipo, mais) => campo({ nome, rotulo, tipo, valor: ver(f, nome), ac: 'aj.campo', ...mais });
const falta = (x, k, texto) => !(typeof x[k] === 'string' ? x[k].trim() : x[k] > 0) && [k, texto];

/* numeros: chaves gravadas como número. confere: lista de [campo, erro]. */
const DEF = {
  filaments: { um: 'Filamento', varios: 'Filamentos', novo: 'novo', o: 'o', numeros: ['price', 'weight'], padrao: { name: '', material: 'PLA', color: '', price: '', weight: 1000 },
    vazio: 'Nenhum filamento. Comece pelo rolo que você mais usa.',
    linha: x => ({ hexa: x.color, apoio: [x.material, ...usar('filamento.apoio', x)].filter(Boolean).join('. '), direita: quilo(x) + '/kg' }),
    vivo: x => quilo(x) && quilo(x) + ' o quilo',
    confere: x => { x.name = x.name.trim() || `${x.material === 'Outro' ? 'Filamento' : x.material} ${nomeCor(x.color)}`.trim(); return [falta(x, 'price', 'Falta o preço do rolo.'), falta(x, 'weight', 'Falta o peso do rolo.')]; },
    corpo: f => {
      const mat = ver(f, 'material') || 'PLA', cor = ver(f, 'color') || '', doze = CORES.slice(0, 12), outra = f.outraCor ?? (cor && !doze.some(([, h]) => h.toLowerCase() === cor.toLowerCase())), peso = num(ver(f, 'weight')), outro = f.outroPeso ?? !ROLOS.includes(peso);
      return [c(f, 'name', 'Nome', 'texto', { dica: (f.material || 'PLA') + ' Preto' }), c(f, 'price', 'Preço do rolo (R$)', 'dinheiro', { ajuda: semMudar(f) }),
        fichas({ rotulo: 'Peso', valor: outro ? 'outro' : peso, opcoes: [[1000, '1 kg'], [500, '500 g'], [250, '250 g'], ['outro', 'Outro']], ac: 'aj.peso' }), outro && c(f, 'weight', 'Peso em gramas', 'numero'),
        escolha({ nome: 'material', rotulo: 'Material', valor: mat, opcoes: [...new Set([...MATERIAIS, mat])].map(m => [m, m]), ac: 'aj.campo' }),
        html`<div class="aj-cores">${fichas({ rotulo: 'Cor', valor: outra ? 'outra' : cor.toUpperCase(), opcoes: [...doze.map(([n, h]) => [h.toUpperCase(), html`<i style="background:${h}"></i>${n}`]), ['outra', 'Outra cor']], ac: 'aj.cor' })}</div>`,
        outra && html`<label class="campo"><span>Escolha a cor</span><input type="color" name="color" value="${cor.slice(0, 7)}" data-ac="aj.campo"></label>`];
    } },
  insumos: { um: 'Insumo', varios: 'Insumos', novo: 'novo', o: 'o', numeros: ['price', 'qty'], padrao: { name: '', price: '', qty: '' },
    vazio: 'Nenhum insumo. Exemplo: 50 ímãs por R$ 10,00 viram R$ 0,20 cada.',
    linha: x => ({ apoio: usar('filamento.apoio', x).filter(Boolean).join('. '), direita: cada(x) }), vivo: cada,
    confere: x => [falta(x, 'name', 'Falta o nome.'), falta(x, 'price', 'Falta quanto você pagou.'), falta(x, 'qty', 'Falta quantos vieram.')],
    corpo: f => [c(f, 'name', 'Nome', 'texto'), c(f, 'price', 'Quanto você pagou (R$)', 'dinheiro', { ajuda: semMudar(f) }), c(f, 'qty', 'Quantos vieram', 'numero')] },
  discounts: { um: 'Desconto', varios: 'Descontos', novo: 'novo', o: 'o', numeros: ['pct'], padrao: { name: '', pct: '' },
    vazio: 'Nenhum desconto guardado. Exemplo: Pedido de 3 peças, 10%.', linha: x => ({ direita: mostraNum(x.pct) + '%' }),
    confere: x => [falta(x, 'name', 'Falta o nome.'), !(x.pct > 0 && x.pct <= 100) && ['pct', 'Digite um número entre 0 e 100.']],
    corpo: f => [c(f, 'name', 'Nome', 'texto', { dica: 'Pedido de 3 peças' }), c(f, 'pct', 'Desconto (%)', 'numero')] },
  clients: { um: 'Cliente', varios: 'Clientes', novo: 'novo', o: 'o', nome: 'cname', numeros: [], padrao: { cname: '', phone: '', email: '', addr: '' },
    vazio: 'Os clientes entram aqui sozinhos, pelo nome no orçamento.', linha: x => ({ apoio: x.phone }),
    confere: x => [falta(x, 'cname', 'Falta o nome.')],
    corpo: f => [c(f, 'cname', 'Nome', 'nome'), c(f, 'phone', 'Telefone', 'fone'), c(f, 'email', 'E-mail', 'email'), c(f, 'addr', 'Endereço', 'texto')] },
  printers: { um: 'Impressora', varios: 'Impressoras', novo: 'nova', o: 'a', numeros: ['watts'], padrao: { name: '', watts: '' },
    vazio: '', linha: x => ({ direita: mostraNum(x.watts) + ' watts' }),
    confere: x => [falta(x, 'name', 'Falta o nome.'), falta(x, 'watts', 'Falta o consumo.')],
    corpo: f => [c(f, 'name', 'Nome', 'nome'), c(f, 'watts', 'Consumo (watts)', 'numero', { ajuda: 'Média durante a impressão.' }),
      (ver(f, 'modelos') || []).map(m => linha({ titulo: `Reconhecida nos arquivos como ${m}`, direita: botao('Esquecer', 'aj.esquecer', { tipo: 'texto', d: { modelo: m } }) }))] }
};
const nomeDe = (l, x) => x[DEF[l].nome || 'name'];

// ---------- As listas ----------
const busca = {};
for (const [l, D] of Object.entries(DEF)) tela('ajustes/' + l, { titulo: D.varios,
  desenha() {
    const um = x => linha({ titulo: nomeDe(l, x), ...D.linha(x), ac: 'aj.abrir', d: { lista: l, id: x.id } });
    if (!S[l].length) return vazio(D.vazio);
    if (S[l].length <= 8) return S[l].map(um);
    const txt = (busca[l] || '').trim(), q = semAcento(txt), vale = S[l].filter(x => semAcento([nomeDe(l, x), x.material, x.phone].join(' ')).includes(q));
    return [campo({ nome: 'busca', rotulo: 'Buscar', valor: busca[l], ac: 'aj.busca', d: { lista: l } }), vale.length ? aosPoucos(vale, um) : vazio(`Nada com “${txt}”.`, botao('Limpar busca', 'aj.limpar', { d: { lista: l } }))];
  },
  pe: () => botao(`+ ${D.um} ${D.novo}`, 'aj.novo', { tipo: 'cheio', d: { lista: l } }) });
digitou('aj.busca', (v, d) => { busca[d.lista] = v; redesenhar(); });
acao('aj.limpar', d => { busca[d.lista] = ''; redesenhar(); });
acao('aj.novo', d => { abrirCadastro(d.lista); });   // sem devolver a promessa: ela só acaba quando a folha fecha
acao('aj.abrir', d => { abrirCadastro(d.lista, d.id); });

// ---------- A folha ----------
/* f.novo guarda só o que ele mudou aqui: "Comprei", dentro da mesma folha, pode mudar o registro enquanto ela está aberta. */
const registro = f => S[f.lista].find(x => x.id === f.id), inteiro = f => ({ ...f.base, ...registro(f), ...f.novo }), ver = (f, k) => inteiro(f)[k];
const aberta = () => PILHA.at(-1);
function abrirCadastro(lista, id = null, dados = {}) {
  const D = DEF[lista];
  return new Promise(ok => {
    const f = { lista, id, base: { ...D.padrao, ...(id ? {} : dados) }, novo: {}, fim: null,
      titulo: () => f.id ? `Editar ${D.um.toLowerCase()}` : `${D.um} ${D.novo}`,
      corpo: () => [D.corpo(f), D.vivo && html`<p class="aj-vivo" id="aj-vivo" aria-live="polite">${D.vivo(inteiro(f))}</p>`, registro(f) && usar('cadastro.extra', lista, registro(f)),
        registro(f) && !(lista === 'printers' && S.printers.length < 2) && html`<div class="pilha">${botao('Apagar', 'aj.apagar', { tipo: 'perigo' })}</div>`],
      rodape: () => botao('Guardar', 'aj.guardar', { tipo: 'cheio' }), aoFechar: () => ok(f.fim) };
    folha(f);
  });
}
digitou('aj.campo', (v, d, el) => { const f = aberta(), D = DEF[f.lista]; f.novo[el.name] = v; if (D.vivo) $('#aj-vivo').textContent = D.vivo(inteiro(f)); });
acao('aj.cor', d => { const f = aberta(); f.outraCor = d.valor === 'outra'; f.novo.color = f.outraCor ? ver(f, 'color') || '#8A8D8F' : d.valor; redesenhar(); });
acao('aj.peso', d => { const f = aberta(); f.outroPeso = d.valor === 'outro'; f.novo.weight = f.outroPeso ? '' : +d.valor; redesenhar(); if (f.outroPeso) $('[name=weight]', $('#folha')).focus(); });
acao('aj.esquecer', d => { const f = aberta(); f.novo.modelos = ver(f, 'modelos').filter(m => m !== d.modelo); redesenhar(); });
acao('aj.guardar', () => {
  const f = aberta(), l = f.lista, D = DEF[l], x = inteiro(f); let id = f.id || uid();
  for (const k of D.numeros) x[k] = num(x[k]);
  const erros = D.confere(x).filter(Boolean);
  for (const [k, texto] of erros) erroNo(k, texto);
  if (erros.length) return $(`[name=${erros[0][0]}]`, $('#folha'))?.focus();
  x[D.nome || 'name'] = nomeDe(l, x).trim();
  mexer(PILHA.length > 1 || orc() ? '' : `${D.um} guardad${D.o}.`, () => {   // no meio do orçamento o item já aparece na tela: o aviso só cobriria os botões
   
    const igual = l === 'clients' && S.clients.find(y => y.id !== id && semAcento(y.cname.trim()) === semAcento(x.cname));
    if (igual) {   // mesmo nome: junta no que já existe; campo vazio não apaga o que estava lá
      const antigo = registro(f); if (antigo) S.clients = S.clients.filter(y => y !== antigo);
      for (const k in x) if (k !== 'id' && (x[k] || !(k in igual))) igual[k] = x[k];
      id = igual.id;
    } else if (registro(f)) Object.assign(registro(f), x); else S[l].push({ ...x, id });
    if (l === 'clients') S.clients.sort((a, b) => a.cname.localeCompare(b.cname, 'pt-BR'));
  });
  f.fim = id; fecharFolha();
});
acao('aj.apagar', () => {
  const { lista: l, id } = aberta(), D = DEF[l]; fecharFolha();
  mexer(`${D.um} apagad${D.o}.`, () => {
    const x = S[l].find(y => y.id === id);
    if (LISTAS_PRECO.includes(l)) for (const { rasc, calc } of S.history)   // rascunho que já usa continua com o preço dele
      if (rasc && calc) prender(calc, l, x);
    S[l] = S[l].filter(y => y.id !== id);
  });
});
Object.assign(window, { abrirCadastro });
})();
