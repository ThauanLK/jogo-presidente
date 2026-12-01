'use client';

import type { Credentials } from '@jogo/api-client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { submitJson } from '@/lib/api/form';

export function CredentialsForm() {
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    const fields = new FormData(event.currentTarget);
    const credentials: Credentials = {
      email: String(fields.get('email') ?? ''),
      password: String(fields.get('password') ?? ''),
    };
    try {
      await submitJson(`/api/auth/${register ? 'register' : 'login'}`, credentials);
      router.replace('/saves');
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível entrar.');
      setBusy(false);
    }
  }

  return (
    <form className="stack" method="post" onSubmit={submit}>
      <h1>{register ? 'Criar uma conta' : 'Entrar'}</h1>
      <label className="field">
        E-mail
        <input name="email" type="email" autoComplete="username" maxLength={254} required />
      </label>
      <label className="field">
        Senha
        <input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
          minLength={10} maxLength={128} aria-describedby={register ? 'password-length' : undefined} required />
        {register && <span className="muted text-sm" id="password-length">Use pelo menos 10 caracteres.</span>}
      </label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="primary-button" type="submit" disabled={busy}>
        {busy ? 'Aguarde…' : register ? 'Criar conta' : 'Entrar'}
      </button>
      <button className="text-link self-start" type="button" disabled={busy} onClick={() => {
        setRegister(!register);
        setError('');
      }}>
        {register ? 'Já tenho uma conta' : 'Criar uma conta'}
      </button>
    </form>
  );
}
