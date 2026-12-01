import 'server-only';
import type { Dashboard, League, OverviewArea, OverviewItem, SaveSummary } from '@jogo/api-client';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { requireToken } from '@/lib/session/session';
import { ApiError, apiRequest } from './client';

async function readSaveData<T>(path: string): Promise<T> {
  const token = await requireToken();
  try {
    return await apiRequest<T>(path, { token });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) redirect('/login');
      if (error.status === 404 || error.status === 400) notFound();
    }
    throw error;
  }
}

export const listSaves = () => readSaveData<SaveSummary[]>('/saves');

export const getDashboard = cache((saveId: string) =>
  readSaveData<Dashboard>(`/saves/${encodeURIComponent(saveId)}/dashboard`),
);

export const getOverview = (saveId: string, area: OverviewArea) =>
  readSaveData<OverviewItem[]>(`/saves/${encodeURIComponent(saveId)}/overview/${encodeURIComponent(area)}`);

export const getLeagues = (saveId: string) => readSaveData<League[]>(`/saves/${encodeURIComponent(saveId)}/competitions`);
