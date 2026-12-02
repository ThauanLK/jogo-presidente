# Arquitetura do jogo de gestão de futebol

## Visão Geral

O jogador assume a presidência de um clube e decide como investir, contratar, delegar e responder à pressão da torcida, da imprensa e do conselho. O treinador conduz a operação esportiva. Os resultados das partidas voltam ao jogador na forma de classificação, receitas, prestígio e pressão institucional.

A arquitetura proposta usa um **monorepo TypeScript** com duas aplicações implantáveis, uma interface Next.js e uma API NestJS organizada como **monólito modular**. O PostgreSQL é a fonte de verdade, acessada pela API via Prisma. Uma negociação pode alterar contratos, orçamento e histórico na mesma transação. A mesma propriedade permite que o avanço do calendário atualize resultados, obrigações e repercussões de forma atômica.

Cada conta pode ter vários jogos salvos. Cada save contém um mundo independente, com um clube comandado pelo jogador e adversários administrados pelo sistema. O tempo avança por ação explícita do jogador, um dia de jogo por vez no MVP. Essas são premissas de produto adotadas para a primeira implementação.

```mermaid
flowchart LR
    Browser[Navegador] -->|HTTPS| Web[Next.js e React]
    Web -->|REST e JSON| API[NestJS]
    API -->|Prisma| DB[(PostgreSQL)]
```

### Frontend

