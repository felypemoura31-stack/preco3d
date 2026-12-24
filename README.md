# Preço 3D

App web (PWA) para calcular o preço de peças impressas em 3D. Funciona no celular, tablet e PC, instala na tela inicial e roda offline.

## Como calcula

- **Material** = gramas usadas × (preço do rolo ÷ peso do rolo)
- **Energia** = (watts ÷ 1000) × horas × preço do kWh
- **Desgaste da máquina** e **mão de obra** = valor por hora × tempo
- **Margem de falhas** (%) sobre material + energia
- **Lucro** (%) sobre o custo total
- **Taxa/imposto** (%) descontada do preço final

## Publicar uma mudança

1. Depois de mudar qualquer arquivo, rode `node publicar.js`. Ele roda as provas do cálculo e carimba a versão nova. **Sem isso, quem já usa o app não recebe a mudança.**
2. Envie para a branch `main` pelos nomes dos arquivos (nunca `git add -A`: há pastas de outros projetos aqui). O `sw.js` tem de ir junto.
3. O GitHub Pages publica sozinho em alguns minutos.

## Instalar no celular

- **Android (Chrome):** menu ⋮ → *Instalar app*.
- **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*.

## Dados

Ficam só no navegador de cada aparelho. Para levar de um aparelho a outro, ou guardar uma cópia: **Ajustes → PC e celular** e **Ajustes → Cópia de segurança**.
