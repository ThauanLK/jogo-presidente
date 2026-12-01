import type { MessageCategory } from '@jogo/api-client';

export const messageCategories: Record<MessageCategory, string> = {
  board: 'Diretoria', supporters: 'Torcida', press: 'Imprensa', financial: 'Financeiro',
  injuries: 'Lesões', hiring: 'Contratações', academy: 'Categorias de Base', sponsors: 'Patrocinadores',
};
