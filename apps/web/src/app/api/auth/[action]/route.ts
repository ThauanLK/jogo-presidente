import type { AccessToken } from '@jogo/api-client';
import { NextResponse } from 'next/server';
import { ApiError, apiRequest } from '@/lib/api/client';
import { checkOrigin, errorResponse, jsonResponse, readJson } from '@/lib/api/route';
import { appOrigin, cookieOptions, sessionCookie } from '@/lib/session/session';

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  try {
    checkOrigin(request);
    const { action } = await context.params;
    if (action === 'logout') {
      const response = NextResponse.redirect(new URL('/login', appOrigin()), 303);
      response.headers.set('Cache-Control', 'private, no-store');
      response.cookies.set(sessionCookie, '', cookieOptions(0));
      return response;
    }
    if (action !== 'login' && action !== 'register') {
      throw new ApiError(404, 'ACTION_NOT_FOUND', 'Ação não encontrada.');
    }

    const session = await apiRequest<AccessToken>(`/auth/${action}`, { body: await readJson(request) });
    const response = jsonResponse({ ok: true }, action === 'register' ? 201 : 200);
    response.cookies.set(sessionCookie, session.accessToken, cookieOptions(session.expiresIn));
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
