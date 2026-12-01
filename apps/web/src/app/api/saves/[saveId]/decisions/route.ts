import type { DecisionSummary } from '@jogo/api-client';
import { ApiError, apiRequest } from '@/lib/api/client';
import { checkOrigin, errorResponse, jsonResponse, readJson } from '@/lib/api/route';
import { getToken } from '@/lib/session/session';

export async function POST(request: Request, { params }: { params: Promise<{ saveId: string }> }) {
  try {
    checkOrigin(request);
    const token = await getToken();
    if (!token) throw new ApiError(401, 'AUTH_REQUIRED', 'Entre para continuar.');
    const { saveId } = await params;
    const decision = await apiRequest<DecisionSummary>(`/saves/${encodeURIComponent(saveId)}/decisions`, {
      token, body: await readJson(request), idempotencyKey: request.headers.get('Idempotency-Key') ?? undefined,
    });
    return jsonResponse(decision);
  } catch (error) {
    return errorResponse(error);
  }
}
