import { useLocalSearchParams } from 'expo-router';

import { PromptComposer } from '@/features/composer';

export default function EditPromptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PromptComposer editId={String(id)} />;
}
