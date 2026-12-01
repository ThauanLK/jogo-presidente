import type { Metadata } from 'next';
import { Brand } from '@/components/brand';
import { CredentialsForm } from '@/features/auth/credentials-form';

export const metadata: Metadata = { title: 'Entrar' };

export default function LoginPage() {
  return (
    <main className="auth-page">
      <section className="panel auth-panel stack" aria-label="Acesso à conta">
        <Brand />
        <CredentialsForm />
      </section>
    </main>
  );
}
