import type { OverviewArea } from '@jogo/api-client';

export const areas = [
  { slug: 'financas', title: 'Finanças', empty: 'Nenhum lançamento disponível.' },
  { slug: 'clube', title: 'Clube', empty: 'Nenhuma pessoa vinculada ao clube.' },
  { slug: 'mercado', title: 'Mercado', empty: 'Nenhum relatório de observação recebido.' },
  { slug: 'instalacoes', title: 'Instalações', empty: 'Nenhuma instalação cadastrada.' },
  { slug: 'competicoes', title: 'Competições', empty: 'Nenhuma competição inscrita.' },
  { slug: 'bastidores', title: 'Bastidores', empty: 'Nenhum relacionamento registrado.' },
  { slug: 'eventos', title: 'Eventos', empty: 'Nenhum comunicado recebido.' },
  { slug: 'calendario', title: 'Calendário', empty: 'Nenhum compromisso no calendário.' },
] as const satisfies readonly { slug: OverviewArea; title: string; empty: string }[];
