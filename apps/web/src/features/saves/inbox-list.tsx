'use client';

import type { InboxMessage, ReadMessage } from '@jogo/api-client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { submitJson } from '@/lib/api/form';
import { gameDate, money } from '@/lib/format';
import { DecisionForm } from './decision-form';
import { points } from './decision-impact';
import { messageCategories } from './message-categories';

export function InboxList({ saveId, revision, messages, requestIds }: {
  saveId: string; revision: number; messages: InboxMessage[]; requestIds: Record<string, string>;
}) {
  const router = useRouter();
  const [opened, setOpened] = useState<string | null>(null);
  const [read, setRead] = useState<string[]>([]);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const [, startRefresh] = useTransition();

  async function open(message: InboxMessage) {
    if (opened === message.id) {
      setOpened(null);
      return;
    }
    setOpened(message.id);
    setError(null);
    if (message.readAt || read.includes(message.id)) return;
    try {
      await submitJson<ReadMessage>(`/api/saves/${encodeURIComponent(saveId)}/inbox/${encodeURIComponent(message.id)}/read`, {});
      setRead((previous) => previous.includes(message.id) ? previous : [...previous, message.id]);
      startRefresh(() => router.refresh());
    } catch (failure) {
      setError({ id: message.id, message: failure instanceof Error ? failure.message : 'Não foi possível atualizar a leitura.' });
    }
  }

  return (
    <ul className="inbox-list">
      {messages.map((message) => {
        const { id, title, gameDate: date, category, priority, decision } = message;
        const unread = !message.readAt && !read.includes(id);
        const active = opened === id;
        return (
          <li className="inbox-message" data-unread={unread} key={id}>
            <button className="inbox-toggle" type="button" aria-expanded={active} aria-controls={`message-${id}`} onClick={() => void open(message)}>
              <span>
                <span className={unread ? 'font-bold' : 'font-semibold'}>{title}</span>
                <span className="muted block text-sm">{messageCategories[category]} · <time dateTime={date}>{gameDate(date)}</time></span>
              </span>
              <span className="flex flex-wrap gap-2">
                {priority === 2 && <span className="message-badge urgent">Urgente</span>}
                {priority === 1 && <span className="message-badge">Importante</span>}
                {unread && <span className="message-badge">Nova</span>}
              </span>
            </button>
            <div id={`message-${id}`} className="inbox-body" hidden={!active}>
              <p>{message.message}</p>
              {error?.id === id && <p role="alert" className="form-error">{error.message}</p>}
              {decision?.answer ? <p className="muted">Resposta registrada. {decision.options.find(({ id }) => id === decision.answer)?.label}</p> : decision && (
                <>
                  <ul>
                    {decision.options.map((option) => <li className="overview-row" key={option.id}>
                      <strong>{option.label}</strong>
                      <span className="muted text-sm">{money(option.costCents)} · Torcida {points(option.fanChange)} · Diretoria {points(option.boardChange)}</span>
                    </li>)}
                  </ul>
                  <DecisionForm key={`${id}:${revision}`} saveId={saveId} revision={revision} requestId={requestIds[id]}
                    action="event" eventId={id} options={decision.options} choiceLabel="Resposta" submitLabel="Confirmar resposta" />
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
