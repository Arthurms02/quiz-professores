# Documentação do Quiz da Prof.ª Sinthia dias

Aplicação de quiz para revisão de conteúdos em sala de aula. Professores preparam salas e questões; alunos participam pelo celular e recebem pontuação em tempo real.

## Navegação

- [Visão geral e arquitetura](architecture.md)
- [Instalação e execução local](getting-started.md)
- [API REST](api.md)
- [WebSocket e ciclo do jogo](websocket.md)
- [Questões longas e importação de PDF](questions-and-pdf.md)
- [Frontend, proxy e acesso por celular](frontend.md)
- [Testes e runners](testing.md)

## Tecnologias

- Backend: Python, FastAPI, Pydantic v2 e WebSockets.
- Frontend: Next.js App Router, React, TypeScript e Tailwind CSS.
- Questões em PDF: `pypdf` para extração de texto.
- Dados: estruturas em memória; não há banco de dados externo.

## Começar rapidamente

Na raiz do repositório, instale e inicie o backend. Em outro terminal, instale e inicie o frontend:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Abra `http://localhost:3000`. O professor usa `admin` / `1234` por padrão. Veja [Instalação e execução local](getting-started.md) para configurar credenciais e outros endereços.

## Limitações importantes

Salas, sessões, questões e pontuações existem apenas na memória do processo FastAPI. Reiniciar o backend encerra as sessões e remove esses dados. Execute uma única instância/worker do backend para que REST e WebSocket compartilhem o mesmo estado.

O importador processa PDFs que contenham texto selecionável. PDFs escaneados precisam de OCR antes do envio; imagens, gráficos e diagramas não são extraídos como conteúdo estruturado. Todo rascunho importado deve ser revisado pelo professor.
