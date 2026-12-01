'use client';

import type { CreateSave, SaveSummary } from '@jogo/api-client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { submitJson } from '@/lib/api/form';

export function CreateSaveForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    const fields = new FormData(event.currentTarget);
    const newSave: CreateSave = { name: String(fields.get('name') ?? '').trim() };
    try {
      const save = await submitJson<SaveSummary>('/api/saves', newSave);
      router.push(`/saves/${encodeURIComponent(save.id)}`);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível criar o jogo.');
      setBusy(false);
    }
  }

  return (
    <form className="stack" method="post" onSubmit={submit}>
      <label className="field">
        Nome do jogo
        <input name="name" minLength={2} maxLength={80} placeholder="Ex.: Meu primeiro mandato" required />
      </label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Criando…' : 'Criar novo jogo'}</button>
    </form>
  );
}
