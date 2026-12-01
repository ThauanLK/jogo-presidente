import { randomUUID } from 'node:crypto';
import type { MessageCategory } from '@jogo/api-client';
import type { Metadata } from 'next';
import Link from 'next/link';
import { InboxList } from '@/features/saves/inbox-list';
import { messageCategories } from '@/features/saves/message-categories';
import { getInbox } from '@/lib/api/saves';

export const metadata: Metadata = { title: 'Caixa de Entrada' };

export default async function InboxPage({ params, searchParams }: {
  params: Promise<{ saveId: string }>;
  searchParams: Promise<{ category?: string | string[]; page?: string | string[] }>;
}) {
  const [{ saveId }, query] = await Promise.all([params, searchParams]);
  const category = typeof query.category === 'string' && Object.hasOwn(messageCategories, query.category) ? query.category as MessageCategory : undefined;
  const requestedPage = typeof query.page === 'string' ? Number(query.page) : 1;
  const { messages, unreadCount, revision, page, pageCount } = await getInbox(saveId, category,
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);
  const base = `/saves/${encodeURIComponent(saveId)}/caixa-de-entrada`;
  const href = (filter?: MessageCategory, number = 1) => {
    const params = new URLSearchParams();
    if (filter) params.set('category', filter);
    if (number > 1) params.set('page', String(number));
    return params.size ? `${base}?${params}` : base;
  };

  return (
    <>
      <div className="stack heading-stack">
        <h1>Caixa de Entrada</h1>
        <p className="muted" aria-live="polite">{unreadCount === 1 ? '1 mensagem não lida' : `${unreadCount} mensagens não lidas`}</p>
      </div>
      <nav aria-label="Filtrar mensagens" className="inbox-filters">
        <Link href={href()} aria-current={!category ? 'page' : undefined}>Todas</Link>
        {Object.entries(messageCategories).map(([id, label]) => (
          <Link href={href(id as MessageCategory)} aria-current={category === id ? 'page' : undefined} key={id}>{label}</Link>
        ))}
      </nav>
      {messages.length ? <InboxList key={`${saveId}:${category ?? 'all'}:${page}`} saveId={saveId} revision={revision} messages={messages}
        requestIds={Object.fromEntries(messages.filter(({ decision }) => decision).map(({ id }) => [id, randomUUID()]))} /> : (
        <p className="panel muted">Nenhuma mensagem nesta categoria.</p>
      )}
      {pageCount > 1 && <nav aria-label="Páginas da Caixa de Entrada" className="flex flex-wrap items-center gap-4">
        {page > 1 && <Link className="text-link" href={href(category, page - 1)}>Anterior</Link>}
        <span className="muted">Página {page} de {pageCount}</span>
        {page < pageCount && <Link className="text-link" href={href(category, page + 1)}>Próxima</Link>}
      </nav>}
    </>
  );
}
