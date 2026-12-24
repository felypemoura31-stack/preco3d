// node calculo.teste.js [caminho de outro calculo.js]   Prova o cálculo novo contra o publicado e imprime os exemplos do PLANO.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const FERR = path.join(__dirname, 'dados'), alvo = process.argv[2] || path.join(__dirname, '../js/calculo.js');
const cx = vm.createContext({ structuredClone, console });
vm.runInContext(`var S; const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; }, cent = v => Math.round(v * 100) / 100, uid = () => Math.random().toString(36).slice(2);
${fs.readFileSync(alvo, 'utf8')}
var API = { compute, normPlates, baseDoResultado, fotoPrecos, soltar, totalDeHoje, congelado, lucroPara, precosCliente, faltas, textoFalta, dIds };`, cx);
const PADRAO = { kwh: 1.17, machine: 3.47, labor: 0, fail: 5, maint: 15, finish: 10, density: 1.24, infill: 15, margin: 100, fee: 0 };   // o load() completa o que faltar
const A = cx.API, com = (S, f) => { S.settings = { ...PADRAO, ...S.settings }; cx.S = S; return f(); }, copia = o => JSON.parse(JSON.stringify(o));
const perto = (a, b, t = 1e-9) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= t * Math.max(1, Math.abs(a)) : a === b;
function confere(velho, novo, onde) {   // todo campo que existia continua existindo, com o mesmo valor
  if (velho === null || typeof velho !== 'object') return assert(perto(velho, novo), `${onde}: era ${velho}, deu ${novo}`);
  for (const k in velho) confere(velho[k], (novo || {})[k], onde + '.' + k);
}
// 1. os 600 casos publicados
const ouro = JSON.parse(fs.readFileSync(path.join(FERR, 'ouro.json'), 'utf8'));
const rascunho = () => { const c = cx.S.calc = { discs: [], ins: [], ...cx.S.calc }; A.normPlates(c); return c; };   // como o load() publicado fazia (nele um "disc" solto no rascunho se perdia)
ouro.forEach((x, i) => com(copia(x.S), () => { const c = rascunho(); confere(x.r, copia(A.compute(c)), 'caso ' + i + ' ' + x.formato); }));
console.log('ouro.json:', ouro.length, 'casos iguais');
// 2. congelar: com todos os preços mudados ou apagados, o total é o mesmo; e a base tirada do resultado também
let n = 0; const S2 = { settings: { kwh: 9, machine: 9, labor: 99, fail: 50, maint: 50, finish: 50, density: 1, infill: 1, margin: 7, fee: 33, minPedido: 500, round: '5' }, printers: [], filaments: [], insumos: [], discounts: [] };
ouro.forEach(x => com(copia(x.S), () => {
  const c = rascunho(), t = A.compute(c).total, f = copia({ ...c, base: A.fotoPrecos(c) });
  const h = { date: '2026-01-01T00:00:00Z', calc: copia(c), r: x.r }, b = copia({ ...c, base: A.baseDoResultado(h) });
  cx.S = copia(S2); assert(perto(A.compute(f).total, t, 1e-9)); assert(Math.abs(A.compute(b).total - (x.r.total ?? x.r.price)) < 0.005, 'base do resultado'); n++;
}));
console.log('congelados:', n, 'iguais com tudo mudado');
// 3. exemplos do PLANO
const S = { settings: { kwh: 1.17, machine: 3.47, labor: 0, fail: 5, maint: 15, finish: 10, density: 1.24, infill: 15, margin: 100, fee: 0 }, printers: [{ id: 'a1', name: 'A1', watts: 120 }, { id: 'en', name: 'Ender', watts: 180 }],
  filaments: [{ id: 'pla', name: 'PLA Preto', material: 'PLA', color: '#111111', price: 120, weight: 1000 }], insumos: [{ id: 'arg', name: 'Argola', price: 30, qty: 100 }, { id: 'cx', name: 'Caixa', price: 20, qty: 10 }], discounts: [{ id: 'd10', name: 'Dez', pct: 10 }] };
