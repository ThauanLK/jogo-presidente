'use client';

import type { AdvanceTurn, SaveSummary, TurnSummary } from '@jogo/api-client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { FormRequestError, submitJson } from '@/lib/api/form';

export function AdvanceDay({ save, requestId }: {
  save: Pick<SaveSummary, 'id' | 'currentDate' | 'revision'>;
  requestId: string;
}) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);

  function refresh() {
    startRefresh(() => router.refresh());
  }

  async function advance() {
    if (sending || refreshing) return;
    setSending(true);
    setError('');
    try {
      const command: AdvanceTurn = { expectedDate: save.currentDate, expectedRevision: save.revision };
      await submitJson<TurnSummary>(`/api/saves/${encodeURIComponent(save.id)}/turns/advance`, command, {
        'Idempotency-Key': requestId,
      });
      refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível avançar o dia.');
      setStale(failure instanceof FormRequestError && failure.status === 409);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid justify-items-start gap-2">
      <button className="primary-button" type="button" onClick={stale ? refresh : advance} disabled={sending || refreshing}>
        {sending || refreshing ? 'Processando…' : stale ? 'Atualizar jogo' : 'Avançar dia'}
      </button>
      {error && <p role="alert" className="form-error text-sm">{error}</p>}
    </div>
  );
}
