import { CharacterCreation } from '@/components/CharacterCreation';

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <CharacterCreation>{children}</CharacterCreation>;
}
