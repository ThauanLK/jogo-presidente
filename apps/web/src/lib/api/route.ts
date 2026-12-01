import 'server-only';
import { NextResponse } from 'next/server';
import { appOrigin } from '@/lib/session/session';
import { ApiError } from './client';

export function checkOrigin(request: Request) {
  if (request.headers.get('origin') !== appOrigin()) {
    throw new ApiError(403, 'INVALID_ORIGIN', 'A origem da solicitação é inválida.');
  }
}

export async function readJson(request: Request): Promise<unknown> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_INPUT', 'Revise os campos enviados.');
  }
  return body;
}

export function jsonResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) return jsonResponse({ code: error.code, message: error.message }, error.status);
  console.error(error);
  return jsonResponse({ code: 'UNEXPECTED_ERROR', message: 'Não foi possível concluir a solicitação.' }, 500);
}
