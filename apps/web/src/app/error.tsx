'use client';

import Link from 'next/link';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="auth-page">
      <div className="panel auth-panel stack">
        <h1>Erro ao carregar a página</h1>
        <p className="muted">Tente carregar a página novamente.</p>
        <button className="primary-button" onClick={reset}>Tentar novamente</button>
        <Link className="text-link" href="/saves">Voltar aos jogos salvos</Link>
      </div>
    </main>
  );
}
