# Dados oficiais do ENEM

Dados extraídos das publicações oficiais do INEP/MEC
([provas e gabaritos](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos);
arquivos em `https://download.inep.gov.br/enem/provas_e_gabaritos/`). Nenhuma questão foi escrita à mão.
O Atlas não é afiliado ao INEP/MEC.

| Arquivo | Conteúdo |
| --- | --- |
| `gabaritos.json` | Gabaritos de 2020 a 2025, aplicação regular impressa, os 8 cadernos de cada ano (4 por dia). Uma letra por questão; `*` = anulada; questões 1–5 do 1º dia com inglês e espanhol. |
| `redacao.json` | Tema oficial da redação de 2020 a 2025, lido da proposta no caderno do 1º dia (2021 por OCR, porque o PDF não tem texto legível). |
| `provas/2023-1-1.json`, `provas/2023-2-7.json` | ENEM 2023, caderno azul dos dois dias: enunciados, alternativas e página de origem. |
| `figuras/` | Figuras, gráficos, tabelas e linhas com fórmulas recortados das páginas oficiais (WebP). |

O Atlas carrega estes arquivos num banco próprio (`enem.sqlite`, na pasta de dados) na primeira vez que abre e
sempre que eles mudam. Os demais anos e cadernos **não vêm prontos**: para incluí-los, baixe os PDFs no INEP e
gere os arquivos com os scripts de `scripts/enem/` (precisam de `pdftoppm`, `convert` e `cwebp`; OCR com
`tesseract-ocr-por`):

```bash
node scripts/enem/build-gabaritos.mjs <pasta com os PDFs AAAA_GB_impresso_*.pdf>
node scripts/enem/build-redacao.mjs <pasta com os PDFs AAAA_PV_impresso_D1_CD1.pdf>
node scripts/enem/extract-prova.mjs <AAAA_PV_impresso_D1_CD1.pdf> AAAA 1 1 azul lib/enem-data
```

Confira cada prova nova lado a lado com o PDF antes de publicar: a extração cobre texto em uma ou duas colunas,
índices e expoentes (H₂O, mol⁻¹), letras gregas, figuras, tabelas, frações e raízes (recortadas como imagem),
mas um layout novo pode exigir ajuste.
