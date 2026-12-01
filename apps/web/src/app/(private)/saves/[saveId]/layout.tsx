import Link from 'next/link';
import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';
import { SaveNavigation } from '@/features/saves/save-navigation';
import { getDashboard } from '@/lib/api/saves';

export default async function SaveLayout({ children, params }: { children: ReactNode; params: Promise<{ saveId: string }> }) {
  const { saveId } = await params;
  const save = await getDashboard(saveId);

  return (
    <>
      <header className="top-bar">
        <div className="page-width flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Brand />
          <div className="flex items-center gap-5">
            <Link className="text-link" href="/saves">Jogos salvos</Link>
            <form action="/api/auth/logout" method="post"><button className="text-link" type="submit">Sair</button></form>
          </div>
        </div>
      </header>
      <div className="page-width content save-grid">
        <aside className="save-sidebar">
          <div className="club-identity">
            <span className="club-mark" aria-hidden="true">UV</span>
            <div><strong>{save.clubName}</strong><p className="muted text-sm">{save.name}</p></div>
          </div>
          <SaveNavigation saveId={save.id} unreadMessages={save.unreadMessages} />
        </aside>
        <main className="stack min-w-0">{children}</main>
      </div>
    </>
  );
}
