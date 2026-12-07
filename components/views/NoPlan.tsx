'use client';

import Link from 'next/link';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';

export function NoPlan({ msg }: { msg?: string }) {
  const dialogs = useDialogs();
  return (
    <div className="panel empty">
      <h3>Crie seu primeiro plano de estudos</h3>
      <p>{msg || 'Um plano reúne o concurso que você vai prestar, as disciplinas do edital e o seu ciclo de estudos.'}</p>
      <button className="btn primary" onClick={() => dialogs.openPlan()}><Icon name="plus" />Criar plano</button>
    </div>
  );
}

export function NoSubjects() {
  return (
    <div className="panel empty">
      <h3>Seu plano ainda não tem disciplinas</h3>
      <p>Cadastre as disciplinas e os tópicos do edital para registrar estudos e acompanhar o progresso.</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        <Link className="btn primary" href="/edital">Montar edital verticalizado</Link>
        <Link className="btn" href="/plano">Abrir plano</Link>
      </div>
    </div>
  );
}
