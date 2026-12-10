# Questões longas e importação de PDF

## Editor de questões

No painel do professor, o editor permite criar e editar questões antes do início da partida. O enunciado aceita até 20.000 caracteres; cada opção aceita até 5.000. Escolha quatro ou cinco alternativas, marque a correta e defina o tempo em segundos.

O enunciado e as alternativas podem usar Markdown, incluindo parágrafos, negrito, itálico, listas, tabelas e imagens por URL. A prévia do editor ajuda a conferir a formatação. O frontend renderiza Markdown sem permitir HTML arbitrário embutido.

## Formato de PDF reconhecido

O importador procura questões numeradas, um enunciado seguido de marcadores A, B, C, D e, opcionalmente, E, além de um gabarito identificável. Exemplo:

```text
QUESTÃO 1
Texto de apoio e pergunta...
A) Alternativa um
B) Alternativa dois
C) Alternativa três
D) Alternativa quatro
E) Alternativa cinco

GABARITO
1 - E
```

Os marcadores também podem aparecer sem pontuação, por exemplo `A  Alternativa um`. O extrator mantém a indicação de página e número original da questão, normaliza quebras de linha e tenta associar o gabarito. O tempo padrão do rascunho importado é 90 segundos.

## Revisão antes de salvar

O importador devolve rascunhos; ele não adiciona questões à sala. O professor revisa cada item, corrige enunciado e opções, escolhe quatro ou cinco alternativas, confirma ou marca o gabarito e ajusta o tempo. Pode salvar ou pular cada rascunho. Depois de salvo, o item aparece na lista e ainda pode ser editado até a partida começar.

Quando o gabarito não é reconhecido, o rascunho fica sem alternativa correta e exige seleção manual. Avisos identificam blocos ignorados, páginas sem texto e conteúdo truncado pelos limites dos campos.

## Limitações

- O arquivo precisa ser PDF válido, ter até 10 MB e até 80 páginas.
- O parser depende de texto selecionável; não executa OCR.
- Imagens, fotografias, gráficos, diagramas e fórmulas desenhadas não viram campos estruturados automaticamente.
- O formato do documento pode não permitir separar todos os enunciados e alternativas; confira cada rascunho antes de salvar.
- Uma questão exige pelo menos um enunciado e quatro alternativas reconhecidas.
