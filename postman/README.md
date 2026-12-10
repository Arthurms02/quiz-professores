# Collections e runners do Postman

## Importar no Postman

1. Inicie a API com `.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload` a partir da raiz do projeto.
2. Importe `quiz-preparar.postman_collection.json`, `quiz-crud.postman_collection.json`, `quiz-validacoes.postman_collection.json` e `quiz-local.postman_environment.json` no Postman. `quiz.postman_collection.json` também reúne os três fluxos em uma só collection.
3. Selecione o ambiente **Quiz local**. Ajuste `baseUrl`, `adminUsername` e `adminPassword` se necessário.
4. Execute cada collection inteira pelo **Run collection**. No arquivo consolidado, execute uma pasta por vez. Cada fluxo cria sua própria sala:

| Pasta | Fluxo verificado |
| --- | --- |
| `01 - Preparar jogo` | Login, criação de sala, duas questões e consultas |
| `02 - CRUD de questoes` | Criação, edição para cinco alternativas, exclusão e confirmação da lista vazia |
| `03 - Validacoes REST` | Login inválido, rota protegida, payload inválido e sala ausente |

Os scripts de teste validam os status e os dados principais. `token`, `roomCode`, `questionId1` e `questionId2` são capturados como variáveis da collection. Após executar o fluxo de preparação, eles ficam disponíveis para testar o jogo manualmente. Os arquivos separados são gerados a partir da collection consolidada por `python postman/split_collections.py`.

## Executar os runners REST no terminal

Requer Node.js. O script usa `npx` para executar o Newman:

```powershell
.\postman\run_rest.ps1
```

Para escolher um fluxo ou outra porta:

```powershell
.\postman\run_rest.ps1 -Flow prepare -BaseUrl http://127.0.0.1:8765
```

`-Flow` aceita `prepare`, `crud`, `validation` e `all`. Se o PowerShell bloquear scripts locais, execute com `powershell -ExecutionPolicy Bypass -File .\postman\run_rest.ps1`.

## Testar WebSocket no Postman

O Collection Runner e o Newman executam as requisições REST; eles não mantêm conexões WebSocket para a partida. No Postman, abra duas novas requisições **WebSocket** e salve-as na collection de preparação para usar `{{roomCode}}` e `{{token}}`. Você também pode copiar os valores das variáveis para as URLs:

```text
ws://127.0.0.1:8000/ws/{{roomCode}}/teacher/{{token}}
ws://127.0.0.1:8000/ws/{{roomCode}}/player/Ana
```

Ao conectar o aluno, guarde `player_id` do evento `player_joined`. Envie, nesta ordem:

```json
{"event":"start_game"}
```

Professor: recebe `question_started`. Aluno: recebe `question_started` sem `indice_correto`; copie o `question.id` recebido e envie:

```json
{"event":"submit_answer","question_id":"<question.id>","indice_opcao":2}
```

Depois, no socket do professor:

```json
{"event":"next_question"}
```

O servidor envia `question_results`, `leaderboard` e a próxima `question_started`. Após a última questão, envia `game_over`. Para reconectar o aluno, use `ws://127.0.0.1:8000/ws/{{roomCode}}/player/Ana?player_id=<player_id>`.

## Runner automático WebSocket

O runner Python cobre os fluxos que o Collection Runner não consegue executar. Usa a dependência `websockets`, já instalada por `uvicorn[standard]`:

```powershell
.\.venv\Scripts\python.exe postman\run_game.py
```

Ele cria suas próprias salas e testa partida com duas questões e ranking, tempo limite com resposta tardia, e reconexão durante a questão. Para uma porta ou fluxo específico:

```powershell
.\.venv\Scripts\python.exe postman\run_game.py --base-url http://127.0.0.1:8765 --flow reconnect
```

`--flow` aceita `full`, `timeout`, `reconnect` e `all`.
