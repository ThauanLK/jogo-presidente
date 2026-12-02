'use client';

import type { DecisionSummary, PresidentialCommand } from '@jogo/api-client';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { FormRequestError, submitJson } from '@/lib/api/form';

interface DecisionSubmissionProps {
  saveId: string;
  revision: number;
  requestId: string;
  action: PresidentialCommand['action'];
  submitLabel: string;
  disabled?: boolean;
  fields: (form: FormData) => Omit<PresidentialCommand, 'expectedRevision' | 'action'>;
  children: ReactNode;
}

interface DecisionFormProps extends Omit<DecisionSubmissionProps, 'fields' | 'children'> {
  options: { id: string; label: string }[];
  choiceLabel: string;
  eventId?: string;
  entityId?: string;
}

export function cents(input: string): string {
  const match = /^([0-9]{1,10})(?:[,.]([0-9]{1,2}))?$/.exec(input.trim());
  if (!match) throw new Error('Informe um valor em reais, por exemplo 50000,00.');
  const amount = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  if (amount === 0n) throw new Error('O valor deve ser maior que zero.');
  return amount.toString();
}

export function DecisionSubmission({ saveId, revision, requestId, action, submitLabel, disabled, fields, children }: DecisionSubmissionProps) {
  const router = useRouter();
  const [attemptKey] = useState(requestId);
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const busy = sending || refreshing;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale || disabled) return;
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const command: PresidentialCommand = { expectedRevision: revision, action, ...fields(form) };
      setSending(true);
      await submitJson<DecisionSummary>(`/api/saves/${encodeURIComponent(saveId)}/decisions`, command, { 'Idempotency-Key': attemptKey });
      startRefresh(() => router.refresh());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível registrar a decisão.');
      setStale(failure instanceof FormRequestError && failure.status === 409);
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="grid justify-items-start gap-3" onSubmit={submit}>
      {children && <fieldset className="grid w-full min-w-0 gap-3" disabled={busy || stale}>{children}</fieldset>}
      {stale ? (
        <button type="button" className="primary-button" disabled={busy} onClick={() => startRefresh(() => router.refresh())}>
          Atualizar jogo
        </button>
      ) : <button className="primary-button" type="submit" disabled={busy || disabled}>{busy ? 'Processando…' : submitLabel}</button>}
      {error && <p role="alert" className="form-error text-sm">{error}</p>}
    </form>
  );
}

export function DecisionForm({ options, choiceLabel, eventId, entityId, ...props }: DecisionFormProps) {
  return (
    <DecisionSubmission {...props} fields={(form) => ({ choice: String(form.get('choice') ?? ''), eventId, entityId })}>
      <label className="field">
        {choiceLabel}
        <select name="choice" required defaultValue="">
          <option value="" disabled>Selecione</option>
          {options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
    </DecisionSubmission>
  );
}
