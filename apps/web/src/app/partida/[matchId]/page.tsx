import type { ReactElement } from 'react';

import { PartidaClient } from './partida-client';

interface PartidaPageProps {
  // Next.js 15 App Router resolves `params` as a Promise in Server
  // Component page props; resolved here (before the client component ever
  // mounts) so `PartidaClient` receives a plain `matchId: string` prop
  // instead of needing `useParams()` — simpler to test and the recommended
  // App Router pattern for this Next version.
  params: Promise<{ matchId: string }>;
}

export default async function PartidaPage({ params }: PartidaPageProps): Promise<ReactElement> {
  const { matchId } = await params;
  return <PartidaClient matchId={matchId} />;
}
