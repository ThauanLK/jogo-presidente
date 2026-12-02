import { randomUUID } from 'node:crypto';
import type { FacilitiesManagement } from '@jogo/api-client';
import { gameDate, money } from '@/lib/format';
import { ManagementAction } from './management-action';

type StadiumPlan = NonNullable<FacilitiesManagement['facilities'][number]['stadiumPlan']>;

const numbers = new Intl.NumberFormat('pt-BR');
const days = (duration: number) => `${duration} ${duration === 1 ? 'dia' : 'dias'} de jogo`;

export function StadiumPlanning({ saveId, facilityId, revision, plan }: {
  saveId: string; facilityId: string; revision: number; plan: StadiumPlan;
}) {
  const { currentCapacity, addedSeats, areas } = plan;
  return (
    <div className="stack">
      <dl className="day-finances rounded-lg bg-[var(--paper)] px-4 py-3">
        <div><dt>Capacidade atual</dt><dd>{numbers.format(currentCapacity)} lugares</dd></div>
        <div><dt>Lugares a adicionar</dt><dd>{numbers.format(addedSeats)}</dd></div>
        <div><dt>Capacidade após todas as etapas</dt><dd>{numbers.format(currentCapacity + addedSeats)} lugares</dd></div>
      </dl>
      <div className="grid gap-2">
        <div>
          <h3 className="font-semibold">Etapas por área</h3>
          <p className="muted text-sm">Aprove as áreas em qualquer ordem. Cada etapa compromete verba de Operações e é paga na entrega.</p>
          <p className="muted text-sm">Os lugares entram em uso na entrega da etapa. O estádio sobe de nível quando todas as áreas são concluídas.</p>
        </div>
        {areas.map(({ key, title, interventions, costCents, durationDays, addedSeats, dueDate, completedOn }, index) => {
          const status = completedOn ? 'Entregue' : dueDate ? 'Em andamento' : 'Disponível';
          return (
            <details key={key} open={index === 0} className="rounded-lg border border-border">
              <summary className="cursor-pointer px-4 py-3">
                <strong>{title}</strong>
                <span className="muted ml-3 text-sm">{status} · {money(costCents)}{addedSeats > 0 && ` · +${numbers.format(addedSeats)} lugares`}</span>
              </summary>
              <div className="grid gap-2 border-t border-border p-4">
                <p className="muted text-sm">
                  {completedOn ? <>Entregue em <time dateTime={completedOn}>{gameDate(completedOn)}</time></> : dueDate
                    ? <>Entrega prevista para <time dateTime={dueDate}>{gameDate(dueDate)}</time></> : <>Prazo da etapa de {days(durationDays)}</>}
                </p>
                {!dueDate && <ManagementAction key={`${key}:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
                  action="facility" choice={`stage:${key}`} entityId={facilityId} label="Aprovar etapa" />}
              </div>
              <ul className="divide-y divide-border border-t border-border px-4">
                {interventions.map(({ title, costCents, durationDays, addedSeats, benefit, supporterImpact }) => (
                  <li key={title} className="grid gap-2 py-3">
                    <div>
                      <h4 className="font-semibold">{title}</h4>
                      <p className="muted text-sm">{money(costCents)} · {days(durationDays)}{addedSeats !== null && ` · +${numbers.format(addedSeats)} lugares`}</p>
                    </div>
                    <dl className="grid gap-2 text-sm sm:grid-cols-2 sm:gap-4">
                      <div><dt className="font-medium">Benefício esperado</dt><dd className="muted">{benefit}</dd></div>
                      <div><dt className="font-medium">Experiência do torcedor</dt><dd className="muted">{supporterImpact}</dd></div>
                    </dl>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
    </div>
  );
}
