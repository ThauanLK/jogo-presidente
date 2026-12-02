# Presidência

Jogo web de gestão de futebol. A interface Next.js encaminha operações autenticadas à API NestJS, que persiste cada mandato em um mundo separado no PostgreSQL. O monorepo reúne a API em `apps/api`, a interface em `apps/web` e os tipos gerados a partir do contrato OpenAPI em `packages/api-client`. A organização dos módulos e as próximas etapas estão em [ARQUITETURA.md](ARQUITETURA.md).

## Executar com Docker Compose

Na primeira configuração, crie o `.env` a partir do exemplo. Nas próximas execuções, use o `.env` existente.

```bash
test -f .env || cp .env.example .env
```

Gere um segredo com `openssl rand -hex 32` e preencha `JWT_SECRET` no `.env`. Use uma senha de banco com caracteres seguros para URL, pois o Compose monta a string de conexão a partir de `POSTGRES_PASSWORD`.

```bash
docker compose up --build
```

Acesse `http://localhost:3000`, crie uma conta e abra um novo jogo. Cada novo mandato começa com um cenário fictício, saldo inicial, orçamento, equipe, instalações e compromissos. A migração é aplicada antes de iniciar a API e os dados ficam no volume `postgres-data`.

Se a porta `3000` estiver ocupada, defina `WEB_PORT=3002` no `.env` e acesse `http://localhost:3002`. O Compose usa `http://localhost` com a porta de `WEB_PORT` por padrão. Se acessar a interface por outro domínio ou protocolo, configure `APP_ORIGIN` com a origem usada no navegador.

Ao reutilizar o volume `postgres-data`, use em `POSTGRES_PASSWORD` a senha já cadastrada no PostgreSQL para o usuário `presidencia`. O Compose verifica a conexão com essa senha antes de iniciar a migração.

## Desenvolvimento com Node.js

Use Node.js 22.12+. Neste modo, o PostgreSQL roda no Docker e a API e a web rodam no Node com recarregamento automático.

### Configuração inicial

O arquivo `compose.dev.yaml` disponibiliza o banco em `127.0.0.1:5433`. Configure `DATABASE_URL` em `apps/api/.env` com o valor de `POSTGRES_PASSWORD` do `.env` da raiz. A API e o Prisma carregam `apps/api/.env` e usam o `.env` da raiz para completar as variáveis ausentes. Variáveis já definidas no ambiente têm prioridade.

```dotenv
DATABASE_URL=postgresql://presidencia:presidencia-local@127.0.0.1:5433/presidencia
```

Para usar a porta `3002` na web, defina `APP_ORIGIN=http://localhost:3002` em `apps/web/.env.local`. A web espera a API em `http://localhost:3001`, configurável por `API_URL` no mesmo arquivo. Na raiz do projeto, rode `npm ci` na primeira instalação ou quando as dependências mudarem.

### Como rodar?

1. Na raiz do projeto, inicie o PostgreSQL. Se você usa Docker Engine no Linux com systemd e ele estiver parado, execute `sudo systemctl start docker` primeiro. Use `sudo` no comando do Compose se sua instalação exigir.

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db
```

   Se a API e a web estiverem rodando em contêineres, use `docker compose stop web api` para liberar a porta da web antes de iniciar os processos locais.

2. Na primeira execução ou quando houver migrações novas, aplique as migrações com o banco rodando.

```bash
npm run db:deploy -w @jogo/api
```

3. Em um terminal na raiz do projeto, inicie a API e deixe o processo rodando.

```bash
npm run dev:api
```

4. Em outro terminal na raiz do projeto, inicie a web e abra `http://localhost:3002`.

```bash
npm run dev:web -- --port 3002
```

O volume `postgres-data` preserva as contas e os jogos salvos após a reinicialização. Com a API local em execução, a documentação Swagger fica em `http://localhost:3001/api/v1/docs`.

Para conferir os tipos, rode:

```bash
npm run check
```

Rode `npm run generate:client` após mudanças no contrato para atualizar os tipos consumidos pela interface.

## Conta de teste local

Com o app rodando, execute `npm run seed:test-user` na raiz do projeto. O comando cria a conta pelo fluxo normal de cadastro e confirma o login. Você pode rodá-lo novamente para reutilizar a mesma conta.

