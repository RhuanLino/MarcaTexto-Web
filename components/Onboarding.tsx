'use client';

/* Boas-vindas: entrar ou criar conta (Greefy API) e criar o primeiro plano */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { EMOJIS, PROFILE_COLORS, Store } from '@/lib/store';
import { toast } from '@/lib/toast';
import { ImportBackupButton } from './BackupImport';
import { EmojiPick, Swatches } from './ui';

function Card({ children }: { children: React.ReactNode }) {
  return <div className="onboard"><div className="onboard-card">{children}</div></div>;
}

function Brand() {
  return <div className="brand" style={{ padding: '0 0 18px', color: 'var(--ink)' }}><span className="brand-mark" /><span className="brand-name">Marca-Texto</span></div>;
}

/* onRegistered: conta nova, segue para o primeiro plano */
export function AuthScreen({ onRegistered }: { onRegistered: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '', emoji: EMOJIS[0], color: PROFILE_COLORS[0] });
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === 'register') {
      if (!f.name.trim()) { toast('Informe seu nome.', 'bad'); return; }
      if (f.password.length < 8) { toast('A senha precisa ter pelo menos 8 caracteres.', 'bad'); return; }
      if (f.password !== f.confirm) { toast('As senhas não conferem.', 'bad'); return; }
    }
    setBusy(true);
    try {
      if (mode === 'login') await Store.login(f.email, f.password);
      else { await Store.register({ name: f.name, email: f.email, password: f.password, emoji: f.emoji, color: f.color }); onRegistered(); }
    } catch (err) {
      toast((err as Error).message, 'bad');
      setBusy(false);
    }
  };

  return (
    <Card>
      <Brand />
      <h1>Seu controle de estudos para concursos</h1>
      <p className="lead">
        {mode === 'login'
          ? 'Entre com a sua conta. Os dados ficam guardados no servidor e aparecem em qualquer aparelho.'
          : 'Crie sua conta para começar. Depois você pode convidar outras pessoas pelo e-mail para competir.'}
      </p>
      {Store.error && <p className="small" style={{ color: 'var(--bad)', marginTop: -6 }}>{Store.error}</p>}
      <div className="seg" style={{ marginBottom: 14 }}>
        <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Entrar</button>
        <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>Criar conta</button>
      </div>
      <form className="stack" onSubmit={submit}>
        {mode === 'register' && (
          <label className="field"><span>Seu nome</span><input className="input" required placeholder="Ex.: João" autoComplete="name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
        )}
        <label className="field"><span>E-mail</span><input className="input" type="email" required autoComplete="email" autoFocus value={f.email} onChange={(e) => set({ email: e.target.value })} /></label>
        <label className="field"><span>Senha</span>
          <input className="input" type="password" required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 8 : undefined} value={f.password} onChange={(e) => set({ password: e.target.value })} />
          {mode === 'register' && <small>Pelo menos 8 caracteres.</small>}
        </label>
        {mode === 'register' && <>
          <label className="field"><span>Repita a senha</span><input className="input" type="password" required autoComplete="new-password" value={f.confirm} onChange={(e) => set({ confirm: e.target.value })} /></label>
          <div className="field"><span>Ícone</span><EmojiPick value={f.emoji} onChange={(emoji) => set({ emoji })} /></div>
          <div className="field"><span>Cor</span><Swatches value={f.color} colors={PROFILE_COLORS} onChange={(color) => set({ color })} /></div>
        </>}
        <button className="btn primary lg" type="submit" disabled={busy}>
          {busy ? 'Aguarde...' : mode === 'login' ? 'Entrar' : 'Criar conta e continuar'}
        </button>
      </form>
    </Card>
  );
}

/* sem login salvo, mas a API não respondeu ao abrir o app */
export function OfflineScreen() {
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <Brand />
      <h1>Não foi possível falar com o servidor</h1>
      <p className="lead">{Store.error || 'A API não respondeu.'} Seus dados ficam no servidor, então o app precisa dele para abrir.</p>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={async () => { setBusy(true); await Store.reload(); setBusy(false); }}>{busy ? 'Tentando...' : 'Tentar de novo'}</button>
        <button className="btn ghost" onClick={() => Store.signedOut()}>Entrar com outra conta</button>
      </div>
    </Card>
  );
}

export function PlanStep({ onDone }: { onDone: () => void }) {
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
        <ImportBackupButton className="btn ghost" label="Já usava o Marca-Texto: importar backup" onDone={() => { router.push('/painel'); onDone(); }} />
        <button className="btn ghost" type="button" onClick={() => { router.push('/painel'); onDone(); }}>Pular por enquanto</button>
      </form>
    </Card>
  );
}
