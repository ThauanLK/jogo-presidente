import { randomUUID } from 'node:crypto';
import type { FacilitiesManagement } from '@jogo/api-client';
import { gameDate, money } from '@/lib/format';
import { ManagementAction } from './management-action';
import { StadiumPlanning } from './stadium-planning';

export function FacilityManagement({ saveId, management }: { saveId: string; management: FacilitiesManagement }) {
  const { revision, facilities, projects } = management;
  return (
    <>
      {facilities.map(({ id, name, kind, level, quote, stadiumPlan }) => {
        const ongoing = projects.find(({ facilityId, stageName, completedOn }) => facilityId === id && stageName === null && !completedOn);
        return (
          <section className="panel stack" key={id}>
            <div><h2>{name}</h2><p className="muted">{kind} · Nível {level}</p></div>
            {ongoing && <p>{stadiumPlan ? 'Pacote completo em andamento' : 'Obra em andamento'} · {money(ongoing.costCents)} · Nível {ongoing.targetLevel} previsto para {gameDate(ongoing.dueDate)}.</p>}
            {stadiumPlan && <StadiumPlanning saveId={saveId} facilityId={id} revision={revision} plan={stadiumPlan} />}
            {quote && (
              <div>
                <p><strong>{stadiumPlan ? 'Pacote completo' : 'Ampliar'} para o nível {quote.targetLevel}</strong> · {money(quote.costCents)} · {quote.durationDays} dias de jogo</p>
                {!stadiumPlan && <p className="muted text-sm">{quote.effect}</p>}
                <p className="muted text-sm">A verba de Operações é comprometida na aprovação e o pagamento ocorre na entrega.</p>
              </div>
            )}
            {quote && <ManagementAction key={`${id}:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
              action="facility" choice="expand" entityId={id} label={stadiumPlan ? 'Aprovar pacote completo' : 'Aprovar obra'} />}
          </section>
        );
      })}
      {projects.length > 0 && (
        <section className="panel stack">
          <h2>Projetos</h2>
          <ul className="divide-y divide-border">
            {projects.map((project) => <li className="overview-row" key={project.id}>
              <div><strong>{project.facilityName}{project.stageName && ` · ${project.stageName}`} · Nível {project.targetLevel}</strong>
                <p className="muted text-sm">{project.completedOn ? `Entregue em ${gameDate(project.completedOn)}` : `Entrega prevista para ${gameDate(project.dueDate)}`}</p>
              </div><span>{money(project.costCents)}</span>
            </li>)}
          </ul>
        </section>
      )}
    </>
  );
}
