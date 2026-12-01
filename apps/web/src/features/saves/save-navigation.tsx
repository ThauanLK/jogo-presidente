'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { areas } from './areas';

export function SaveNavigation({ saveId, unreadMessages }: { saveId: string; unreadMessages: number }) {
  const pathname = usePathname();
  const base = `/saves/${saveId}`;
  const links = [{ slug: '', title: 'Visão geral' }, { slug: 'caixa-de-entrada', title: 'Caixa de Entrada' }, ...areas];

  return (
    <nav aria-label="Áreas do clube">
      <ul className="section-nav">
        {links.map(({ slug, title }) => {
          const href = slug ? `${base}/${slug}` : base;
          return <li key={href}>
            <Link href={href} aria-current={pathname === href ? 'page' : undefined}>
              {title}
              {slug === 'caixa-de-entrada' && unreadMessages > 0 && (
                <span className="inbox-count" aria-label={unreadMessages === 1 ? '1 mensagem não lida' : `${unreadMessages} mensagens não lidas`}>
                  {unreadMessages}
                </span>
              )}
            </Link>
          </li>;
        })}
      </ul>
    </nav>
  );
}
