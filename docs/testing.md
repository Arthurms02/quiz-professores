# Testes e runners

## Backend

Os testes usam `unittest` e `TestClient`. O pacote `httpx` é uma dependência de desenvolvimento:

```powershell
.\.venv\Scripts\python.exe -m pip install httpx
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Os testes cobrem autenticação, CRUD, validação, PDF, questões com cinco alternativas, tempo limite, respostas duplicadas, reconexão e ciclo WebSocket.

## Frontend

Dentro de `frontend/`:

```powershell
npm run typecheck
npm run build
```

## Ponta a ponta

O cenário Playwright usa a configuração na raiz e passa professor mais dois alunos por uma partida. Inicie backend e frontend antes de executar:

```powershell
npm run test:e2e
```

O teste aceita `PLAYWRIGHT_BASE_URL`, `ADMIN_USERNAME` e `ADMIN_PASSWORD` no ambiente.

## Postman e WebSocket

As collections e instruções de execução estão em [`postman/README.md`](../postman/README.md). Execute os fluxos REST com Newman:

```powershell
.\postman\run_rest.ps1
```

Os eventos WebSocket são cobertos pelo runner Python:

```powershell
.\.venv\Scripts\python.exe postman\run_game.py
```
