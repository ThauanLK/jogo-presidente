# Ajustes Finais Após Testes Iniciais - Fase 3

## 1. Remover Aba "Decisão"

- Remover a aba exclusiva de **Decisão**.
- As decisões devem ser incorporadas diretamente em cada módulo/aba relacionada.
- O usuário deve conseguir realizar ações e tomar decisões no contexto onde elas acontecem, sem precisar acessar uma área separada.

---

## 2. Nova Lógica de Alocação do Orçamento

### Alteração Conceitual

Atualmente o orçamento funciona por valores absolutos.

Alterar para uma gestão baseada em **percentuais do orçamento disponível**.

### Exemplo

Orçamento disponível do clube: **R$ 1.000.000**

Distribuição:

- 20% → Transferências
- 60% → Operações
- 15% → Salários
- 5% → Reserva Financeira

### Requisitos

- O usuário **não precisa obrigatoriamente utilizar 100% do orçamento disponível**.
- Deve existir liberdade para deixar parte do orçamento sem alocação.
- A soma dos percentuais pode ser inferior a 100%.
- Exibir claramente o valor não comprometido.

### Interface

Utilizar:

- Slider para ajuste rápido dos percentuais.
- Campo numérico ao lado do slider.
- Atualização em tempo real dos valores monetários.

Exibir:

- Percentual alocado.
- Valor correspondente.
- Total alocado.
- Saldo disponível.

---

## 3. Reserva Financeira

Criar um sistema de reserva financeira planejada.

### Configuração

O jogador deve poder definir uma reserva mensal utilizando:

- Valor fixo; ou
- Percentual do orçamento.

### Objetivo Obrigatório

Toda reserva criada deve possuir um objetivo associado.

Exemplos:

- Ampliação do estádio.
- Construção ou expansão do CT.
- Modernização das instalações.
- Projetos estratégicos futuros.

### Resgate da Reserva

O jogador pode utilizar o dinheiro reservado para outra finalidade a qualquer momento.

### Consequências

Caso o dinheiro reservado seja retirado para outro uso:

- Reduzir a confiança da diretoria.
- Gerar insatisfação da torcida.
- Criar eventos e mensagens contextualizando a quebra da expectativa criada anteriormente.

---

## 4. Calendário

### Simplificação

Exibir apenas:

- Jogos do time principal.

Não exibir:

- Eventos administrativos.
- Lembretes internos.
- Compromissos secundários.

Objetivo: manter o calendário limpo e focado na gestão esportiva.

---

## 5. Caixa de Entrada

Criar uma central de mensagens do clube.

### Funcionalidades

- Todas as mensagens importantes do dia devem aparecer na Caixa de Entrada.
- Cada nova mensagem gera uma notificação visual.

### Indicador de Não Lidas

Exibir contador sobre a opção de menu.

**Exemplo:**

📬 Caixa de Entrada (5)

### Comportamento

- Ao abrir uma mensagem, ela passa a ser considerada lida.
- O contador deve diminuir automaticamente.
- Apenas mensagens não lidas entram no cálculo da notificação.

### Tipos de Mensagens

- Diretoria
- Torcida
- Imprensa
- Financeiro
- Lesões
- Contratações
- Categorias de Base
- Patrocinadores

### Organização

- Mensagens mais importantes devem aparecer primeiro.
- Permitir filtros por categoria.
- Destacar mensagens novas ou urgentes.

---

## Objetivo Geral

Melhorar a experiência de gestão do clube através de:

- Tomadas de decisão mais contextuais.
- Controle financeiro mais intuitivo.
- Sistema de reserva financeira com consequências reais.
- Calendário simplificado e focado nos jogos.
- Centralização das informações mais relevantes em uma Caixa de Entrada organizada e fácil de acompanhar.