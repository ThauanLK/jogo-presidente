# Melhorias de Interface e Funcionalidades

## 1. Gestão de Elenco

### Objetivo
Melhorar a organização e usabilidade da tela de elenco, facilitando a consulta e gerenciamento dos jogadores.

### Melhorias
- Adicionar opções de ordenação do elenco:
  - Nome
  - Idade
  - Overall
  - Potencial
  - Salário
  - Valor de mercado
  - Posição
  - Status contratual
- Avaliar a criação de uma nova aba dedicada para filtros e organização avançada.
- Melhorar a visualização dos atributos e informações dos jogadores.

### Critérios de Aceitação
- O usuário consegue alterar a ordenação do elenco sem recarregar a tela.
- Os critérios de ordenação permanecem consistentes em todas as visualizações do elenco.

---

## 2. Categorias de Base

### Objetivo
Separar o gerenciamento da base do elenco principal.

### Melhorias
- Criar uma aba exclusiva para as categorias de base.
- Exibir jogadores em formação separadamente do elenco profissional.
- Exibir informações de desenvolvimento, potencial e idade.
- Facilitar a promoção de atletas ao elenco principal.

### Critérios de Aceitação
- Os jogadores da base não aparecem misturados ao elenco principal.
- A promoção para o profissional pode ser realizada diretamente pela aba da base.

---

## 3. Sistema de Decisões

### Objetivo
Tornar os impactos das decisões mais transparentes e menos poluídos visualmente.

### Melhorias
- Remover a exibição antecipada de modificadores como "+2" ou valores equivalentes antes da confirmação da decisão.
- Permitir que os impactos sejam percebidos pelas consequências e reações do sistema.
- Manter a independência entre reações da torcida e do conselho administrativo.

### Critérios de Aceitação
- O usuário não visualiza bônus ou penalidades numéricas antes da escolha.
- Torcida e conselho reagem de forma independente às decisões tomadas.

---

## 4. Mercado de Transferências

### Objetivo
Tornar a navegação do mercado mais intuitiva e organizada.

### Melhorias
- Reformular a navegação geral da área de mercado.
- Separar visualmente:
  - Jogadores observados
  - Jogadores disponíveis para compra
  - Lista de transferências
  - Empréstimos
  - Negociações em andamento
- Melhorar os filtros de busca.

### Critérios de Aceitação
- O usuário encontra rapidamente cada seção do mercado.
- As negociações ativas ficam facilmente acessíveis.

---

## 5. Renovação Contratual

### Objetivo
Dar maior controle ao usuário sobre renovações automáticas.

### Melhorias
- Implementar cláusula de renovação automática durante a negociação de contratos.
- Quando a cláusula for acionada, exibir um pop-up de renegociação.
- Permitir revisar:
  - Duração do novo contrato
  - Salário
  - Bonificações
  - Cláusulas adicionais

### Critérios de Aceitação
- Contratos com renovação automática geram um evento de renegociação.
- O usuário pode aceitar, recusar ou renegociar os novos termos.

---

## 6. Empréstimos de Jogadores

### Objetivo
Expandir as opções de empréstimo para aumentar as possibilidades de desenvolvimento dos atletas.

### Melhorias
- Implementar diferentes períodos de empréstimo:
  - 1 mês
  - 6 meses
  - 1 temporada
- Permitir acompanhamento do desempenho do jogador emprestado.
- Garantir retorno automático ao término do vínculo.

### Critérios de Aceitação
- O período de empréstimo pode ser definido durante a negociação.
- O jogador retorna automaticamente ao clube ao final do contrato de empréstimo.
- O histórico e as estatísticas do atleta permanecem preservados.