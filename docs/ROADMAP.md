# Plano de evolução

Revisto em dezembro de 2026, conferindo cada item no código.

## Feito

| Item do plano antigo | Como ficou |
| --- | --- |
| Tempo de prova controlado pelo servidor | Tempo por prova, com tempo extra por aluno |
| Backup e restauração pela interface | Arquivo único `.atlas`, com anexos, restauração total ou de turmas e provas escolhidas. Senha das cópias |
| Banco de questões | Busca, conteúdo e reaproveitamento entre provas |
| Relatórios por questão e por habilidade | Aba Resultados e aba Descritores |
| Embaralhar questões e alternativas | Por aluno, igual em cada aparelho |
| Cartões de acesso com QR por aluno | Impressos pela aba Prova |
| Exportar XLSX e planilha Google | XLSX nativo e envio das notas para a planilha |
| HTTPS local e auditoria | Modos `http`, `auto` e `https`; histórico de ações em Backup e privacidade |
| Padrões das provas novas | Tempo, embaralhar, gabarito após o envio e som de entrega |
| Novo código de acesso | Reiniciar prova, em Configurações › Dados |
| Limpeza com prévia, cópia e confirmação | Configurações › Dados |

O backup em ZIP foi descartado: o `.atlas` já leva os anexos e é conferido antes de restaurar.

## Falta, e depende da escola

- [ ] Prova completa com a turma em Chromebooks gerenciados, com queda de Wi‑Fi no meio.
- [ ] Modos `https` e `auto` nesses Chromebooks (diagnóstico em `/diag/https`).
- [ ] Envio das notas para uma planilha Google de verdade.
- [ ] Leitor de tela na prova do aluno (TalkBack ou ChromeVox).

## Próximas funções

Ideias, ainda sem data:

- [ ] Versões A, B, C e D da prova impressa, com o gabarito de cada uma e correção pela câmera.
- [ ] Montar a prova a partir do Banco, por habilidade, dificuldade e quantidade.
- [ ] Análise das questões: quais separam quem aprendeu de quem chutou.
- [ ] Quiz ao vivo no projetor.
- [ ] Mais questões prontas, além de Química da 2ª série e do ENEM 2023.
