import { dateKey } from '../../persistence/save-access';

type Intervention = {
  title: string;
  costPercentage: number;
  durationDays: number;
  addedSeats?: number;
  benefit: string;
  supporterImpact: string;
};

const areas: { key: string; title: string; interventions: Intervention[] }[] = [
  {
    key: 'south',
    title: 'Setor Sul',
    interventions: [
      { title: 'Ampliação da arquibancada', costPercentage: 12, durationDays: 7, addedSeats: 1_200,
        benefit: 'Aumenta a oferta de ingressos no setor.', supporterImpact: 'Mais torcedores podem acompanhar a partida atrás do gol.' },
      { title: 'Melhoria dos acessos e da circulação', costPercentage: 3, durationDays: 4,
        benefit: 'Redistribui o fluxo entre portões, escadas e corredores.', supporterImpact: 'Reduz filas nos acessos e facilita a saída após o jogo.' },
      { title: 'Adequação para acessibilidade', costPercentage: 3, durationDays: 5,
        benefit: 'Adapta rampas, corrimãos e rotas até a arquibancada.', supporterImpact: 'Torcedores com mobilidade reduzida chegam aos seus lugares com mais autonomia.' },
    ],
  },
  {
    key: 'north',
    title: 'Setor Norte',
    interventions: [
      { title: 'Ampliação da arquibancada', costPercentage: 11, durationDays: 7, addedSeats: 1_000,
        benefit: 'Amplia a capacidade do setor atrás do gol.', supporterImpact: 'Mais torcedores conseguem ingresso para o setor.' },
      { title: 'Modernização das arquibancadas', costPercentage: 5, durationDays: 5,
        benefit: 'Recupera degraus, guarda-corpos e assentos existentes.', supporterImpact: 'Melhora o conforto durante a partida e a circulação entre fileiras.' },
      { title: 'Novos pontos de entrada e saída', costPercentage: 3, durationDays: 4,
        benefit: 'Distribui a entrada e a saída por mais portões.', supporterImpact: 'Diminui a concentração de pessoas na chegada e na dispersão.' },
    ],
  },
  {
    key: 'east',
    title: 'Setor Leste',
    interventions: [
      { title: 'Ampliação dos camarotes', costPercentage: 7, durationDays: 6,
        benefit: 'Amplia os espaços de atendimento e apoio dos camarotes.', supporterImpact: 'Melhora o conforto dos grupos que assistem à partida nesses espaços.' },
      { title: 'Melhoria da infraestrutura de assentos', costPercentage: 4, durationDays: 5,
        benefit: 'Renova os assentos e organiza a identificação das fileiras.', supporterImpact: 'Facilita encontrar o lugar e melhora o conforto ao longo do jogo.' },
      { title: 'Criação de áreas premium', costPercentage: 3, durationDays: 5,
        benefit: 'Cria áreas de convivência e atendimento junto às arquibancadas.', supporterImpact: 'Oferece opções de serviço e descanso antes do jogo e no intervalo.' },
    ],
  },
  {
    key: 'west',
    title: 'Setor Oeste',
    interventions: [
      { title: 'Ampliação da arquibancada', costPercentage: 13, durationDays: 7, addedSeats: 1_300,
        benefit: 'Aumenta a capacidade na lateral do campo.', supporterImpact: 'Mais torcedores podem assistir à partida com visão lateral.' },
      { title: 'Modernização dos espaços corporativos e de hospitalidade', costPercentage: 4, durationDays: 5,
        benefit: 'Reorganiza áreas de recepção e atendimento de convidados.', supporterImpact: 'Agiliza a recepção e a circulação do público atendido nessas áreas.' },
      { title: 'Readequação das áreas de imprensa', costPercentage: 3, durationDays: 4,
        benefit: 'Organiza cabines e áreas de trabalho da cobertura esportiva.', supporterImpact: 'Libera os corredores do público e melhora a cobertura disponível para os torcedores.' },
    ],
  },
  {
    key: 'parking',
    title: 'Estacionamento',
    interventions: [
      { title: 'Novas vagas para carros, motos e ônibus', costPercentage: 5, durationDays: 6,
        benefit: 'Distribui as vagas conforme o tipo de veículo.', supporterImpact: 'Facilita a chegada de famílias, motociclistas e caravanas.' },
      { title: 'Vagas reservadas para pessoas com deficiência', costPercentage: 2, durationDays: 3,
        benefit: 'Sinaliza vagas acessíveis perto das entradas adaptadas.', supporterImpact: 'Encurta o percurso entre o estacionamento e o estádio.' },
      { title: 'Melhoria da sinalização e dos acessos', costPercentage: 2, durationDays: 3,
        benefit: 'Separa rotas de pedestres das entradas e saídas de veículos.', supporterImpact: 'Facilita achar a vaga e caminhar com segurança até o portão.' },
    ],
  },
  {
    key: 'food-and-retail',
    title: 'Alimentação e Comércio',
    interventions: [
      { title: 'Novos quiosques de alimentação e bebidas', costPercentage: 3, durationDays: 4,
        benefit: 'Distribui os pontos de venda pelos corredores.', supporterImpact: 'Encurta os deslocamentos e as filas nos intervalos.' },
      { title: 'Criação de praça de alimentação', costPercentage: 3, durationDays: 5,
        benefit: 'Reúne serviços de alimentação em um espaço de convivência.', supporterImpact: 'Oferece um lugar para comer e se encontrar antes da partida.' },
      { title: 'Ampliação das lojas de produtos oficiais', costPercentage: 2, durationDays: 4,
        benefit: 'Aumenta os pontos de venda e a exposição de itens do clube.', supporterImpact: 'Facilita comprar camisas e lembranças no dia de jogo.' },
    ],
  },
  {
    key: 'infrastructure',
    title: 'Infraestrutura Geral',
    interventions: [
      { title: 'Construção de novos banheiros', costPercentage: 3, durationDays: 6,
        benefit: 'Aumenta a capacidade de atendimento nos corredores.', supporterImpact: 'Reduz as filas antes da partida e no intervalo.' },
      { title: 'Melhorias na acessibilidade', costPercentage: 2, durationDays: 5,
        benefit: 'Conecta portões, banheiros e serviços por rotas acessíveis.', supporterImpact: 'Facilita o acesso a serviços em diferentes áreas do estádio.' },
      { title: 'Modernização da iluminação interna e externa', costPercentage: 3, durationDays: 5,
        benefit: 'Melhora a visibilidade em corredores, entradas e áreas externas.', supporterImpact: 'Facilita identificar degraus, placas e portões em jogos noturnos.' },
      { title: 'Reforço da segurança e do monitoramento', costPercentage: 3, durationDays: 5,
        benefit: 'Amplia o monitoramento das áreas comuns.', supporterImpact: 'Ajuda a equipe a localizar e atender ocorrências com mais rapidez.' },
      { title: 'Atualização da sinalização e da circulação', costPercentage: 1, durationDays: 3,
        benefit: 'Padroniza as indicações de setores, serviços e saídas.', supporterImpact: 'Permite localizar o lugar, os serviços e as saídas com menos desvios.' },
    ],
  },
];

