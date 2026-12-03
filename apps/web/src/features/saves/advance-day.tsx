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
  const [progress, setProgress] = useState('');

  function refresh() {
    startRefresh(() => router.refresh());
  }

  async function advance(days = 1) {
    if (sending || refreshing) return;
    setSending(true);
    setError('');
    let command: AdvanceTurn = { expectedDate: save.currentDate, expectedRevision: save.revision };
    try {
      const endpoint = `/api/saves/${encodeURIComponent(save.id)}/turns/advance`;
      const suffix = Number.parseInt(requestId.slice(-2), 16);
      for (let index = 0; index < days; index++) {
        if (days > 1) setProgress(`Dia ${index + 1} de ${days}`);
        const key = requestId.slice(0, -2) + (suffix ^ index).toString(16).padStart(2, '0');
        const result = await submitJson<TurnSummary>(endpoint, command, { 'Idempotency-Key': key });
        if (result.renewalAvailable) {
          router.push(`/saves/${encodeURIComponent(save.id)}/clube`);
          router.refresh();
          return;
        }
        command = { expectedDate: result.currentDate, expectedRevision: result.revision };
      }
      refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível avançar o dia.');
      setStale(failure instanceof FormRequestError && failure.status === 409);
      if (command.expectedRevision !== save.revision) refresh();
    } finally {
      setSending(false);
      setProgress('');
    }
  }

  return (
    <div className="grid justify-items-start gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <button className="primary-button" type="button" onClick={stale ? refresh : () => advance()} disabled={sending || refreshing}>
          {sending || refreshing ? 'Processando…' : stale ? 'Atualizar jogo' : 'Avançar dia'}
        </button>
        {!stale && <button className="text-link disabled:opacity-60" type="button" onClick={() => advance(30)} disabled={sending || refreshing}>Avançar 30 dias</button>}
      </div>
      {progress && <p role="status" className="muted text-sm">{progress}</p>}
      {error && <p role="alert" className="form-error text-sm">{error}</p>}
    </div>
  );
}
