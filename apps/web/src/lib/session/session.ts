import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const sessionCookie = 'presidencia_session';

export function appOrigin(): string {
  return new URL(process.env.APP_ORIGIN ?? 'http://localhost:3000').origin;
}

export function cookieOptions(maxAge: number) {
  return { httpOnly: true, sameSite: 'lax' as const, secure: appOrigin().startsWith('https:'), path: '/', maxAge };
}

export async function getToken() {
  return (await cookies()).get(sessionCookie)?.value;
}

export async function requireToken() {
  const token = await getToken();
  if (!token) redirect('/login');
  return token;
}
