import 'server-only';
import type { CashProjection, CashStatement, Dashboard, FacilitiesManagement, Inbox, League, Market, MessageCategory, OverviewArea, OverviewItem, Presidency, SaveSummary } from '@jogo/api-client';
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

export const getPresidency = (saveId: string) => readSaveData<Presidency>(`/saves/${encodeURIComponent(saveId)}/presidency`);
export const getMarket = (saveId: string) => readSaveData<Market>(`/saves/${encodeURIComponent(saveId)}/market`);
export const getFacilities = (saveId: string) => readSaveData<FacilitiesManagement>(`/saves/${encodeURIComponent(saveId)}/facilities`);
export const getCashProjection = (saveId: string) => readSaveData<CashProjection>(`/saves/${encodeURIComponent(saveId)}/cash-projection`);
export const getCashStatement = (saveId: string, page: number) =>
  readSaveData<CashStatement>(`/saves/${encodeURIComponent(saveId)}/cash-statement?page=${page}`);

export function getInbox(saveId: string, category: MessageCategory | undefined, page: number) {
  const params = new URLSearchParams({ page: String(page) });
  if (category) params.set('category', category);
  return readSaveData<Inbox>(`/saves/${encodeURIComponent(saveId)}/inbox?${params}`);
}