O Next.js usa o App Router. Server Components carregam a visão inicial do painel, da tabela e do calendário. Client Components cuidam de filtros, propostas, formulários e do botão de avanço. Componentes React com Tailwind dão consistência a tabelas, saldos e estados de carregamento, erro e conflito. [Documentação do Next.js sobre Server e Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

O navegador acessa apenas a origem pública do Next.js. Route Handlers encaminham as chamadas interativas à API pela rede privada e traduzem a sessão em credencial de API. Server Components podem chamar o mesmo cliente HTTP diretamente no servidor. A sessão fica em cookie `HttpOnly`, com `Secure` em produção e `SameSite=Lax`. O Next.js valida a origem das requisições de escrita autenticadas por cookie. O NestJS autentica a credencial JWT e verifica a titularidade do save a cada chamada. Respostas de saves usam `Cache-Control: private, no-store` e leituras no servidor evitam o cache compartilhado.

O painel reúne data atual, próximo compromisso, caixa disponível, orçamento de futebol e decisões pendentes. Cada área expõe suas próprias telas a partir do painel. Ao confirmar uma decisão, a interface mostra o resultado devolvido pela API e atualiza as leituras afetadas. Prévia de custo ou impacto é informativa e o servidor reaplica as regras com o estado atual no momento da confirmação.

### Backend

O NestJS expõe REST sob `/api/v1`. Controllers validam DTOs e encaminham a execução a casos de uso. A camada de aplicação coordena domínio, autorização e transação. As regras de domínio usam tipos TypeScript e recebem a data do jogo e os insumos de que precisam. Repositórios e consultas Prisma ficam na infraestrutura. Cada módulo exporta operações específicas por meio de seus providers. [Documentação de módulos do NestJS](https://docs.nestjs.com/modules)

Os oito módulos de jogo são **Finanças, Clube, Mercado, Instalações, Competições, Bastidores, Eventos e Calendário**. `Auth` gerencia identidade e sessão. `Saves` cria o mundo inicial em uma transação e gerencia o acesso aos jogos salvos. `Turn` coordena o avanço do dia por meio das operações públicas dos módulos. `Persistence` reúne o cliente Prisma e o suporte a transações. Cada módulo altera seus dados por seus próprios casos de uso. Nos fluxos que cruzam domínios, os casos de uso coordenadores compartilham a transação e encaminham os fatos resultantes a Eventos e Bastidores. Assim, esses módulos podem receber consequências de Mercado ou Competições sem criar dependências circulares.

O contrato OpenAPI sai da API e gera o cliente TypeScript em `packages/api-client`. O contrato usa DTOs próprios para proteger dados internos, como sementes aleatórias e propostas ainda desconhecidas pelo jogador. A API fornece erros com código estável, mensagem e detalhes de campo quando aplicável. A interface trata conflitos de versão como oportunidade de recarregar o estado antes de confirmar de novo.

### Infraestrutura e operação

Docker Compose sobe `web`, `api` e `db` no ambiente local. O banco usa volume persistente e verificação de prontidão. Em produção a web é a entrada pública com TLS, e a API e o banco ficam na rede privada. O pipeline executa `prisma migrate deploy` antes de liberar a versão compatível da API. A carga de dados de demonstração é explícita. [Prontidão no Docker Compose](https://docs.docker.com/compose/how-tos/startup-order/) · [Migrações em produção no Prisma](https://docs.prisma.io/docs/cli/migrate/deploy)

Logs estruturados correlacionam requisição, comando, save e avanço de dia. Métricas cobrem duração da transação, conflitos, falhas e partidas processadas. Endpoints de saúde distinguem processo ativo de serviço apto a receber tráfego. Backups do PostgreSQL devem ter restauração validada, pois preservam os saves e o histórico de decisões.

## Estrutura de Pastas

As pastas de rota do Next.js associam URL e layout. A lógica de interface por área fica em `features`. No NestJS, a separação em `application`, `domain` e `infrastructure` é adotada conforme a complexidade real de cada módulo. O exemplo de Finanças ilustra a organização para os módulos com regras e persistência próprias.

```text
jogo/
├── apps/
│   ├── web/
│   │   ├── Dockerfile
│   │   └── src/
│   │       ├── app/
│   │       │   ├── (public)/login/
│   │       │   ├── (private)/saves/
│   │       │   │   └── [saveId]/
│   │       │   │       ├── layout.tsx
│   │       │   │       ├── page.tsx
│   │       │   │       ├── financas/
│   │       │   │       ├── clube/
│   │       │   │       ├── mercado/
│   │       │   │       ├── instalacoes/
│   │       │   │       ├── competicoes/
│   │       │   │       ├── bastidores/
│   │       │   │       ├── eventos/
│   │       │   │       └── calendario/
│   │       │   ├── api/
│   │       │   └── globals.css
│   │       ├── features/
│   │       ├── components/
│   │       └── lib/
│   │           ├── api/
│   │           └── session/
│   └── api/
│       ├── Dockerfile
│       ├── prisma/
│       │   ├── schema.prisma
│       │   ├── migrations/
│       │   └── seed.ts
│       ├── src/
│       │   ├── main.ts
│       │   ├── app.module.ts
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── saves/
│       │   │   ├── finance/
│       │   │   │   ├── finance.module.ts
│       │   │   │   ├── finance.controller.ts
│       │   │   │   ├── dto/
│       │   │   │   ├── application/
│       │   │   │   ├── domain/
│       │   │   │   └── infrastructure/
│       │   │   ├── club/
│       │   │   ├── market/
│       │   │   ├── facilities/
│       │   │   ├── competitions/
│       │   │   ├── stakeholders/
│       │   │   ├── events/
│       │   │   ├── calendar/
│       │   │   └── turn/
│       │   └── persistence/
│       └── test/
├── packages/
│   └── api-client/
├── compose.yaml
└── package.json
```

## Domínios do Sistema

| Domínio | Responsabilidade e dados de origem | Integrações principais |
| --- | --- | --- |
| **Finanças** | Caixa, reservas, orçamento operacional e de futebol, lançamentos, compromissos e acordos comerciais. Entidades `FinancialAccount`, `Budget`, `LedgerEntry`, `FinancialCommitment` e `SponsorshipAgreement`. | Registra salários do Clube, taxas do Mercado, desembolsos de Instalações e receitas de bilheteria, sócio-torcedor, patrocínios e premiações conforme suas origens. |
| **Clube** | Cadastro dos clubes do save, elenco, treinador, diretor de futebol, comissão, staff, atributos, vínculos e relacionamentos profissionais. Entidades `Club`, `Person`, `Contract` e `ProfessionalRelationship`. | Fornece elenco e comissão a Competições, vínculos vigentes a Finanças e permissões de delegação ao Mercado. |
| **Mercado** | Observação, propostas, contrapropostas, compra, venda, empréstimo e alçadas do diretor. Entidades `ScoutingReport`, `TransferOffer`, `TransferDeal` e `DelegationPolicy`. | Na conclusão, valida a janela de inscrições, confirma a verba com Finanças e solicita a alteração dos vínculos ao Clube. |
| **Instalações** | Estádio, CT profissional, CT da base, níveis, manutenção e obras com custo e prazo. Entidades `Facility`, `FacilityLevel` e `CapitalProject`. | Usa Finanças para assumir custos e Calendário para concluir obras. A capacidade do estádio é insumo de bilheteria. |
| **Competições** | Liga, copa e torneios continentais, regulamentos, participantes, partidas, resultados, classificação, premiação, prestígio esportivo e objetivos da temporada. Entidades `Competition`, `Season`, `CompetitionEdition`, `CompetitionEntry`, `Fixture`, `MatchResult` e `SeasonObjective`. | Gera partidas e janelas para o Calendário. Resultados alimentam Finanças, Bastidores e Eventos. |
| **Bastidores** | Apoio da torcida, pressão da imprensa, confiança do conselho, relação com patrocinadores e ambiente interno. Entidades `StakeholderStanding`, `StandingChange` e `BoardMandate`. | Aplica efeitos de resultados e decisões. Finanças mantém as condições contratuais dos patrocínios, e Bastidores mantém a percepção dos patrocinadores. |
| **Eventos** | Fatos do jogo, caixa de entrada, decisões narrativas, opções e respostas. Entidades `GameEvent`, `InboxItem` e `EventDecision`. | Recebe fatos tipados dos domínios, torna suas consequências visíveis e encaminha escolhas ao domínio responsável pelo efeito. |
| **Calendário** | Data atual, agenda, prazos e ordenação de itens programados. Entidades `GameClock` e `ScheduledItem`. | Lista partidas, janelas, pagamentos, expirações de contrato, entregas de obras e decisões com prazo. `Turn` chama o módulo responsável para resolver cada item. |

### Regras de dados e integração

- **Isolamento por save.** `GameSave` guarda `ownerId`, `managedClubId`, `seed`, `rulesetVersion` e `revision`. Entidades mutáveis carregam `saveId`. Chaves estrangeiras compostas protegem referências críticas como a ligação entre proposta, clube e jogador. Índices começam pelo `saveId` em consultas frequentes, como partidas por data e mensagens por status. Catálogos de cenário e regulamento são imutáveis e versionados.
- **Caixa e orçamento.** Valores usam centavos inteiros em `bigint` no banco e representação decimal em string na API. Lançamentos imutáveis representam movimentações efetivadas. Compromissos representam custos ou receitas futuros. Orçamento representa autorização de gasto. Uma contratação pode comprometer a verba hoje e debitar o caixa nas datas das parcelas. A projeção de caixa parte do saldo atual e contabiliza cada compromisso em aberto uma vez.
- **Agenda e regras de cada domínio.** O Calendário controla a ordem de execução. Uma obra concluída muda de nível por uma operação de Instalações. Uma parcela executa um comando de Finanças. Cada item programado guarda tipo, data, prioridade, referência de origem e estado de execução. Janelas, contratos e prazos usam a data civil do jogo com limites inclusivos ou exclusivos definidos pelo domínio. Auditoria operacional usa horário real em UTC.
- **Eventos e histórico.** Um fato persistido tem `saveId`, dia, tipo, versão do payload e origem. Eventos criam itens de caixa de entrada quando o fato demanda visibilidade ou decisão. Uma decisão delega a aplicação do efeito ao domínio responsável. Por exemplo, o conselho pode propor um limite de gastos, e Finanças aplica o limite se a opção escolhida produzir esse efeito. Um identificador estável de origem permite impedir repercussões, execuções e efeitos duplicados.
- **Resultados esportivos.** Competições resolve partidas no servidor a partir de entradas explícitas, como força do elenco, contribuição do treinador, mando de campo, versão de regras e uma semente derivada do save e da partida. As entradas relevantes e o resultado ficam registrados para diagnóstico. A classificação é calculada a partir dos resultados oficiais no MVP. A posição gera efeitos conforme o formato e os critérios de desempate da edição.

## Fluxo de Dados

### Consultas e decisões presidenciais

`GET /api/v1/saves/{saveId}/dashboard` devolve a data, a revisão do save e os resumos autorizados para montar o painel. Se a composição exigir várias consultas, a API usa uma transação de leitura com `Repeatable Read` para que data, caixa e classificação reflitam a mesma versão. Para listagens como extrato e caixa de entrada, a API recebe filtros e paginação. [Isolamento de transações no PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html)

Uma mutação, como `POST /api/v1/saves/{saveId}/offers/{offerId}/accept`, leva `expectedRevision` e um `Idempotency-Key` gerado para aquela tentativa lógica. Após autenticar e autorizar, o NestJS inicia uma transação interativa, bloqueia a linha do save com `SELECT … FOR UPDATE` e consulta o registro do comando. Se a chave e o conteúdo coincidem com uma requisição já concluída, a API devolve o resultado registrado. Reutilizar a chave com conteúdo diferente ou enviar uma revisão desatualizada em um comando novo retorna `409`. Todas as escritas de um save seguem esse protocolo. [Transações no Prisma](https://docs.prisma.io/docs/orm/v7/prisma-client/queries/transactions) · [Bloqueios de linha no PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html)

No aceite de uma transferência, Mercado verifica a vigência da proposta e as regras de janela. Finanças confirma a verba e registra os compromissos. Clube atualiza os contratos definitivos ou programados conforme a data efetiva. Eventos registra os fatos relevantes. Todos os módulos usam o mesmo cliente Prisma transacional. A API grava o resultado do comando e incrementa a revisão no mesmo commit. A interface recarrega os dados afetados após receber a resposta. Se a conexão cair após o commit, reenviar a mesma chave recupera o resultado original.

Na etapa 3, `GET /api/v1/saves/{saveId}/presidency` reúne o estado exibido em Finanças, Clube e Competições. `POST /api/v1/saves/{saveId}/decisions` registra alocações percentuais, planos e resgates de reserva, contratações, revisões de meta e respostas. O comando usa a mesma trava do avanço do dia e grava os efeitos financeiros e institucionais na revisão correspondente. A reserva tem saldo próprio no extrato e recebe depósitos no primeiro dia de cada mês de jogo conforme o plano vigente e o saldo em caixa. A meta pode ser revista até a primeira partida e o conselho avalia o resultado ao fim da liga.

`GET /api/v1/saves/{saveId}/inbox` lista mensagens paginadas por prioridade e data, com filtro por categoria e contagem de não lidas. Abrir uma mensagem envia `POST /api/v1/saves/{saveId}/inbox/{messageId}/read`. A data original da leitura fica registrada e a revisão do jogo é preservada. O Calendário exibe os jogos do time principal. Compromissos internos continuam sendo processados no avanço e comunicados pela Caixa de Entrada.

A alocação acima do orçamento autorizado gera um crédito em caixa e um lançamento de igual valor na conta de dívida do extrato. A revisão calcula o crédito adicional ou a amortização a partir do saldo devedor existente. Quando a alocação é reduzida, a amortização usa o caixa disponível e a parcela pendente permanece na dívida.

Na etapa 4, Mercado e Instalações usam a mesma transação de decisão para negociar jogadores e aprovar obras. As despesas confirmadas comprometem verba e caixa até a liquidação. A projeção agrupa esses compromissos por data e inclui receitas de vendas acordadas. No avanço, o jogo registra os lançamentos, efetiva as transferências e aplica os níveis das obras antes de simular as partidas. O Calendário preserva a exibição dos jogos do time principal, e os demais prazos aparecem nos módulos responsáveis.

Na etapa 5, o avanço fecha a temporada civil e cria as edições do próximo ano com base nas classificações anteriores. A Série B troca um clube com a primeira divisão. A Copa Nacional recebe os dois primeiros de cada divisão e a Continental recebe os dois primeiros da divisão principal e dois convidados. Contratos preservam os períodos anteriores e a mesma pessoa mantém os atributos e as estatísticas da base na promoção. Patrocínios e sócio-torcedor registram entradas e despesas no extrato mensal. A virada preserva os saldos e os compromissos financeiros em aberto.

Na etapa 6, o cenário passa a ter três divisões, quatro copas e 18 clubes com 414 atletas profissionais no início. As trocas entre divisões usam a classificação de fechamento. Empréstimos preservam o contrato de origem e alteram o elenco inscrito até a data de retorno. Os jogos do clube de destino atualizam as estatísticas do empréstimo dentro da mesma transação do avanço. O nível do CT da base define a evolução e o tamanho da captação semestral.

O avanço carrega a força dos elencos apenas em dias de partida. Calendário e Competições consultam uma temporada por vez na interface, e o Mercado pagina os atletas disponíveis. O backup PostgreSQL engloba todas as relações e o histórico de migrações e é restaurado em outro banco. Métricas de rota e o balanço por temporada permitem acompanhar a latência e a calibragem econômica.

### Avanço do calendário

`POST /api/v1/saves/{saveId}/turns/advance` inclui a data esperada, a revisão esperada e a chave de idempotência. A data exibida indica o último dia cujo processamento automático foi concluído. Entre avanços, o jogador toma decisões com base nesse estado. O comando processa o dia civil seguinte em uma transação por save.

1. `Turn` valida a posição no calendário e verifica se há decisões obrigatórias que bloqueiam a saída do dia atual. O Calendário entrega os itens do próximo dia por fase, em ordem estável de prioridade e identificador.
2. Antes das partidas, os módulos responsáveis efetivam movimentações programadas, atualizam vínculos, entregam obras e liquidam obrigações cuja vigência começa nessa fase.
3. Competições processa as partidas do dia, registra placares e determina classificação e desdobramentos. No fechamento esportivo, Finanças registra as receitas e premiações devidas, Bastidores aplica as reações, e Eventos prepara o resumo e as decisões resultantes. Novos itens de agenda entram em uma fase posterior ainda disponível ou em data futura.
4. `Turn` marca os itens concluídos, registra o avanço único do dia, move o relógio, incrementa a revisão e grava a resposta. O commit torna o novo estado visível. Uma falha anterior ao commit reverte todos os efeitos do dia.

Restrições únicas reforçam o protocolo para comando, data processada, resultado por partida e lançamento por ocorrência de origem. A transação opera com consultas em lote e sem chamadas de rede. Dois pedidos concorrentes para avançar o mesmo save ou decidir sobre a mesma proposta passam pela mesma linha de bloqueio. Saves distintos podem avançar em paralelo. Se a duração medida ultrapassar o orçamento de latência com ligas maiores, um worker pode executar avanços agendados com o mesmo contrato de idempotência e publicar o status pela API.

## Roadmap Técnico

| Ordem | Entrega | Critério de saída |
| --- | --- | --- |
| **1. Fundação** | Monorepo, Docker Compose, CI, migrações Prisma, REST e OpenAPI, autenticação JWT, saves e cenário fictício pequeno. | Criar, abrir e recarregar um save. Verificar que outra conta fica sem acesso aos dados e que as migrações partem de um banco vazio. |
| **2. Primeiro ciclo jogável** | Clube básico, uma liga, geração de partidas, tabela, Calendário, avanço transacional, fluxo de caixa com salários e bilheteria e caixa de entrada básica. | Avançar uma rodada mostra placar, posição, saldo e resumo coerentes. Repetir o comando preserva os mesmos efeitos e uma falha induzida mantém a data anterior. |
| **3. Decisões presidenciais** | Revisão de orçamento, reservas, objetivos de temporada, confiança do conselho, reação da torcida, contratação de treinador e respostas a eventos. | Uma decisão de orçamento ou de comando técnico produz consequência financeira e institucional rastreável no painel e no histórico. |
| **4. Mercado e instalações** | Observação, proposta de compra e venda, delegação com alçadas, janela de transferências, obra no estádio ou CT e projeção de caixa. | Fechar uma transferência ou aprovar uma obra altera compromissos, agenda e efeito final. Comandos concorrentes respeitam os limites de verba. |
| **5. Progressão de temporada** | Virada de temporada, renovação e expiração contratual, Copa Nacional e Copa Continental, promoção e rebaixamento conforme regulamento, patrocínios, sócio-torcedor e categorias de base com formação, evolução de atributos e promoção ao elenco profissional. | Completar duas temporadas preserva contratos, histórico, caixa e classificação de acordo com as regras de cada edição. Um jogador da base evolui e pode ser promovido ao profissional com seu histórico preservado. |
| **6. Expansão e escala** | Expansão dos torneios continentais, empréstimos, CT da base, reações mais variadas de imprensa e patrocinadores, calibração econômica e otimizações guiadas por métricas. | Um save com o volume previsto para lançamento conclui os avanços dentro do orçamento de latência medido e permanece recuperável após restauração de backup. |
| **7. Identidade visual em pixel art** | Escudos para os clubes e retratos para os jogadores, usados nas telas de clube, classificação e elenco. | Cada clube e jogador mantém a mesma imagem nas telas em que aparece, com detalhes legíveis em tamanho reduzido. |

A fase 2 valida a base do jogo de ponta a ponta e a fase 3 fecha o MVP presidencial. Os cenários de verificação prioritários são isolamento de saves, retomada após falha, repetição de comandos, corrida entre escrita e avanço, reconciliação financeira, resultados determinísticos e abertura de saves existentes após migrações.
