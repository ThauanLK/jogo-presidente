import 'server-only';
import type { ApiErrorBody } from '@jogo/api-client';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export async function apiRequest<T>(path: string, options: { token?: string; body?: unknown; idempotencyKey?: string } = {}): Promise<T> {
  const baseUrl = process.env.API_URL ?? 'http://localhost:3001';
  const headers = new Headers({ Accept: 'application/json' });
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey);

  let response: Response;
  try {
    response = await fetch(new URL(`/api/v1${path}`, baseUrl), {
      method: options.body === undefined ? 'GET' : 'POST',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(502, 'API_UNAVAILABLE', 'O serviço está indisponível no momento.');
  }

  if (!response.ok) {
    if (response.status >= 500) {
      throw new ApiError(502, 'API_UNAVAILABLE', 'O serviço está indisponível no momento.');
    }
    const error = await response.json().catch(() => ({})) as ApiErrorBody;
    const message = Array.isArray(error.message) ? error.message[0] : error.message;
    throw new ApiError(response.status, error.code ?? 'REQUEST_FAILED', message ?? 'Não foi possível concluir a solicitação.');
  }
  return response.json() as Promise<T>;
}