const P = (h, m, g, o = {}) => ({ name: '', h: String(h), m: String(m), lines: [{ fil: 'pla', g: String(g) }], ...o });
const sup = (o = {}) => ({ printer: 'a1', qty: 1, plates: [P(5, 0, 100)], ...o }), R = (c, s = {}) => com({ ...copia(S), settings: { ...S.settings, ...s } }, () => A.compute(c));
const v = x => Math.round(x * 100) / 100, linha = (t, ...x) => console.log(' ', t.padEnd(46), ...x.map(y => typeof y === 'number' ? v(y).toFixed(2) : y));
let r = R(sup()); linha('suporte 100 g, 5 h: custo, preço', r.cost, r.total); assert.deepStrictEqual([v(r.cost), v(r.total)], [33.65, 67.3]);
r = R({ printer: 'a1', qty: 12, plates: [P(3, 36, 96, { rende: '12' })], ins: [{ id: 'arg', q: '1' }] }); linha('12 chaveiros numa placa: cada, total', r.unit, r.total); assert.deepStrictEqual([v(r.unit), v(r.total)], [5.26, 63.15]);
r = R({ printer: 'a1', qty: 12, plates: [P(3, 36, 96)], ins: [{ id: 'arg', q: '1' }] }); linha('  como o app publicado cobra hoje', r.total); assert.strictEqual(v(r.total), 678.56);
r = R(sup({ qty: 4, work: '15', workPp: '60' }), { labor: 30 }); linha('4 suportes, 15 min cada + 60 uma vez: cada, total', r.unit, r.total); assert.deepStrictEqual([v(r.unit), v(r.total)], [97.3, 389.22]);
const um = R(sup({ qty: 10 })).total, ped = R(sup({ qty: 10, ins: [{ id: 'cx', q: '1', pp: true }] })).total, pec = R(sup({ qty: 10, ins: [{ id: 'cx', q: '1' }] })).total; linha('caixa de 2,00 em 10 peças: por pedido, por peça', ped - um, pec - um); assert.deepStrictEqual([v(ped - um), v(pec - um)], [4, 40]);
r = R(sup({ qty: 10, extraPp: '20' })); linha('20,00 uma vez em 10 peças: soma no total', r.total - um); assert.strictEqual(v(r.total - um), 40);
r = R(sup({ target: '50', frete: '20' })); linha('fechado em 50 com frete 20: sobra, empata em', r.sobra, r.piso); assert.deepStrictEqual([v(r.sobra), v(r.piso)], [-3.65, 53.65]);
for (const [q, e] of [['0.9', 67.9], ['4.9', 69.9], ['5', 70]]) { r = R(sup({ round: q })); linha('arredondar ' + q, r.total); assert.strictEqual(v(r.total), e); }
r = R(sup({ round: '5', discs: ['d10'] })); linha('arredondar com desconto de 10%: preço, unitário, desc', r.total, r.gross, r.discount); assert.strictEqual(v(r.total), 60.9);
const cha = { printer: 'a1', qty: 1, plates: [P(0, 30, 8)] }; r = R(cha, { minPedido: 25 }); linha('chaveiro com mínimo de 25', R(cha).total, r.total, String(r.noMinimo)); assert.strictEqual(v(r.total), 25);
r = R(sup({ pressa: '30' })); linha('pressa de 30%', r.total); assert.strictEqual(v(r.total), 87.5);
const lp = com(copia(S), () => A.lucroPara(sup(), 75)); linha('lucro que dá 75,00', lp, R(sup({ margin: String(lp) })).total); assert.strictEqual(v(lp), 122.87);
r = R({ printer: 'a1', qty: 1, plates: [P(10, 0, 100)] }, { falhaTudo: true }); linha('peça de 10 h com a perda inteira', R({ printer: 'a1', qty: 1, plates: [P(10, 0, 100)] }).total, r.total); assert.strictEqual(v(r.total), 107.27);
r = R(sup({ plates: [P(5, 0, 100, { imp: 'en' })] })); linha('mesma placa na Ender (180 W)', r.total, r.printerName); assert.strictEqual(v(r.total), 68.01);
// 4. preços por placa do cliente: fecham no centavo com o preço da peça, com e sem extras
let pior = 0; ouro.forEach(x => com(copia(x.S), () => { const c = rascunho(), q = A.compute(c), p = A.precosCliente(q); assert.strictEqual(v(p.reduce((a, b) => a + b, 0)), v(q.target ? q.unit : q.gross)); }));
const tres = { printer: 'a1', qty: 1, plates: [P(3, 10, 41, { name: 'Base' }), P(2, 5, 28.4, { name: 'Braço' }), P(1, 40, 19.6, { name: 'Garra' })], ins: [{ id: 'arg', q: '8' }], work: '20' }; r = R(tres, { labor: 30 }); linha('3 placas com insumo e mão de obra', r.plates.map(p => v(p.price)).join(' + ') + ' + resto ' + v(r.restPrice), '-> cliente vê ' + A.precosCliente(r).join(' + '), '= ' + v(r.gross));
// 5. o que falta
com(copia(S), () => { const f = c => A.faltas(c).map(x => x.n + x.tipo).join(); assert.strictEqual(f(sup()), ''); assert.strictEqual(f({ plates: [P('', '', '')] }), '0tempo,0gramas'); assert.strictEqual(f({ plates: [P(1, 0, 5, { lines: [{ fil: 'sumiu', g: '9' }] })] }), '0filamento'); assert.strictEqual(f({ plates: [P('', '', 5, { sem: { tempo: 1 } })] }), ''); assert.strictEqual(f({ plates: [P(1, 0, 5, { modelo: 'C12' })] }), '0impressora');
  assert.strictEqual(A.textoFalta({ plates: [P(1, 0, 5), P('', '', 5, { name: 'Tampa' })] }), 'Falta o tempo da Tampa'); });
// 6. soltar: segue os preços de hoje, mas não perde o que foi apagado do cadastro
com(copia(S), () => { const c = sup(); c.base = A.fotoPrecos(c); cx.S.settings.margin = 50; assert.strictEqual(v(A.compute(c).total), 67.3); assert.strictEqual(v(A.totalDeHoje(c)), 50.48); cx.S.filaments = []; A.soltar(c); assert(!A.congelado(c)); assert.strictEqual(v(A.compute(c).total), 50.48); });
console.log('tudo certo');
