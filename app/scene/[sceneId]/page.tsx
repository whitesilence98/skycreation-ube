import { GameSceneShell } from '@/components/scenes/GameSceneShell';

export default async function ScenePage({
  params,
}: {
  params: Promise<{ sceneId: string }>;
}) {
  const { sceneId } = await params;
  return <GameSceneShell sceneId={sceneId} />;
}
