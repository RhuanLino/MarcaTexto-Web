'use client';

/* Importar um backup JSON do Marca-Texto para a conta (POST /api/me/data/import).
   Backups da versão antiga podem ter vários perfis: a pessoa escolhe qual. */

import { useState } from 'react';
import { Store, type BackupProfile } from '@/lib/store';
import { Timer } from '@/lib/timer';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import { useDialogs } from './Dialogs';
import { Icon } from './Icon';
import { Modal } from './ui';

export function ImportBackupButton({ label = 'Restaurar backup', className = 'btn', onDone }: { label?: string; className?: string; onDone?: () => void }) {
  const dialogs = useDialogs();
  const [choices, setChoices] = useState<BackupProfile[] | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (p: BackupProfile) => {
    const ok = await dialogs.confirm(
      'Importar os dados de ' + p.name + '? Tudo o que a sua conta tem hoje (planos, sessões, revisões, redações) será substituído pelo backup.',
      { danger: true, ok: 'Importar e substituir' },
    );
    if (!ok) return;
    setBusy(true);
    try {
      Timer.reset();
      await Store.importBackup(p.data);
      toast('Backup importado.', 'ok');
      onDone?.();
    } catch (err) {
      toast('Não foi possível importar: ' + (err as Error).message, 'bad');
    }
    setBusy(false);
  };

  const pick = async () => {
    const file = await U.pickFile('.json,application/json');
    if (!file) return;
    let list: BackupProfile[];
    try { list = Store.backupProfiles(file.text); } catch (err) { toast((err as Error).message, 'bad'); return; }
    if (list.length === 1) run(list[0]);
    else setChoices(list);
  };

  return (
    <>
      <button className={className} type="button" disabled={busy} onClick={pick}><Icon name="upload" />{busy ? 'Importando...' : label}</button>
      {choices && (
        <Modal title="Qual perfil importar?" onClose={() => setChoices(null)}>
          <p className="small" style={{ marginTop: 0 }}>Este backup tem mais de um perfil. Cada conta guarda os dados de uma pessoa: escolha o seu. Quem usava outro perfil pode criar a própria conta e importar o mesmo arquivo.</p>
          <ul className="list">
            {choices.map((p) => (
              <li key={p.id}>
                <div className="grow">
                  <div className="title">{p.name}</div>
                  <div className="meta">{U.plural((p.data.plans || []).length, 'plano', 'planos')}, {U.plural((p.data.sessions || []).length, 'sessão', 'sessões')}</div>
                </div>
                <button className="btn sm primary" onClick={() => { setChoices(null); run(p); }}>Importar</button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}
