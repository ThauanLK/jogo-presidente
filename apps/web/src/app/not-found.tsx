import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="auth-page">
      <div className="panel auth-panel stack">
        <h1>Página não encontrada</h1>
        <Link className="text-link" href="/saves">Voltar aos jogos salvos</Link>
      </div>
    </main>
  );
}
