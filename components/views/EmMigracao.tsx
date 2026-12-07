import Link from 'next/link';
import { viewById } from '@/lib/nav';

/* Tela ainda não portada para React. Mostra de onde vem o código original. */
export function EmMigracao({ id }: { id: string }) {
  const v = viewById(id);
  return (
    <div className="panel empty">
      <h3>{v?.label || id}: em migração para Next.js</h3>
      <p>
        Esta tela ainda não foi portada. O código original está em <code>js/views/{id}.js</code> na
        versão em HTML/JS. Os seus dados continuam salvos e aparecem aqui quando a tela for migrada.
      </p>
      <Link className="btn" href="/painel">Voltar ao painel</Link>
    </div>
  );
}
