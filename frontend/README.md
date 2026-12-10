# Frontend Quiz da Prof.ª Sinthia dias

Frontend em Next.js App Router, TypeScript e Tailwind CSS. O backend FastAPI fica na raiz deste repositório.

## Executar localmente

Em um terminal, inicie o backend na raiz:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Em outro terminal, entre em `frontend`:

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

Abra `http://localhost:3000`. O navegador usa o mesmo endereço do frontend para API e WebSocket. O Next.js encaminha essas conexões para o FastAPI na máquina que executa o frontend. O `.env.local` padrão é:

```dotenv
BACKEND_INTERNAL_URL=http://127.0.0.1:8000
```

Para compartilhar com alunos por um túnel HTTPS, exponha apenas a porta do frontend (3000). O navegador abrirá `wss://` no mesmo túnel e o Next.js encaminhará `/backend/*` e `/ws/*` ao backend local. Mantenha o FastAPI rodando na porta 8000. Se o backend estiver em outra máquina, ajuste `BACKEND_INTERNAL_URL` para uma URL alcançável pelo processo do Next.js.

`NEXT_PUBLIC_API_URL` e `NEXT_PUBLIC_WS_URL` são opcionais para um backend público separado. Use URLs `https://` e `wss://` nesse caso. Não aponte essas variáveis para `localhost` quando os alunos acessarem por celular: no navegador deles, `localhost` é o próprio aparelho.

## Fluxo

- `/`: entrada do aluno por código e apelido.
- `/jogar/[roomCode]`: lobby, questões, resultado, ranking e pódio.
- `/professor/login`: login simples do professor.
- `/professor/dashboard`: sala e pré-cadastro das questões.
- `/professor/sala/[roomCode]`: controle da partida e acompanhamento ao vivo.

O painel usa o endpoint WebSocket `/ws/{roomCode}/teacher/{token}` do backend existente. O token do professor e o ID de reconexão do aluno ficam no `sessionStorage` da aba. Salas e sessões deixam de existir quando o backend é reiniciado. Execute o backend com um único worker para que REST e WebSocket compartilhem o mesmo estado em memória.

## Questões longas e importação de PDF

No painel do professor, o editor tem prévia ao vivo do enunciado em Markdown, campos amplos para alternativas e seleção de quatro ou cinco opções. Depois de salvar, a questão ainda pode ser editada até o início da partida.

O cartão **Importação assistida** aceita PDF de até 10 MB. O backend separa questões numeradas com alternativas A a D ou A a E e tenta localizar um gabarito, por exemplo:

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

Os rascunhos aparecem um por vez para revisar texto, alternativas, gabarito e tempo antes de salvar. Quando o gabarito não é reconhecido, o professor precisa marcar a resposta correta. PDFs de imagem precisam de OCR antes do envio; gráficos e imagens incorporadas não são extraídos automaticamente. É possível complementar o enunciado manualmente, inclusive com imagem por URL em Markdown.

## Verificação

```powershell
npm run typecheck
npm run build
```
