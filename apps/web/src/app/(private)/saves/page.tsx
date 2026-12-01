import Link from 'next/link';
import type { Metadata } from 'next';
import { Brand } from '@/components/brand';
import { CreateSaveForm } from '@/features/saves/create-save-form';
import { listSaves } from '@/lib/api/saves';
import { gameDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Jogos salvos' };

export default async function SavesPage() {
  const saves = await listSaves();
  return (
    <>
      <header className="top-bar">
        <div className="page-width flex items-center justify-between gap-4">
          <Brand />
          <form action="/api/auth/logout" method="post"><button className="text-link" type="submit">Sair</button></form>
        </div>
      </header>
      <main className="page-width content stack">
        <h1>Jogos salvos</h1>
        <div className="saves-grid">
          <section className="panel stack">
            <h2>Continuar um jogo</h2>
            {saves.length === 0 ? <p className="muted">Nenhum jogo salvo.</p> : (
              <ul className="divide-y divide-border">
                {saves.map((save) => (
                  <li key={save.id}>
                    <Link className="save-link" href={`/saves/${save.id}`}>
                      <span><strong>{save.name}</strong><span className="muted block">{save.clubName}</span></span>
                      <time className="muted text-sm" dateTime={save.currentDate}>{gameDate(save.currentDate)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel stack">
            <h2>Novo mandato</h2>
            <p className="muted">Assuma o União do Vale no início da Liga Regional.</p>
            <CreateSaveForm />
          </section>
        </div>
      </main>
    </>
  );
}
