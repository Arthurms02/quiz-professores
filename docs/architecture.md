# Visão geral e arquitetura

## Componentes

```text
Navegador do professor/aluno
        │
        ├── HTTP REST ── Next.js /backend/* ── FastAPI
        │
        └── WebSocket ── Next.js /ws/* ─────── FastAPI
                                             │
                                  estado em memória por processo
```

O frontend pode encaminhar REST e WebSocket pelo mesmo host. Isso permite usar um túnel HTTPS no celular sem expor `localhost:8000` ao navegador do participante. Em instalações locais, o Next.js também encaminha `/backend/*` e `/ws/*` ao backend configurado em `BACKEND_INTERNAL_URL`.

## Pastas principais

```text
app/
  main.py             Aplicação FastAPI, CORS e registro de rotas
  models.py           Schemas Pydantic e mensagens do jogo
  state.py            Salas, sessões, questões, jogadores e placares em memória
  manager.py          Conexões WebSocket agrupadas por sala
  pdf_import.py       Extração e separação de questões textuais em PDFs
  routes/
    auth.py           Login e validação da sessão do professor
    rooms.py          Salas, questões, edição e importação de PDF
    ws.py             Eventos do jogo e controle do temporizador

frontend/src/
  app/                Rotas Next.js para entrada, aluno e professor
  components/         Editor, importador de PDF, respostas e ranking
  hooks/              Estado reativo e conexão WebSocket
  services/           Cliente REST tipado
  types/              Tipos de sala, questão e eventos

tests/                Testes de integração do backend
e2e/                  Fluxo de ponta a ponta com Playwright
postman/              Collections REST e runners REST/WebSocket
docs/                 Documentação do projeto
```

## Rotas de interface

| Rota | Uso |
| --- | --- |
| `/` | Entrada de aluno com código da sala e apelido |
| `/jogar/[roomCode]` | Lobby, questão, resultados e pódio do aluno |
| `/professor/login` | Autenticação do professor |
| `/professor/dashboard` | Criar sala e preparar questões |
| `/professor/sala/[roomCode]` | Controlar a partida ao vivo |

## Modelo de dados

- Sala: código de seis caracteres, fase, lista de questões, jogadores, respostas da rodada, prazo atual e tarefa do temporizador.
- Questão: UUID, enunciado, quatro ou cinco alternativas, índice correto e tempo limite.
- Jogador: UUID da sessão na sala, apelido único naquela sala, conexão e pontuação acumulada.
- Sessão do professor: token aleatório mantido no processo do backend.

Cada sala possui um `asyncio.Lock` para serializar respostas, início/avanço da rodada e expiração do tempo. O `ConnectionManager` mantém sockets por sala e permite substituir uma conexão de jogador durante a reconexão.

## Pontuação

Resposta incorreta vale zero. Acerto vale 1.000 pontos base mais até 1.000 pontos proporcionais ao tempo restante. Cada jogador pode responder uma vez por questão. O placar é ordenado por pontuação decrescente.

## Limites de execução

O estado não é compartilhado entre processos ou máquinas. Não use múltiplos workers do Uvicorn nem réplicas independentes do backend sem introduzir um armazenamento/pub-sub compartilhado. Reiniciar o backend apaga salas, tokens e placares.