const interventions = areas.flatMap((area) => area.interventions);
export const stadiumSeatsPerLevel = interventions.reduce((total, { addedSeats }) => total + (addedSeats ?? 0), 0);
export const stadiumProjectDurationDays = Math.max(...interventions.map(({ durationDays }) => durationDays));
export const stadiumStageCount = areas.length;

export function stadiumStageTitle(key: string) {
  return areas.find((area) => area.key === key)?.title;
}

function estimateStage(area: typeof areas[number], costCents: bigint) {
  const interventions = area.interventions.map(({ costPercentage, addedSeats, ...intervention }) => ({
    ...intervention, addedSeats: addedSeats ?? null, costCents: (costCents * BigInt(costPercentage) / 100n).toString(),
  }));
  return {
    key: area.key, title: area.title, interventions,
    addedSeats: interventions.reduce((total, item) => total + (item.addedSeats ?? 0), 0),
    costCents: interventions.reduce((total, item) => total + BigInt(item.costCents), 0n).toString(),
    durationDays: Math.max(...interventions.map(({ durationDays }) => durationDays)),
  };
}

export function stadiumStage(key: string, costCents: bigint) {
  const area = areas.find((item) => item.key === key);
  return area ? estimateStage(area, costCents) : undefined;
}

type StageProject = {
  stageKey: string | null;
  addedSeats: number;
  costCents: bigint;
  dueDate: Date;
  completedOn: Date | null;
};

export function stadiumPlan(level: number, costCents: bigint, projects: StageProject[]) {
  const byStage = new Map(projects.map((project) => [project.stageKey, project]));
  const bundle = byStage.get(null);
  const stages = areas.map((area) => {
    const stage = estimateStage(area, bundle?.costCents ?? costCents);
    const project = byStage.get(area.key);
    const dueDate = (project ?? bundle)?.dueDate;
    return {
      ...stage,
      costCents: project?.costCents.toString() ?? stage.costCents,
      addedSeats: project?.addedSeats ?? stage.addedSeats,
      dueDate: dueDate ? dateKey(dueDate) : null,
      completedOn: project?.completedOn ? dateKey(project.completedOn) : null,
    };
  });
  return {
    currentCapacity: level * stadiumSeatsPerLevel + stages.reduce((total, stage) => total + (stage.completedOn ? stage.addedSeats : 0), 0),
    addedSeats: stages.reduce((total, stage) => total + (stage.completedOn ? 0 : stage.addedSeats), 0),
    areas: stages,
  };
}
