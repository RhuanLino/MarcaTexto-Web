'use client';

/* Boas-vindas: primeiro perfil, primeiro plano e escolha de perfil */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { EMOJIS, PROFILE_COLORS, Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import { pickFile } from '@/lib/utils';
import { useDialogs } from './Dialogs';
import { Icon } from './Icon';
import { Avatar, EmojiPick, Swatches } from './ui';

/* onDone: chamado quando a pessoa termina (ou pula) a criação do plano */
export function Onboarding({ onDone }: { onDone: () => void }) {
  useStore();
  const [step, setStep] = useState<'auto' | 'plan'>('auto');
  const locals = Store.localProfiles();
  if (step === 'plan' && Store.me) return <PlanStep onDone={onDone} />;
  if (locals.length && !Store.me) return <Picker onDone={onDone} />;
  return <ProfileStep onCreated={() => setStep('plan')} onImported={onDone} />;
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="onboard"><div className="onboard-card">{children}</div></div>;
}

function ProfileStep({ onCreated, onImported }: { onCreated: () => void; onImported: () => void }) {
  const [f, setF] = useState({ name: '', emoji: EMOJIS[0], color: PROFILE_COLORS[0] });
  return (
    <Card>
      <div className="brand" style={{ padding: '0 0 18px', color: 'var(--ink)' }}><span className="brand-mark" /><span className="brand-name">Marca-Texto</span></div>
      <h1>Seu controle de estudos para concursos</h1>
      <p className="lead">Crie seu perfil para começar. Depois você pode adicionar outra pessoa e competir para ver quem estuda mais.</p>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        if (!f.name.trim()) return;
        const p = Store.createProfile(f);
        Store.setActive(p.id);
        onCreated();
      }}>
        <label className="field"><span>Seu nome</span><input className="input" required placeholder="Ex.: João" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <div className="field"><span>Ícone</span><EmojiPick value={f.emoji} onChange={(emoji) => setF({ ...f, emoji })} /></div>
        <div className="field"><span>Cor</span><Swatches value={f.color} colors={PROFILE_COLORS} onChange={(color) => setF({ ...f, color })} /></div>
        <button className="btn primary lg" type="submit">Criar perfil e continuar</button>
        <button className="btn ghost" type="button" onClick={async () => {
          const file = await pickFile('.json,application/json');
          if (!file) return;
          try { Store.importAll(file.text); toast('Backup importado.', 'ok'); onImported(); }
          catch (err) { toast((err as Error).message, 'bad'); }
        }}>Já tenho um backup: importar arquivo</button>
      </form>
    </Card>
  );
}

function PlanStep({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ name: '', banca: '', examDate: '', example: true });
  return (
    <Card>
      <h1>Qual concurso você vai estudar?</h1>
      <p className="lead">O plano guarda o edital, as disciplinas e o seu ciclo de estudos. Você pode ter vários planos e trocar quando quiser.</p>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        if (!f.name.trim()) return;
        const plan = Store.addPlan(f);
        if (f.example) Store.loadExample(plan.id);
        router.push(f.example ? '/painel' : '/edital');
        onDone();
      }}>
        <label className="field"><span>Nome do plano</span><input className="input" required placeholder="Ex.: INSS, Técnico do Seguro Social" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <div className="form-grid">
          <label className="field"><span>Banca</span><input className="input" placeholder="Ex.: CEBRASPE" value={f.banca} onChange={(e) => setF({ ...f, banca: e.target.value })} /></label>
          <label className="field"><span>Data da prova</span><input className="input" type="date" value={f.examDate} onChange={(e) => setF({ ...f, examDate: e.target.value })} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={f.example} onChange={(e) => setF({ ...f, example: e.target.checked })} /> Preencher com um edital de exemplo para testar (dá para apagar depois)</label>
        <button className="btn primary lg" type="submit">Criar plano</button>
        <button className="btn ghost" type="button" onClick={() => { router.push('/painel'); onDone(); }}>Pular por enquanto</button>
      </form>
    </Card>
  );
}

function Picker({ onDone }: { onDone: () => void }) {
  const dialogs = useDialogs();
  return (
    <Card>
      <h1>Quem vai estudar agora?</h1>
      <p className="lead">Escolha o seu perfil.</p>
      <div className="profile-cards">
        {Store.localProfiles().map((p) => (
          <button key={p.id} className="profile-card" onClick={async () => { if (await dialogs.askPin(p)) { Store.setActive(p.id); onDone(); } }}>
            <Avatar p={p} size="lg" />{p.name}
          </button>
        ))}
      </div>
      <button className="btn" onClick={() => dialogs.openProfile(null, (np) => { Store.setActive(np.id); onDone(); })}><Icon name="plus" />Novo perfil</button>
    </Card>
  );
}
