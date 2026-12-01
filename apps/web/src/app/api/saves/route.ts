import type { SaveSummary } from '@jogo/api-client';
import { ApiError, apiRequest } from '@/lib/api/client';
import { checkOrigin, errorResponse, jsonResponse, readJson } from '@/lib/api/route';
import { getToken } from '@/lib/session/session';

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const token = await getToken();
    if (!token) throw new ApiError(401, 'AUTH_REQUIRED', 'Entre para continuar.');
    const save = await apiRequest<SaveSummary>('/saves', { token, body: await readJson(request) });
    return jsonResponse(save, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
