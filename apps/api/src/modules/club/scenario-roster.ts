import type { Prisma } from '../../generated/prisma/client';
import { dateKey } from '../../persistence/save-access';

export async function fillScenarioRosters(tx: Prisma.TransactionClient, saveId: string, clubIds: string[], gameDate: Date) {
  await tx.$executeRaw`SELECT fill_scenario_rosters(${saveId}::uuid, ${clubIds}::uuid[], ${dateKey(gameDate)}::date)`;
}
