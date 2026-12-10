# Quiz em tempo real

> **Quiz da Prof.ª Sinthia dias** — plataforma gamificada de revisão para professores e alunos.

Documentação do projeto: [índice em `docs/`](docs/README.md).

Backend FastAPI de quiz para sala de aula. Salas, questões, sessões e pontuações ficam apenas na memória do processo.

## Executar

Requer Python 3.10 ou superior. Na pasta do projeto:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

A API fica em `http://127.0.0.1:8000` e a documentação interativa em `/docs`. Use um único processo Uvicorn, sem `--workers`, pois cada processo teria salas e sessões independentes. Reiniciar o servidor apaga todos os dados.

Credenciais padrão de desenvolvimento: `admin` / `1234`. Configure `ADMIN_USERNAME` e `ADMIN_PASSWORD` no ambiente antes de iniciar o servidor para substituí-las.

## REST do professor

1. `POST /auth/login` com `{"username":"admin","password":"1234"}` retorna `{"token":"...","token_type":"bearer"}`.
2. Envie `Authorization: Bearer <token>` nas rotas abaixo.
3. `POST /rooms` cria uma sala e retorna o código de seis caracteres.
4. `POST /rooms/{room_code}/questions` cadastra uma questão:

```json
{
  "enunciado": "Quanto é 2 + 2?",
  "opcoes": ["1", "2", "4", "5"],
  "indice_correto": 2,
  "tempo_limite": 20
}
```

`GET /rooms/{room_code}` consulta a sala. `GET /rooms/{room_code}/questions` lista as questões. `PUT /rooms/{room_code}/questions/{question_id}` edita e `DELETE /rooms/{room_code}/questions/{question_id}` remove uma questão. Cadastro, edição e exclusão só são permitidos antes do início da partida.

Questões podem ter quatro ou cinco alternativas. O enunciado aceita até 20.000 caracteres, cada alternativa até 5.000, e o frontend renderiza Markdown para parágrafos, destaques, listas e tabelas. Para importar um PDF textual, envie `multipart/form-data` com o campo `file` para `POST /rooms/{room_code}/questions/import-pdf`. A resposta contém rascunhos para o professor revisar e salvar individualmente; o upload não cadastra questões automaticamente. O limite é 10 MB e 80 páginas. PDFs escaneados precisam passar por OCR; imagens e diagramas não são extraídos como texto.

## WebSocket

O professor conecta em `ws://127.0.0.1:8000/ws/{room_code}/teacher/{token}`. O aluno conecta em `ws://127.0.0.1:8000/ws/{room_code}/player/{nickname}`; encode o nickname como componente de URL. A primeira mensagem ao aluno é `player_joined` com `player_id`. Guarde esse ID para reconectar usando `?player_id={player_id}`, inclusive após o início da partida. Um nickname permanece reservado na sala após a desconexão.

Mensagens enviadas pelo professor:

```json
{"event":"start_game"}
{"event":"next_question"}
{"event":"end_game"}
```

`start_game` abre a primeira questão. `next_question` fecha a questão atual, publica os resultados e abre a próxima; após a última, publica `game_over`. Quando o tempo termina, o servidor publica `question_results` e `leaderboard`; então o professor envia `next_question` para seguir. `end_game` encerra a partida antecipadamente.

Mensagem enviada pelo aluno:

```json
{"event":"submit_answer","question_id":"uuid-recebido-em-question_started","indice_opcao":2}
```

Índices de alternativas vão de 0 a 3 ou 4, conforme a questão tenha quatro ou cinco opções. O servidor aceita uma resposta por jogador e questão. Acertos valem 1000 pontos mais até 1000 pontos de bônus pela rapidez; erros valem 0.

Eventos recebidos incluem:

```json
{"event":"player_joined","player_id":"uuid","nickname":"Ana"}
{"event":"room_state","room":{"code":"ABC123","phase":"lobby","question_count":1,"player_count":1},"players":[{"id":"uuid","nickname":"Ana","score":0,"connected":true}],"numero_atual":0}
{"event":"question_started","question":{"id":"uuid","enunciado":"Quanto é 2 + 2?","opcoes":["1","2","4","5"],"tempo_limite":20},"numero":1,"total":1,"tempo_restante":19.998,"already_answered":false}
{"event":"answer_received","question_id":"uuid","correct":true,"points":1990,"score":1990}
{"event":"question_results","question_id":"uuid","indice_correto":2,"contagem_opcoes":[0,0,1,0],"total_respostas":1}
{"event":"leaderboard","ranking":[{"nickname":"Ana","score":1990,"posicao":1}]}
{"event":"game_over","ranking":[{"nickname":"Ana","score":1990,"posicao":1}]}
```

`room_state` traz os jogadores reais da sala. `question_started` não expõe `indice_correto`. Também há `player_left` para desconexões e `error` com `code` e `detail` para mensagens ou operações inválidas.

## Testes

Os testes de integração usam `httpx` apenas no ambiente de desenvolvimento:

```powershell
.\.venv\Scripts\python.exe -m pip install httpx
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

As collections do Postman e os runners REST/WebSocket estão documentados em [postman/README.md](postman/README.md).

## Frontend

A interface Next.js para alunos e professores fica em [frontend/README.md](frontend/README.md). Inicie o backend em um terminal e execute `npm install` e `npm run dev` dentro de `frontend/` em outro terminal.
