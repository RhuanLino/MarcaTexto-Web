import { Suspense } from 'react';
import { FlashStudy } from '@/components/views/FlashStudy';

export const metadata = { title: 'Estudar flashcards' };

/* Os baralhos vêm da API depois do login, então o id não é conhecido no build.
   O parâmetro é lido dentro do Suspense, como em /redacoes/[id]. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <FlashStudy params={params} />
    </Suspense>
  );
}
