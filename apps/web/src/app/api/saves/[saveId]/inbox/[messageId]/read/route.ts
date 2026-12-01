import type { ReadMessage } from '@jogo/api-client';
import { ApiError, apiRequest } from '@/lib/api/client';
import { checkOrigin, errorResponse, jsonResponse } from '@/lib/api/route';
import { getToken } from '@/lib/session/session';

export async function POST(request: Request, { params }: { params: Promise<{ saveId: string; messageId: string }> }) {
  try {
    checkOrigin(request);
    const token = await getToken();
    if (!token) throw new ApiError(401, 'AUTH_REQUIRED', 'Entre para continuar.');
    const { saveId, messageId } = await params;
    const result = await apiRequest<ReadMessage>(`/saves/${encodeURIComponent(saveId)}/inbox/${encodeURIComponent(messageId)}/read`, {
      token, body: {},
    });
    return jsonResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}
