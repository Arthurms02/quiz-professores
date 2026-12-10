# API REST

As rotas de salas e questões exigem autenticação do professor com `Authorization: Bearer <token>`. O login não exige token. As respostas de erro do FastAPI usam o campo `detail`.

## Autenticação

### `POST /auth/login`

Corpo:

```json
{"username":"admin","password":"1234"}
```

Resposta `200`:

```json
{"token":"<token-de-sessao>","token_type":"bearer"}
```

Credenciais inválidas retornam `401`.

## Salas

### `POST /rooms`

Cria uma sala no estado `lobby`. Resposta `201`:

```json
{"code":"C9PWYE","phase":"lobby","question_count":0,"player_count":0}
```

### `GET /rooms/{room_code}`

Retorna o resumo da sala. Código inexistente retorna `404`.

## Questões

### Modelo de escrita

```json
{
  "enunciado":"Leia o texto de apoio.\n\n**Qual é a conclusão correta?**",
  "opcoes":["Alternativa A","Alternativa B","Alternativa C","Alternativa D","Alternativa E"],
  "indice_correto":4,
  "tempo_limite":90
}
```

O índice começa em zero (`0` = A; `4` = E). São aceitas quatro ou cinco alternativas, enunciado de até 20.000 caracteres, opções de até 5.000 caracteres e tempo de 1 a 3.600 segundos. Ao ler questão já cadastrada, a resposta inclui o campo `id` UUID. As alterações ficam disponíveis somente enquanto a sala está em `lobby`.

### Endpoints

| Método e rota | Resultado |
| --- | --- |
| `POST /rooms/{room_code}/questions` | Cadastra questão; `201` |
| `GET /rooms/{room_code}/questions` | Lista questões |
| `PUT /rooms/{room_code}/questions/{question_id}` | Substitui os dados da questão; `200` |
| `DELETE /rooms/{room_code}/questions/{question_id}` | Exclui questão; `204` |
| `POST /rooms/{room_code}/questions/import-pdf` | Extrai rascunhos do PDF; `200` |

Sala inexistente retorna `404`. Sala fora do lobby retorna `409` nas operações de escrita. Payload inválido retorna `422`.

## Importação de PDF

Envie `multipart/form-data` usando o campo `file`:

```powershell
curl.exe -X POST "http://127.0.0.1:8000/rooms/C9PWYE/questions/import-pdf" `
  -H "Authorization: Bearer <token>" `
  -F "file=@questoes.pdf"
```

A resposta contém `pages`, avisos gerais e `questions[]`. Cada rascunho inclui número/página de origem, enunciado, opções, possível `indice_correto`, tempo sugerido e avisos. O endpoint **não** grava as questões. O frontend mostra os rascunhos ao professor, que os revisa e cadastra individualmente com `POST /rooms/{room_code}/questions`.

Limites: PDF de até 10 MB e 80 páginas. Arquivo inválido retorna `415`; arquivo protegido, sem texto selecionável ou sem questões reconhecidas retorna `422`; tamanho acima do limite retorna `413`. A importação depende de texto extraível pelo `pypdf`. PDFs digitalizados precisam de OCR prévio.
