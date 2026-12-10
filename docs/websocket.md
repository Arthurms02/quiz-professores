# WebSocket e ciclo do jogo

O protocolo usa JSON. O servidor aceita os tipos de cliente `teacher` e `player`:

```text
ws://localhost:8000/ws/{room_code}/teacher/{token}
ws://localhost:8000/ws/{room_code}/player/{nickname}
```

No frontend, o Next.js encaminha `/ws/*` para o FastAPI e escolhe `ws://` ou `wss://` conforme o protocolo da página. O token do professor é obtido pelo login REST. O nickname deve ter de 1 a 24 caracteres e é único na sala, sem diferenciar maiúsculas de minúsculas.

## Entrada e reconexão

Ao conectar pela primeira vez, o aluno recebe `player_joined` com o `player_id`, depois `room_state`. O evento `player_joined` também é transmitido à sala. Ao desconectar, os demais recebem `player_left`; o jogador e a pontuação permanecem na memória.

Guarde o `player_id` recebido. Para reconectar com o mesmo apelido, inclusive durante uma partida:

```text
ws://localhost:8000/ws/C9PWYE/player/Ana?player_id=<player_id>
```

Sem `player_id`, novos alunos só podem entrar enquanto a sala está no lobby. O frontend guarda o identificador da sessão em `sessionStorage`.

## Comandos do professor

```json
{"event":"start_game"}
{"event":"next_question"}
{"event":"end_game"}
```

- `start_game`: abre a primeira questão; requer pelo menos uma questão.
- `next_question`: encerra a questão aberta, envia resultados e ranking e abre a próxima. Depois da última questão, termina a partida.
- `end_game`: encerra antecipadamente e envia o ranking final.

Os comandos de controle só podem ser enviados pelo socket do professor. Erros de estado são enviados como `{ "event": "error", "code": "...", "detail": "..." }`.

## Resposta do aluno

```json
{"event":"submit_answer","question_id":"<uuid-da-questao-atual>","indice_opcao":2}
```

O índice é zero-based. Para questão com quatro opções, valores válidos são `0..3`; com cinco, `0..4`. O servidor rejeita resposta duplicada, questão incorreta, índice fora das opções e resposta após o prazo. Resposta aceita gera `answer_received` apenas para o aluno que respondeu.

## Eventos do servidor

| Evento | Conteúdo e destinatário |
| --- | --- |
| `room_state` | Resumo da sala e jogadores atuais; enviado na conexão |
| `player_joined` | ID, apelido e quantidade de participantes; transmissão para a sala |
| `player_left` | ID e apelido do jogador desconectado |
| `question_started` | Questão sem `indice_correto`, número, total, tempo restante e flag de resposta anterior |
| `answer_received` | Acerto, pontos desta resposta e score acumulado; enviado ao jogador |
| `question_results` | UUID, índice correto, contagem por alternativa e quantidade de respostas |
| `leaderboard` | Ranking de apelido, pontuação e posição |
| `game_over` | Ranking final |
| `error` | Código e explicação do erro |

Ao conectar no meio da partida, o servidor envia `room_state` e o estado atual: questão aberta, resultados ou pódio final, conforme a fase.

## Temporizador e pontuação

O prazo começa no servidor quando a questão é publicada. Ao expirar, o servidor fecha a questão e envia `question_results` e `leaderboard`; o professor envia `next_question` para continuar. Um acerto concede `1000 + int(1000 × tempo_restante / tempo_total)` pontos. Resposta errada vale zero. A ordem do ranking é pontuação decrescente.

## Códigos de erro comuns

`room_not_found`, `duplicate_nickname`, `room_started`, `invalid_player_id`, `unauthorized`, `no_questions`, `wrong_question`, `duplicate_answer`, `invalid_option`, `question_closed`, `time_expired`, `forbidden` e `invalid_message`.
