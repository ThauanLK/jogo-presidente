'use client';

import { useId, useState } from 'react';
import type { PresidentialCommand } from '@jogo/api-client';
import { money } from '@/lib/format';
import { DecisionSubmission } from './decision-form';

export function ManagementAction({ saveId, revision, requestId, action, choice, entityId, label, amountLabel, suggestedCents, maxAmountCents, disabled }: {
  saveId: string; revision: number; requestId: string; action: PresidentialCommand['action']; choice: string; entityId?: string;
  label: string; amountLabel?: string; suggestedCents?: string; maxAmountCents?: string; disabled?: boolean;
}) {
  const errorId = useId();
  const suggestion = BigInt(suggestedCents ?? 0);
  const maximum = maxAmountCents === undefined ? undefined : BigInt(maxAmountCents);
  const [digits, setDigits] = useState(() => suggestion > 0n && (maximum === undefined || suggestion <= maximum) ? suggestion.toString() : '');
  const amount = BigInt(digits || '0');
  const exceedsLimit = maximum !== undefined && amount > maximum;
  return (
    <DecisionSubmission saveId={saveId} revision={revision} requestId={requestId} action={action} submitLabel={label}
      disabled={disabled || Boolean(amountLabel && (amount === 0n || exceedsLimit))}
      fields={() => ({ choice, entityId, ...(amountLabel ? { amountCents: amount.toString() } : {}) })}>
      {amountLabel && (
        <label className="field">{amountLabel}
          <input name="amount" inputMode="numeric" placeholder="R$ 0,00" value={digits ? money(digits) : ''} required
            aria-invalid={exceedsLimit} aria-describedby={exceedsLimit ? errorId : undefined}
            onChange={(event) => {
              const next = event.target.value.replace(/\D/g, '').replace(/^0+/, '');
              if (next.length <= 12) setDigits(next);
            }} />
          {exceedsLimit && maximum !== undefined && <span className="form-error text-sm" id={errorId}>Limite de {money(maximum.toString())}.</span>}
        </label>
      )}
    </DecisionSubmission>
  );
}
