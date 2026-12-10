# Frontend, proxy e acesso por celular

## Rotas

- `/`: aluno informa código de sala e apelido.
- `/jogar/[roomCode]`: conexão do aluno, espera, questões, resultado, ranking e pódio.
- `/professor/login`: login REST e token na sessão da aba.
- `/professor/dashboard`: criação da sala, edição das questões e importação de PDF.
- `/professor/sala/[roomCode]`: controle WebSocket da partida e lista de participantes.

O hook `useGameSocket` acompanha a fase, participantes, questão, prazo, respostas, erros e ranking. Para jogadores, ele armazena `player_id` e resposta atual em `sessionStorage` para apoiar reconexões.

## Endereços de rede

Por padrão, o cliente usa caminhos relativos no mesmo host do frontend:

- REST: `/backend/...`
- WebSocket: `/ws/...`

O `next.config.ts` encaminha esses caminhos para `BACKEND_INTERNAL_URL`, que por padrão vale `http://127.0.0.1:8000`. O navegador do aluno não acessa `localhost:8000` diretamente.

Para compartilhar com um túnel, exponha a porta 3000 do frontend. O túnel precisa suportar WebSocket. Uma página HTTPS abre o socket em `wss://` no mesmo host e o Next.js o encaminha ao backend local. Mantenha a porta 8000 acessível pelo processo Next.js.

Se o browser conectar diretamente a um backend público separado, configure `NEXT_PUBLIC_API_URL` e `NEXT_PUBLIC_WS_URL` com endereços públicos HTTPS/WSS. Para uma API em host diferente, o backend deve liberar o domínio do frontend em CORS e aceitar WebSocket por essa rede.

## Erros de conexão

- Falha ao abrir o lobby: verifique se o backend está ativo, se o código existe e se o túnel encaminha WebSocket.
- `room_not_found`: reiniciar o backend remove as salas em memória; crie uma nova sala.
- `duplicate_nickname`: escolha outro apelido ou reconecte com o `player_id` já emitido.
- `room_started`: a sala não aceita novos jogadores após o início; reconexões exigem o `player_id` original.
- `unauthorized`: a sessão do professor expirou com o reinício do backend; faça login novamente.

## Construção

Dentro de `frontend/`:

```powershell
npm run typecheck
npm run build
npm run start
```

As variáveis públicas `NEXT_PUBLIC_*` são incluídas no bundle do navegador no build. Altere-as antes de gerar a versão de produção.
