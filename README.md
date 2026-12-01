# Presidência

Jogo web de gestão de futebol. A interface Next.js encaminha operações autenticadas à API NestJS, que persiste cada mandato em um mundo separado no PostgreSQL. O monorepo reúne a API em `apps/api`, a interface em `apps/web` e os tipos gerados a partir do contrato OpenAPI em `packages/api-client`. A organização dos módulos e as próximas etapas estão em [ARQUITETURA.md](ARQUITETURA.md).

## Executar com Docker Compose

Para uma configuração nova, copie `.env.example` para `.env`.

```bash
cp .env.example .env
```

Gere um segredo com `openssl rand -hex 32` e preencha `JWT_SECRET` no `.env`. Use uma senha de banco com caracteres seguros para URL, pois o Compose monta a string de conexão a partir de `POSTGRES_PASSWORD`.

```bash
docker compose up --build
```

Acesse `http://localhost:3000`, crie uma conta e abra um novo jogo. Cada novo mandato começa com um cenário fictício, saldo inicial, orçamento, equipe, instalações e compromissos. A migração é aplicada antes de iniciar a API e os dados ficam no volume `postgres-data`.

Se a porta `3000` estiver ocupada, defina `WEB_PORT=3002` no `.env` e acesse `http://localhost:3002`. O Compose usa `http://localhost` com a porta de `WEB_PORT` por padrão. Se acessar a interface por outro domínio ou protocolo, configure `APP_ORIGIN` com a origem usada no navegador.

Ao reutilizar o volume `postgres-data`, use em `POSTGRES_PASSWORD` a senha já cadastrada no PostgreSQL para o usuário `presidencia`. O Compose verifica a conexão com essa senha antes de iniciar a migração.

## Desenvolvimento com Node.js

Use Node.js 22.12+ e um PostgreSQL acessível. Para usar o banco do Compose com a API e a web rodando no Node, execute na raiz do projeto:

```bash
docker compose stop web api
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db
```

O arquivo `compose.dev.yaml` disponibiliza o banco em `127.0.0.1:5433`. Configure `DATABASE_URL` em `apps/api/.env` com o valor de `POSTGRES_PASSWORD` do `.env` da raiz. A API e o Prisma carregam `apps/api/.env` e usam o `.env` da raiz para completar as variáveis ausentes. Variáveis já definidas no ambiente têm prioridade.

```dotenv
DATABASE_URL=postgresql://presidencia:presidencia-local@127.0.0.1:5433/presidencia
```

```bash
npm ci
npm run db:deploy -w @jogo/api
npm run check
```

Rode `npm run dev:api` e `npm run dev:web` em terminais separados. Para abrir a web na porta `3002`, defina `APP_ORIGIN=http://localhost:3002` em `apps/web/.env.local` e rode `npm run dev:web -- --port 3002`. A web espera a API em `http://localhost:3001`, configurável por `API_URL` em `apps/web/.env.local`. Com a API local em execução, a documentação Swagger fica em `http://localhost:3001/api/v1/docs`. Rode `npm run generate:client` após mudanças no contrato para atualizar os tipos consumidos pela interface.

## Conta de teste local

Com o app rodando, execute `npm run seed:test-user` na raiz do projeto. O comando cria a conta pelo fluxo normal de cadastro e confirma o login. Você pode rodá-lo novamente para reutilizar a mesma conta.

O comando usa `APP_ORIGIN` de `apps/web/.env.local` e busca os valores ausentes no `.env` da raiz. Para escolher outra instância local, defina `APP_ORIGIN` ao executar o comando, como em `APP_ORIGIN=http://localhost:3000 npm run seed:test-user`.

- **E-mail** `teste@presidencia.test`
- **Senha** `PresidenciaTeste2027!`

## Jogar a alfa

Abra um jogo salvo e clique em **Avançar dia** em **Visão geral** ou **Calendário**. Cada clique processa um dia. A primeira rodada da Liga Regional acontece em 10 de janeiro de 2027. A liga tem quatro clubes e seis rodadas, com jogos de ida e volta.

**Competições** mostra a classificação e os placares. **Eventos** reúne os resultados e compromissos concluídos. Em dia de rodada, **Finanças** registra o pagamento semanal e, nos jogos em casa, a receita de bilheteria. A **Visão geral** mostra o resumo do último dia processado.

Em desenvolvimento local, rode `npm run db:deploy -w @jogo/api` antes de abrir a alfa. A migração acrescenta a liga aos jogos já existentes. A temporada jogável termina na sexta rodada.

## Roadmap

O [roadmap técnico](ARQUITETURA.md#roadmap-técnico) inclui as decisões presidenciais e a progressão de temporada com categorias de base. A última etapa, **Identidade visual em pixel art**, prevê escudos para os clubes e retratos para os jogadores.