O comando usa `APP_ORIGIN` de `apps/web/.env.local` e busca os valores ausentes no `.env` da raiz. Para escolher outra instância local, defina `APP_ORIGIN` ao executar o comando, como em `APP_ORIGIN=http://localhost:3000 npm run seed:test-user`.

- **E-mail** `teste@presidencia.test`
- **Senha** `PresidenciaTeste2027!`

## Jogar a alfa

Abra um jogo salvo e clique em **Avançar dia** em **Visão geral** ou **Calendário**. Cada clique processa um dia. A primeira rodada da Liga Regional acontece em 10 de janeiro de 2027. A liga tem quatro clubes e seis rodadas, com jogos de ida e volta.

**Competições** mostra a classificação e os placares. O **Calendário** lista os jogos do time principal. A **Caixa de Entrada** reúne as mensagens do clube, com filtros por categoria e prioridade. O contador do menu diminui ao abrir uma mensagem. **Finanças** registra a bilheteria em cada jogo em casa e paga a folha do mês anterior no dia 1. A **Visão geral** mostra o resumo do último dia processado.

Em desenvolvimento local, rode `npm run db:deploy -w @jogo/api` antes de abrir a alfa. A migração acrescenta a liga aos jogos já existentes. A temporada jogável termina na sexta rodada.

### Decisões presidenciais

Em **Finanças**, distribua o orçamento entre Transferências, Operações, Salários e Reserva financeira. A tela mostra os valores por categoria, o total alocado, o saldo sem alocação e a dívida prevista enquanto você ajusta os percentuais. Acima de 100%, o excedente entra no caixa como crédito e aumenta a dívida do clube. Ao reduzir a alocação, o caixa disponível amortiza a dívida que deixou de ser necessária. O restante permanece em aberto e pode ser amortizado em Finanças quando houver caixa. As alocações de jogos anteriores mantêm seus valores originais até você salvar novos percentuais.

Defina um objetivo para a reserva e escolha um depósito mensal fixo ou um percentual do orçamento do clube. O depósito é processado no dia 1 do mês do jogo quando há saldo em caixa. Resgatar para outra finalidade reduz a confiança da diretoria e o apoio da torcida e gera mensagens na Caixa de Entrada.

Contrate o treinador em **Clube**, revise a meta da liga em **Competições** antes da primeira partida e responda à torcida ao abrir a solicitação na **Caixa de Entrada**. A contratação altera a força e a folha da equipe. As rodadas repercutem na torcida e no conselho, que avalia a meta ao fim da liga.

A **Visão geral** mostra a última decisão, a reserva, o apoio da torcida e a confiança do conselho. O histórico no módulo correspondente detalha os efeitos no caixa, no orçamento e nas relações.

### Mercado e instalações

Em **Mercado**, solicite um relatório para conhecer a força, o salário e a avaliação de um jogador de outro clube. O relatório chega em dois dias de jogo. As janelas vão de 1 a 31 de janeiro e de 1 a 31 de julho. Dentro delas, faça propostas de compra ou venda e responda às contrapropostas. Os campos de valor são formatados em reais durante a digitação. A verba restante da categoria **Transferências**, em **Finanças**, limita as compras e a alçada do diretor. O teto de compra também respeita o caixa livre de compromissos. Um acordo confirmado muda o vínculo do jogador no dia seguinte do jogo.

Em **Instalações**, abra as áreas do plano do estádio para consultar as intervenções e aprovar uma etapa de cada vez, em qualquer ordem. Cada aprovação compromete a verba de Operações daquela etapa. Na entrega ocorre o pagamento e os novos lugares entram em uso. O estádio sobe de nível após a entrega das sete áreas. A opção de aprovar o pacote completo aparece antes da primeira aprovação do ciclo. A ampliação do CT melhora a força usada nas partidas. A **Caixa de Entrada** comunica os relatórios, acordos e entregas.

Em **Finanças**, abra **Ver extrato do caixa** para conferir as entradas e saídas já registradas, por data. A **Projeção de caixa** mostra as transferências e obras confirmadas por data, o saldo projetado e o caixa livre após descontar despesas já assumidas. A migração da etapa 4 inclui jogadores dos clubes adversários nos saves anteriores.

## Roadmap

O [roadmap técnico](ARQUITETURA.md#roadmap-técnico) inclui as decisões presidenciais e a progressão de temporada com categorias de base. A última etapa, **Identidade visual em pixel art**, prevê escudos para os clubes e retratos para os jogadores.
