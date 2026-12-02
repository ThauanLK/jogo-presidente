import { randomUUID } from 'node:crypto';
import type { CommercialManagement } from '@jogo/api-client';
import { gameDate, money } from '@/lib/format';
import { DecisionForm } from './decision-form';
import { ManagementAction } from './management-action';

const sponsorStatus: Record<string, string> = { active: 'Vigente', renewed: 'Renovado', expired: 'Encerrado' };
const months = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const numbers = new Intl.NumberFormat('pt-BR');

export function CommercialManagementPanel({ saveId, commercial }: { saveId: string; commercial: CommercialManagement }) {
  const { revision, sponsor, offers, sponsorshipHistory, plans, members, plan, membershipHistory } = commercial;
  const currentPlan = plans.find((item) => item.key === plan);
  return (
    <>
      <section className="panel stack" id="patrocinio">
        <div>
          <h2>Patrocínio</h2>
          <p className="muted text-sm">O repasse entra no caixa no dia 1. A renovação abre nos 60 dias anteriores ao vencimento.</p>
        </div>
        {sponsor && <div className="grid gap-2">
          <strong>{sponsor.name}</strong>
          <p>{money(sponsor.monthlyCents)} por mês · Vigente até {gameDate(sponsor.endsOn)}</p>
          {sponsor.canRenew && <ManagementAction key={`sponsor-renew:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
            action="sponsor" choice="renew" label="Renovar patrocínio" />}
        </div>}
        {offers.length > 0 && <ul className="divide-y divide-border">
          {offers.map(({ key, name, monthlyCents, negotiated }) => (
            <li className="overview-row" key={key}>
              <div>
                <strong>{name}</strong>
                <p className="muted text-sm">{money(monthlyCents)} por mês · {negotiated ? 'Contraproposta' : 'Proposta inicial'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!negotiated && <ManagementAction key={`negotiate:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
                  action="sponsor" choice={`negotiate:${key}`} label="Negociar" />}
                <ManagementAction key={`sign:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
                  action="sponsor" choice={`sign:${key}`} label="Assinar" />
              </div>
            </li>
          ))}
        </ul>}
        {sponsorshipHistory.length > 0 && <details className="border-t border-border pt-3">
          <summary className="cursor-pointer font-semibold">Histórico de patrocínio</summary>
          <ul className="mt-3 divide-y divide-border">
            {sponsorshipHistory.map(({ id, name, status, startsOn, endsOn, closedOn, monthlyCents }) => (
              <li className="overview-row" key={id}>
                <div><strong>{name} · {sponsorStatus[status]}</strong><p className="muted text-sm">{gameDate(startsOn)} até {gameDate(closedOn ?? endsOn)}</p></div>
                <span>{money(monthlyCents)} por mês</span>
              </li>
            ))}
          </ul>
        </details>}
      </section>
      <section className="panel stack">
        <div>
          <h2>Sócio-torcedor</h2>
          <p className="muted text-sm">O apoio da torcida e o plano escolhido influenciam a evolução do número de sócios.</p>
        </div>
        {currentPlan && <dl className="day-finances">
          <div><dt>Plano ativo</dt><dd>{currentPlan.name} · {money(currentPlan.feeCents)} por mês</dd></div>
          <div><dt>Sócios ativos</dt><dd>{numbers.format(members)}</dd></div>
        </dl>}
        <DecisionForm key={`membership:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
          action="membership" choiceLabel="Plano de sócio-torcedor" submitLabel={currentPlan ? 'Alterar plano' : 'Lançar programa'}
          options={plans.filter(({ key }) => key !== plan).map(({ key, name, feeCents }) => ({ id: key, label: `${name} · ${money(feeCents)} por mês` }))} />
        {membershipHistory.length > 0 && <details className="border-t border-border pt-3">
          <summary className="cursor-pointer font-semibold">Histórico do programa</summary>
          <ul className="mt-3 divide-y divide-border">
            {membershipHistory.map(({ month, plan, members, revenueCents, expenseCents }) => (
              <li className="overview-row" key={month}>
                <div>
                  <strong>{months.format(new Date(month))}</strong>
                  <p className="muted text-sm">{plans.find(({ key }) => key === plan)?.name} · {numbers.format(members)} sócios</p>
                </div>
                <span>Receita {money(revenueCents)} · Custo {money(expenseCents)}</span>
              </li>
            ))}
          </ul>
        </details>}
      </section>
    </>
  );
}
