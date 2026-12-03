import 'server-only';
import type { CareerClub, CashProjection, CashStatement, CommercialManagement, Dashboard, Economy, FacilitiesManagement, Inbox, League, Market, MessageCategory, OverviewArea, OverviewItem, Presidency, SaveSummary } from '@jogo/api-client';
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

export const getCompetitionSeasons = (saveId: string) => readSaveData<number[]>(`/saves/${encodeURIComponent(saveId)}/competitions/seasons`);
export const getLeagues = (saveId: string, season?: number) =>
  readSaveData<League[]>(`/saves/${encodeURIComponent(saveId)}/competitions${season === undefined ? '' : `?season=${season}`}`);

export const getPresidency = (saveId: string) => readSaveData<Presidency>(`/saves/${encodeURIComponent(saveId)}/presidency`);
export const getMarket = (saveId: string, page: number, search: string, section: string) =>
  readSaveData<Market>(`/saves/${encodeURIComponent(saveId)}/market?${new URLSearchParams({ page: String(page), q: search, section })}`);
export const getCareerClub = (saveId: string) => readSaveData<CareerClub>(`/saves/${encodeURIComponent(saveId)}/career-club`);
export const getCommercial = (saveId: string) => readSaveData<CommercialManagement>(`/saves/${encodeURIComponent(saveId)}/commercial`);
export const getEconomy = (saveId: string) => readSaveData<Economy>(`/saves/${encodeURIComponent(saveId)}/economy`);
export const getFacilities = (saveId: string) => readSaveData<FacilitiesManagement>(`/saves/${encodeURIComponent(saveId)}/facilities`);
export const getCashProjection = (saveId: string) => readSaveData<CashProjection>(`/saves/${encodeURIComponent(saveId)}/cash-projection`);
export const getCashStatement = (saveId: string, page: number) =>
  readSaveData<CashStatement>(`/saves/${encodeURIComponent(saveId)}/cash-statement?page=${page}`);

export function getInbox(saveId: string, category: MessageCategory | undefined, page: number) {
  const params = new URLSearchParams({ page: String(page) });
  if (category) params.set('category', category);
  return readSaveData<Inbox>(`/saves/${encodeURIComponent(saveId)}/inbox?${params}`);
}
