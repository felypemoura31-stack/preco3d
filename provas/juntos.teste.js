// node provas/juntos.teste.js   Os três arquivos carregados como scripts clássicos, na ordem do index, com S declarado por dados.js.
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const util = `const uid = () => Math.random().toString(36).slice(2), num = v => parseFloat(String(v ?? '').replace(',', '.')) || 0, cent = v => Math.round(v * 100) / 100, semAcento = s => String(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();`;
const dados = fs.readFileSync(path.join(__dirname, 'dados/dados_exemplo.json'), 'utf8');
const roda = fim => { const c = vm.createContext({ structuredClone, texto: dados, console }); vm.runInContext(util, c); for (const f of ['calculo.js', 'juntar.js', 'migrar.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), c, { filename: f }); return vm.runInContext(fim, c); };
assert.throws(() => roda('let S = migrar(JSON.parse(texto));'), e => e.name === 'ReferenceError', 'let S = migrar(…) não pode funcionar');
assert.equal(roda('let S; S = migrar(JSON.parse(texto)); S.history.length + " " + S.v + " " + (compute(S.history.find(h => h.calc).calc).total > 0)'), roda('let S; S = migrar(JSON.parse(texto)); S.history.length + " 2 true"'));
console.log('tudo certo: declare "let S;" e só depois "S = migrar(…)"');
