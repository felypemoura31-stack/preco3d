// node provas/migrar.teste.js   Migração de todas as épocas: nada some, e o preço de cada orçamento continua o mesmo.
const fs = require('fs'), path = require('path'), assert = require('assert');
const FERR = path.join(__dirname, 'dados'), ler = f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), json = f => JSON.parse(fs.readFileSync(path.join(FERR, f), 'utf8'));
const A = new Function(`let S, n = 0; const cent = v => Math.round(v * 100) / 100, num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; }, uid = () => 'novo' + ++n, semAcento = s => String(s).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
${['calculo.js', 'juntar.js', 'migrar.js'].map(ler).join('\n')}
return { migrar, compute, com: (s, f) => { S = s; return f(); }, copiaParaPedido, recebido, aReceber, vl };`)();
const copia = o => JSON.parse(JSON.stringify(o)), perto = (a, b, m) => assert(Math.abs(a - b) < 0.005, `${m}: ${a} x ${b}`), soma = (a, f) => a.reduce((t, x) => t + f(x), 0);
const S0 = json('dados_exemplo.json'), esp = json('exemplo_esperado.json');

let S = A.migrar(S0);
assert(!S.viuNovidade && A.migrar(null).viuNovidade, 'o aviso da mudança é só para quem usava a versão antiga');
// nada some
for (const l of ['filaments', 'insumos', 'discounts', 'printers', 'clients', 'orders', 'cash']) for (const x of S0[l]) { const y = S[l].find(z => z.id === x.id); assert(y, l + ' perdeu ' + x.id); for (const k in x) if (!(l === 'orders' && k === 'entregue')) assert.deepStrictEqual(y[k], x[k], l + '.' + x.id + '.' + k); }
for (const h of S0.history) { const y = S.history.find(z => z.id === h.id); assert(y, 'perdeu ' + h.id); for (const k in h.r) assert.deepStrictEqual(copia(y.r[k]), h.r[k]); if (h.calc) for (const k of ['cname', 'phone', 'email', 'addr', 'dims', 'frete', 'work', 'extra', 'photos', 'printer']) if (h.calc[k] !== undefined) assert.deepStrictEqual(y.calc[k], h.calc[k]); }
// preço de cada orçamento reaberto: igual ao guardado, hoje e depois de mudar tudo
const confere = t => { for (const id in esp.reabertos) { const h = S.history.find(h => h.id === id); if (h.calc) perto(A.com(S, () => A.compute(h.calc)).total, h.r.total, t + ' ' + id); } };
confere('reaberto'); const guardado = copia(S);
Object.assign(S.settings, { margin: 7, kwh: 9, machine: 1, labor: 99, fail: 50, minPedido: 500, round: '5' }); S.filaments = []; S.insumos = []; S.discounts = []; S.printers.forEach(p => { p.watts = 999; }); confere('depois de mudar tudo'); S = guardado;
console.log('orçamentos:', S.history.map(h => `${h.id}${h.rasc ? ' (rascunho)' : ''} ${h.r.total.toFixed(2)}${h.calc && h.calc.fixado ? ' fixado' : ''}`).join(' | '));
// a calculadora aberta virou rascunho, com o mesmo total
const r = S.history.filter(h => h.rasc); assert.equal(r.length, 1); perto(A.com(S, () => A.compute(r[0].calc)).total, esp.calc, 'rascunho'); assert(!S.calc);
// salvo e ainda aberto (como o app deixa depois de "Salvar no histórico"): não duplica
const x = copia(S0); x.calc = copia(x.history[1].calc); assert.equal(A.migrar(x).history.filter(h => h.rasc).length, 0, 'duplicou');
// caixa: os mesmos números de hoje (A receber muda de propósito: passa a usar o valor combinado e a parte já paga)
perto(soma(S.orders, A.recebido) + soma(S.cash.filter(x => x.kind === 'in'), x => x.value), 753.03, 'recebido'); perto(soma(S.orders, o => A.aReceber(o)), 292.49, 'a receber'); perto(soma(S.orders, o => o.cost), 418.10, 'custo');
assert.deepEqual(S.orders.map(o => [o.id, o.entregue, o.placas.length]), [['o1', true, 1], ['o2', true, 1], ['o3', true, 1], ['o4', true, 0], ['o5', false, 1], ['o6', false, S0.history.find(h => h.id === 'h09').calc.plates.length]]);
// repetir a migração não muda nada; vazio e lixo parcial não quebram
assert.deepStrictEqual(copia(A.migrar(S)), copia(S)); const v = A.migrar(null); assert.equal(v.printers[0].name, 'Bambu Lab A1'); assert.equal(v.settings.margin, 100); A.migrar({ filaments: [], printers: [] });
// os 600 estados sorteados (todas as épocas), salvos com o resultado publicado: o preço reaberto é sempre o guardado
let fix = 0; for (const c of json('ouro.json')) { const E = copia(c.S); E.history = [{ id: 'h', date: '2026-01-01T00:00:00Z', name: 'x', r: copia(c.r), calc: { discs: [], ...copia(c.S.calc) } }]; const M = A.migrar(E), h = M.history.find(h => h.id === 'h'); perto(A.com(M, () => A.compute(h.calc)).total, c.r.total, c.formato); fix += h.calc.fixado || 0; assert.equal(M.history.length, 1, 'duplicou o rascunho'); }
console.log('600 estados migrados com o mesmo preço; totais fixados:', fix); console.log('tudo certo');
// foto embutida não é copiada para o pedido (dobraria o armazenamento), mas o id da placa liga os dois; referência é copiada
{ const f = copia(S0), h = f.history.find(h => h.id === 'h09'); h.calc.plates[0].photo = 'data:image/jpeg;base64,AAAA'; h.calc.plates[1] && (h.calc.plates[1].photo = 'f:abc'); const M = A.migrar(f), o = M.orders.find(o => o.id === 'o6'), hh = M.history.find(h => h.id === 'h09'); assert.equal(o.placas[0].foto, ''); assert.equal(o.placas[0].id, hh.calc.plates[0].id); if (h.calc.plates[1]) assert.equal(o.placas[1].foto, 'f:abc'); assert(JSON.stringify(M).length < JSON.stringify(f).length * 2.2); console.log('fotos do pedido: certo'); }
