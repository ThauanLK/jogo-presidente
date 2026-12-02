import type { components, paths } from './schema';

type Schemas = components['schemas'];

export type Credentials = Schemas['CredentialsDto'];
export type AccessToken = Schemas['AccessTokenDto'];
export type CreateSave = Schemas['CreateSaveDto'];
export type SaveSummary = Schemas['SaveSummaryDto'];
export type Dashboard = Schemas['DashboardDto'];
export type AdvanceTurn = Schemas['AdvanceTurnDto'];
export type TurnSummary = Schemas['TurnSummaryDto'];
export type Fixture = Schemas['FixtureDto'];
export type League = Schemas['LeagueDto'];
export type Presidency = Schemas['PresidencyDto'];
export type PresidentialCommand = Schemas['PresidentialCommandDto'];
export type DecisionSummary = Schemas['DecisionSummaryDto'];
export type SeasonObjective = Schemas['SeasonObjectiveDto'];
export type Inbox = Schemas['InboxDto'];
export type InboxMessage = Schemas['InboxMessageDto'];
export type MessageCategory = InboxMessage['category'];
export type ReadMessage = Schemas['ReadMessageDto'];
export type Market = Schemas['MarketDto'];
export type FacilitiesManagement = Schemas['FacilitiesManagementDto'];
export type CashProjection = Schemas['CashProjectionDto'];
export type CashStatement = Schemas['CashStatementDto'];
export type CareerClub = Schemas['CareerClubDto'];
export type CommercialManagement = Schemas['CommercialManagementDto'];
export type Economy = Schemas['EconomyDto'];
export type OverviewItem = Schemas['OverviewItemDto'];
export type OverviewArea = paths['/api/v1/saves/{saveId}/overview/{area}']['get']['parameters']['path']['area'];

export interface ApiErrorBody {
  code?: string;
  message?: string | string[];
}
