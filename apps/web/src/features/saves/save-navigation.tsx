'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { areas } from './areas';

export function SaveNavigation({ saveId }: { saveId: string }) {
  const pathname = usePathname();
  const base = `/saves/${saveId}`;
  const links = [{ slug: '', title: 'Visão geral' }, ...areas];

  return (
    <nav aria-label="Áreas do clube">
      <ul className="section-nav">
        {links.map(({ slug, title }) => {
          const href = slug ? `${base}/${slug}` : base;
          return <li key={href}><Link href={href} aria-current={pathname === href ? 'page' : undefined}>{title}</Link></li>;
        })}
      </ul>
    </nav>
  );
}
