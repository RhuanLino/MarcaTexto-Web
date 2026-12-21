import { Suspense } from 'react';
import { RedacaoEditor } from '@/components/views/RedacaoEditor';

export const metadata = { title: 'Redação' };

/* As redações vêm da API depois do login, então o id não é conhecido no build.
   O parâmetro é lido dentro do Suspense, e o resto da página continua estático. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <RedacaoEditor params={params} />
    </Suspense>
  );
}
