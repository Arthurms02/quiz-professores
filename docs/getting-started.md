# Instalação e execução local

## Requisitos

- Python 3.10 ou superior.
- Node.js e npm compatíveis com a versão instalada do Next.js.
- Windows PowerShell nos comandos abaixo; em macOS/Linux, use os equivalentes para ativar e executar o virtualenv.

## Backend

Na raiz do repositório:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

O backend fica em `http://127.0.0.1:8000`. A documentação OpenAPI interativa fica em `http://127.0.0.1:8000/docs`; o esquema JSON fica em `/openapi.json`.

### Credenciais

O fallback de desenvolvimento é `admin` / `1234`. Para escolher outras credenciais, defina antes de iniciar o backend:

```powershell
$env:ADMIN_USERNAME = "professora"
$env:ADMIN_PASSWORD = "uma-senha-local"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

O backend valida essas credenciais no login e emite tokens aleatórios em memória. Reiniciar o processo invalida as sessões.

## Frontend

Em outro terminal:

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Acesse `http://localhost:3000`.

Configuração local padrão em `frontend/.env.local`:

```dotenv
BACKEND_INTERNAL_URL=http://127.0.0.1:8000
```

O Next.js encaminha `/backend/*` e `/ws/*` ao FastAPI usando essa URL. Para um backend hospedado em outra máquina, configure `BACKEND_INTERNAL_URL` com um endereço que possa ser acessado pelo processo do Next.js. Reinicie o Next.js depois de alterar variáveis de ambiente.

### Backend público separado

Se o navegador deve conectar diretamente a um backend público, configure as variáveis `NEXT_PUBLIC_API_URL` e `NEXT_PUBLIC_WS_URL` antes de iniciar/buildar o frontend:

```dotenv
NEXT_PUBLIC_API_URL=https://api.exemplo.com
NEXT_PUBLIC_WS_URL=wss://api.exemplo.com
```

Use HTTPS/WSS quando a página do frontend estiver em HTTPS. Não use `localhost` nessas variáveis para participantes em celulares: o `localhost` deles aponta para o aparelho.

## Executar em rede/túnel

Para acesso em celulares usando a configuração de proxy do Next.js:

1. Mantenha o FastAPI ativo na máquina do projeto, normalmente na porta 8000.
2. Mantenha o Next.js ativo e exponha a porta 3000 pelo túnel.
3. Compartilhe com os participantes o endereço HTTPS do frontend.

O navegador usa o host do frontend para REST e WebSocket. A API e o WebSocket são encaminhados à máquina que executa Next.js. Um túnel deve encaminhar conexões WebSocket para que o jogo ao vivo funcione.

## Produção

Execute `npm run build` e `npm run start` dentro de `frontend/`. Garanta que `BACKEND_INTERNAL_URL` aponte para o backend acessível pelo servidor Next.js. Mantenha uma única instância FastAPI enquanto o estado for local ao processo. As credenciais padrão são apenas para desenvolvimento; defina `ADMIN_USERNAME` e `ADMIN_PASSWORD` no ambiente do servidor.
