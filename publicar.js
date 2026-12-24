// node publicar.js   Ferramenta: carimba a versão nova em tudo e roda as provas. Rode sempre antes de publicar. Não é usado pelo site.
const fs = require('fs'), path = require('path'), assert = require('assert'), { execFileSync } = require('child_process');
const em = f => path.join(__dirname, f), ler = f => fs.readFileSync(em(f), 'utf8');
for (const f of fs.readdirSync(em('provas')).filter(f => f.endsWith('.teste.js'))) { execFileSync(process.execPath, [em('provas/' + f)], { stdio: ['ignore', 'ignore', 'inherit'] }); console.log('ok', f); }

let index = ler('index.html');
const arquivos = [...index.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)\?v=/g)].map(m => m[1]);
const noDisco = ['css', 'js'].flatMap(p => fs.readdirSync(em(p)).map(f => p + '/' + f));
assert.deepEqual([...arquivos].sort(), noDisco.sort(), 'index.html não liga exatamente os arquivos de js/ e css/');
for (const f of ['index.html', ...arquivos]) {
  assert(!/(?:src|href)="(?:https?:)?\/\/|@import|url\(["']?(?:https?:)?\/\/|fetch\(["'`]https?:|importScripts/.test(ler(f)), f + ' busca algo em outro site');
  assert(f === 'index.html' || /^\/\* v:\S+ \*\//.test(ler(f)), f + ': a primeira linha tem de ser /* v:0 */');
}

const V = new Date().toLocaleString('sv').replace(/[-:]/g, '').replace(' ', '-');   // 20261224-101530
for (const f of arquivos) fs.writeFileSync(em(f), ler(f).replace(/^\/\* v:\S+ \*\//, `/* v:${V} */`));
index = index.replace(/\?v=[^"]*"/g, `?v=${V}"`); fs.writeFileSync(em('index.html'), index);
fs.writeFileSync(em('sw.js'), ler('sw.js').replace(/^const VERSAO = .*$/m, `const VERSAO = '${V}';`)
  .replace(/^const COM_VERSAO = \[[^\]]*\]/m, `const COM_VERSAO = ${JSON.stringify(['index.html', ...arquivos])}`));

// relê do disco e confere, como o celular vai conferir
const sw = ler('sw.js'), lista = JSON.parse(sw.match(/^const COM_VERSAO = (\[[^\]]*\])/m)[1]);
assert.deepEqual(lista, ['index.html', ...arquivos]); assert(sw.includes(`'${V}'`));
for (const f of lista) assert(ler(f).includes(V), f + ' ficou sem a versão');
for (const f of ['manifest.webmanifest', 'icon.svg', 'logo.png']) assert(fs.existsSync(em(f)), 'falta ' + f);
console.log('Versão', V, 'pronta:', lista.length, 'arquivos.');
