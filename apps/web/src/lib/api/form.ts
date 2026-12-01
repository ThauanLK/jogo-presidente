import type { ApiErrorBody } from '@jogo/api-client';

export class FormRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function submitJson<T>(path: string, body: unknown, headers?: Record<string, string>): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as ApiErrorBody;
    const message = Array.isArray(payload.message) ? payload.message[0] : payload.message;
    throw new FormRequestError(response.status, message ?? 'Não foi possível concluir. Tente novamente.');
  }
  return response.json() as Promise<T>;
}
