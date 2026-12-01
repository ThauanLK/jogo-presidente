import { redirect } from 'next/navigation';

export default async function LegacyDecisionsPage({ params }: { params: Promise<{ saveId: string }> }) {
  const { saveId } = await params;
  redirect(`/saves/${encodeURIComponent(saveId)}/financas`);
}
