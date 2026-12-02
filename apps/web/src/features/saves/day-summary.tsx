import type { TurnSummary } from '@jogo/api-client';
import Link from 'next/link';
import { gameDate, money } from '@/lib/format';
import { MatchList } from './league-table';
import { points } from './decision-impact';

export function DaySummary({ day, saveId }: { day: TurnSummary; saveId: string }) {
  const hasMovement = day.payrollCents !== '0' || day.gateCents !== '0';
  return (
    <section className="panel stack">
      <div>
        <h2>Resumo do dia</h2>
        <time className="muted text-sm" dateTime={day.currentDate}>{gameDate(day.currentDate)}</time>
      </div>
      {day.commitments.length > 0 && (
        <div>
          <h3 className="font-semibold">Compromissos concluídos</h3>
          <ul className="list-inside list-disc">
            {day.commitments.map((title, index) => <li key={`${index}:${title}`}>{title}</li>)}
          </ul>
        </div>
      )}
      {day.matches.length > 0 && <MatchList matches={day.matches} />}
      {day.position !== null && day.matches.length > 0 && (
        <Link className="text-link" href={`/saves/${saveId}/competicoes`}>{day.position}º lugar · Ver classificação</Link>
      )}
      {hasMovement && (
        <dl className="day-finances">
          <div><dt>Bilheteria</dt><dd>{money(day.gateCents)}</dd></div>
          <div><dt>Salários pagos</dt><dd>{money(day.payrollCents)}</dd></div>
          <div><dt>Caixa ao fim do dia</dt><dd>{money(day.cashCents)}</dd></div>
        </dl>
      )}
      {day.reaction && (
        <div className="grid gap-2">
          <dl className="day-finances">
            <div><dt>Torcida</dt><dd>{points(day.reaction.fanChange)} pts</dd></div>
            <div><dt>Conselho</dt><dd>{points(day.reaction.boardChange)} pts</dd></div>
          </dl>
          {day.reaction.seasonGoalReached !== null && (
            <p>{day.reaction.seasonGoalReached ? 'O clube cumpriu a meta da temporada.' : 'O clube terminou fora da meta da temporada.'}</p>
          )}
        </div>
      )}
      {day.reserveDeposit && <p>{day.reserveDeposit.deposited ?
        `Depósito de ${money(day.reserveDeposit.amountCents)} na reserva para ${day.reserveDeposit.objective}.` :
        `Depósito para ${day.reserveDeposit.objective} adiado por falta de saldo no caixa.`}</p>}
      {day.activities && <ul className="list-inside list-disc">{day.activities.map((activity, index) => <li key={index}>{activity}</li>)}</ul>}
      {!day.commitments.length && !day.matches.length && !day.reserveDeposit && !day.activities?.length && <p className="muted">Nenhum compromisso ou partida neste dia.</p>}
    </section>
  );
}
