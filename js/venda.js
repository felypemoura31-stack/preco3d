/* v:20261224-090526 */
/* js/venda.js: ESQUELETO da base. Dono: tarefa 08, que substitui o arquivo inteiro. */
(() => { 'use strict';
const emObra = () => { avisar('Em construção'); };
tela('ajustes/pix', { titulo: 'Seu Pix', desenha: () => vazio('Em construção.') });
Object.assign(window, { chavePix: () => null, pixCode: () => '', pixLer: () => null, qrMatriz: () => [], qrFaixas: () => [] });
})();
