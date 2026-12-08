'use client';

/* Configurações: perfis, estudo, notificações, IA e backup.
   Cada aba tem sua rota (/config/estudo, /config/ia...), como na versão original. */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Store } from '@/lib/store';
import { Timer } from '@/lib/timer';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import { AI, PROVIDERS, type Provider } from '@/lib/ai';
import { notifyPermission, requestNotify, show } from '@/lib/notify';
import * as U from '@/lib/utils';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Avatar } from '../ui';
import Link from 'next/link';

export type ConfigTab = 'perfis' | 'estudo' | 'notificacoes' | 'ia' | 'backup';
const TABS: [ConfigTab, string][] = [['perfis', 'Perfis'], ['estudo', 'Estudo e revisões'], ['notificacoes', 'Notificações'], ['ia', 'Inteligência artificial'], ['backup', 'Backup e dados']];

export function Config({ tab }: { tab: ConfigTab }) {
  useStore();
  const router = useRouter();
  if (!Store.loaded || !Store.me) return null;

  return (
    <>
      <div className="tabs">
        {TABS.map(([id, l]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => router.push('/config/' + id)}>{l}</button>)}
      </div>
      <div style={{ maxWidth: 820 }}>
        {tab === 'perfis' && <Perfis />}
        {tab === 'estudo' && <Estudo />}
        {tab === 'notificacoes' && <Notificacoes />}
        {tab === 'ia' && <IA />}
        {tab === 'backup' && <Backup />}
      </div>
    </>
  );
}

/* ---------- perfis ---------- */
function Perfis() {
  const dialogs = useDialogs();
  const me = Store.me!;

  const del = async (id: string) => {
    const p = Store.profile(id);
    if (!p || !(await dialogs.askPin(p))) return;
    const ok = await dialogs.confirm('Excluir o perfil ' + p.name + ' e todos os dados dele? Isso não pode ser desfeito. Exporte um backup antes, se quiser guardar.', { danger: true, ok: 'Excluir perfil' });
    if (!ok) return;
    if (Timer.active && Timer.state!.profileId === p.id) Timer.reset();
    Store.deleteProfile(p.id);
    toast('Perfil excluído.');
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Perfis neste aparelho</h2>
        <span className="spacer" />
        <button className="btn primary" onClick={() => dialogs.openProfile()}><Icon name="plus" />Novo perfil</button>
      </div>
      <p className="muted small" style={{ marginTop: -6 }}>Cada perfil tem os próprios planos, sessões, revisões e redações. Todos aparecem no ranking da competição.</p>
      <ul className="list">
        {Store.localProfiles().map((p) => {
          const data = Store.data(p.id);
          const t = Store.totals(data.sessions);
          return (
            <li key={p.id}>
              <Avatar p={p} />
              <div className="grow">
                <div className="title">
                  {p.name}
                  {p.id === me.id && <> <span className="chip mark">em uso</span></>}
                  {p.pin && <> <span className="chip">PIN</span></>}
                </div>
                <div className="meta">{U.fmtMin(t.minutes)} estudados, {U.plural(data.plans.length, 'plano', 'planos')}</div>
              </div>
              {p.id !== me.id && <button className="btn sm" onClick={() => dialogs.switchProfile(p.id)}>Usar</button>}
              <button className="btn sm ghost" aria-label="Editar" onClick={() => dialogs.openProfile(p)}><Icon name="edit" /></button>
              <button className="btn sm ghost" aria-label="Excluir" onClick={() => del(p.id)}><Icon name="trash" /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- estudo e revisões ---------- */
function Estudo() {
  const s = Store.settings;
  const [f, setF] = useState(() => ({
    autoReviews: s.autoReviews, intervals: s.reviewIntervals.join(', '),
    focus: String(s.pomodoro.focus), short: String(s.pomodoro.short), long: String(s.pomodoro.long), every: String(s.pomodoro.every),
    autoBreak: s.pomodoro.autoBreak, autoFocus: s.pomodoro.autoFocus, cpl: String(s.essayCharsPerLine),
  }));
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const ints = f.intervals.split(/[,;\s]+/).map(Number).filter((n) => n > 0 && n < 400);
    if (!ints.length && f.autoReviews) { toast('Informe ao menos um intervalo de revisão.', 'bad'); return; }
    const num = (v: string, def: number, lo: number, hi: number) => U.clamp(Number(v) || def, lo, hi);
    s.autoReviews = f.autoReviews;
    s.reviewIntervals = Array.from(new Set(ints)).sort((a, b) => a - b);
    Object.assign(s.pomodoro, {
      focus: num(f.focus, 25, 1, 180), short: num(f.short, 5, 1, 60), long: num(f.long, 15, 1, 90), every: num(f.every, 4, 1, 12),
      autoBreak: f.autoBreak, autoFocus: f.autoFocus,
    });
    s.essayCharsPerLine = num(f.cpl, 70, 30, 140);
    Store.commit();
    // mostra os valores como ficaram depois de ajustados aos limites
    set({ intervals: s.reviewIntervals.join(', '), focus: String(s.pomodoro.focus), short: String(s.pomodoro.short), long: String(s.pomodoro.long), every: String(s.pomodoro.every), cpl: String(s.essayCharsPerLine) });
    toast('Configurações salvas.', 'ok');
  };

  const numField = (k: 'focus' | 'short' | 'long' | 'every', label: string) => (
    <label className="field"><span>{label}</span><input className="input num" type="number" min="1" value={f[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>
  );

  return (
    <form className="stack" onSubmit={save}>
      <section className="panel stack">
        <h2 className="section-title" style={{ margin: 0 }}>Revisões</h2>
        <label className="check">
          <input type="checkbox" checked={f.autoReviews} onChange={(e) => set({ autoReviews: e.target.checked })} /> Agendar revisões automaticamente depois de estudar teoria, videoaula, leitura, resumo ou lei seca
        </label>
        <label className="field"><span>Intervalos em dias</span>
          <input className="input" value={f.intervals} onChange={(e) => set({ intervals: e.target.value })} />
          <small>Separados por vírgula. Ex.: 1, 7, 30 cria três revisões: no dia seguinte, depois de uma semana e depois de um mês.</small>
        </label>
      </section>
      <section className="panel stack">
        <h2 className="section-title" style={{ margin: 0 }}>Pomodoro</h2>
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          {numField('focus', 'Foco (min)')}
          {numField('short', 'Pausa curta')}
          {numField('long', 'Pausa longa')}
          {numField('every', 'Longa a cada')}
        </div>
        <div className="row">
          <label className="check"><input type="checkbox" checked={f.autoBreak} onChange={(e) => set({ autoBreak: e.target.checked })} /> Iniciar pausas sozinho</label>
          <label className="check"><input type="checkbox" checked={f.autoFocus} onChange={(e) => set({ autoFocus: e.target.checked })} /> Voltar ao foco sozinho</label>
        </div>
      </section>
      <section className="panel stack">
        <h2 className="section-title" style={{ margin: 0 }}>Redação</h2>
        <label className="field"><span>Caracteres por linha da folha</span>
          <input className="input num" type="number" min="30" max="140" value={f.cpl} onChange={(e) => set({ cpl: e.target.value })} />
          <small>Usado para estimar quantas linhas o texto ocupa numa folha de prova. Letra média à mão fica entre 60 e 80.</small>
        </label>
      </section>
      <section className="panel"><p style={{ margin: 0 }}>Metas diária e semanal ficam em <Link href="/plano">Plano e ciclo</Link>, na aba Metas.</p></section>
      <div className="row end"><button className="btn primary" type="submit">Salvar</button></div>
    </form>
  );
}

/* ---------- notificações ---------- */
const PERM_TXT: Record<string, [string, string]> = {
  granted: ['Permitidas', 'ok'], denied: ['Bloqueadas no navegador', 'bad'], default: ['Ainda não autorizadas', 'warn'], unsupported: ['Não suportadas neste navegador', 'bad'],
};

function Notificacoes() {
  const n = Store.settings.notify;
  const [perm, setPerm] = useState<string>(() => notifyPermission());
  const [f, setF] = useState(() => ({ ...n, scheduleLead: String(n.scheduleLead), eventLead: String(n.eventLead) }));
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));
  const permTxt = PERM_TXT[perm] || PERM_TXT.unsupported;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    Object.assign(n, {
      enabled: f.enabled, sound: f.sound, scheduleLead: Math.max(0, Number(f.scheduleLead) || 0), eventLead: Math.max(0, Number(f.eventLead) || 0),
      reviewTime: f.reviewTime || '08:00', goalTime: f.goalTime || '21:00',
    });
    Store.commit();
    if (n.enabled && notifyPermission() === 'default') setPerm(await requestNotify());
    toast('Notificações salvas.', 'ok');
  };

  return (
    <form className="stack" onSubmit={save}>
      <section className="panel stack">
        <div className="row between">
          <h2 className="section-title" style={{ margin: 0 }}>Lembretes</h2>
          <span className={'chip ' + permTxt[1]}>Sistema: {permTxt[0]}</span>
        </div>
        <label className="check"><input type="checkbox" checked={f.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> Ativar lembretes de horários, agendamentos, revisões e meta diária</label>
        <label className="check"><input type="checkbox" checked={f.sound} onChange={(e) => set({ sound: e.target.checked })} /> Tocar som nos avisos e no fim do pomodoro</label>
        <div className="form-grid">
          <label className="field"><span>Avisar antes dos horários fixos (min)</span><input className="input num" type="number" min="0" value={f.scheduleLead} onChange={(e) => set({ scheduleLead: e.target.value })} /></label>
          <label className="field"><span>Avisar antes dos agendamentos (min)</span><input className="input num" type="number" min="0" value={f.eventLead} onChange={(e) => set({ eventLead: e.target.value })} /></label>
          <label className="field"><span>Resumo de revisões do dia às</span><input className="input" type="time" value={f.reviewTime} onChange={(e) => set({ reviewTime: e.target.value })} /></label>
          <label className="field"><span>Lembrete de meta diária às</span>
            <input className="input" type="time" value={f.goalTime} onChange={(e) => set({ goalTime: e.target.value })} />
            <small>Só avisa se a meta do dia ainda não foi batida.</small>
          </label>
        </div>
        <div className="row end">
          <button className="btn" type="button" onClick={() => show('Teste do Marca-Texto', 'Se você está vendo isto, os avisos estão funcionando.', { force: true, beep: 'end' })}>Testar aviso</button>
          {perm !== 'granted' && perm !== 'unsupported' && (
            <button className="btn" type="button" onClick={async () => setPerm(await requestNotify())}>Permitir notificações do sistema</button>
          )}
          <button className="btn primary" type="submit">Salvar</button>
        </div>
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>Como funcionam</h3>
        <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Os avisos funcionam enquanto o app estiver aberto, numa aba ou instalado como aplicativo. Aparecem dentro do app e, se permitido, como notificação do sistema.</li>
          <li>Para receber com o app em segundo plano no celular, instale pelo menu do navegador (Adicionar à tela inicial) e deixe-o aberto.</li>
          <li>As notificações do sistema e o modo offline precisam do app hospedado em https.</li>
        </ul>
      </section>
    </form>
  );
}

/* ---------- inteligência artificial ---------- */
function IA() {
  const a = Store.settings.ai;
  const [f, setF] = useState(() => ({ provider: a.provider, model: a.model, apiKey: a.apiKey }));
  const [testing, setTesting] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));
  const P = PROVIDERS[f.provider];

  const store = () => { Object.assign(a, { provider: f.provider, model: f.model.trim(), apiKey: f.apiKey.trim() }); Store.commit(); };
  const test = async () => {
    store();
    setTesting(true);
    try { await AI.test(); toast('Conexão com a IA funcionando.', 'ok'); }
    catch (err) { toast('Falhou: ' + (err as Error).message, 'bad'); }
    setTesting(false);
  };

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); store(); toast('Configuração de IA salva.', 'ok'); }}>
      <section className="panel stack">
        <h2 className="section-title" style={{ margin: 0 }}>Correção de redação com IA</h2>
        <p className="small" style={{ margin: 0 }}>A correção usa a sua própria chave de API. O texto da redação é enviado direto deste navegador para o provedor escolhido, que cobra pelo uso conforme a sua conta.</p>
        <div className="form-grid">
          <label className="field"><span>Provedor</span>
            <select className="input" value={f.provider} onChange={(e) => set({ provider: e.target.value as Provider })}>
              {(Object.keys(PROVIDERS) as Provider[]).map((k) => <option key={k} value={k}>{PROVIDERS[k].label}</option>)}
            </select>
          </label>
          <label className="field"><span>Modelo</span>
            <input className="input" value={f.model} placeholder={P.defaultModel} onChange={(e) => set({ model: e.target.value })} />
            <small>Em branco usa o padrão. Confira o nome exato na documentação do provedor.</small>
          </label>
          <label className="field full"><span>Chave de API</span>
            <input className="input" type="password" value={f.apiKey} placeholder={P.keyHint} autoComplete="off" onChange={(e) => set({ apiKey: e.target.value })} />
            <small>Fica salva só neste navegador, no seu perfil. Não use este recurso em computador compartilhado.</small>
          </label>
        </div>
        <div className="row end">
          <button className="btn" type="button" disabled={testing} onClick={test}>{testing ? 'Testando...' : 'Testar conexão'}</button>
          <button className="btn danger" type="button" onClick={() => { a.apiKey = ''; Store.commit(); set({ apiKey: '' }); toast('Chave apagada.'); }}>Apagar chave</button>
          <button className="btn primary" type="submit">Salvar</button>
        </div>
      </section>
    </form>
  );
}

/* ---------- backup e dados ---------- */
function Backup() {
  const dialogs = useDialogs();
  const router = useRouter();
  let bytes = 0;
  try { Object.keys(localStorage).filter((k) => k.startsWith('mt_')).forEach((k) => { bytes += (localStorage.getItem(k) || '').length * 2; }); } catch { /* ok */ }

  const restore = async () => {
    const file = await U.pickFile('.json,application/json');
    if (!file) return;
    if (!(await dialogs.confirm('Restaurar o backup substitui todos os perfis e dados atuais deste aparelho. Continuar?', { danger: true, ok: 'Restaurar' }))) return;
    try { Timer.reset(); Store.importAll(file.text); toast('Backup restaurado.', 'ok'); router.push('/painel'); }
    catch (err) { toast((err as Error).message, 'bad'); }
  };
  const reset = async () => {
    const me = Store.me!;
    if (!(await dialogs.confirm('Apagar planos, sessões, revisões, simulados e redações do perfil ' + me.name + '? O perfil continua existindo.', { danger: true, ok: 'Zerar dados' }))) return;
    Timer.reset(); Store.resetProfileData(me.id); toast('Dados do perfil apagados.'); router.push('/painel');
  };
  const wipe = async () => {
    if (!(await dialogs.confirm('Apagar todos os perfis e dados deste aparelho? Isso não pode ser desfeito.', { danger: true, ok: 'Apagar tudo' }))) return;
    try { Object.keys(localStorage).filter((k) => k.startsWith('mt_')).forEach((k) => localStorage.removeItem(k)); } catch { /* ok */ }
    window.location.replace(window.location.origin); // recarrega para limpar os dados em memória
  };

  return (
    <>
      <section className="panel stack">
        <h2 className="section-title" style={{ margin: 0 }}>Backup</h2>
        <p className="small" style={{ margin: 0 }}>
          Os dados ficam guardados neste navegador ({(bytes / 1024).toFixed(0)} KB usados). Limpar os dados do navegador apaga tudo, então exporte um backup de vez em quando. O arquivo também serve para levar os dados para outro aparelho.
        </p>
        <div className="row">
          <button className="btn primary" onClick={() => U.download('marca-texto-backup-' + U.today() + '.json', Store.exportAll())}><Icon name="download" />Exportar backup completo</button>
          <button className="btn" onClick={restore}><Icon name="upload" />Restaurar backup</button>
        </div>
      </section>
      <section className="panel stack" style={{ marginTop: 16, borderColor: 'color-mix(in srgb, var(--bad) 35%, var(--line))' }}>
        <h2 className="section-title" style={{ margin: 0 }}>Zona de cuidado</h2>
        <div className="row">
          <button className="btn danger" onClick={reset}>Zerar os dados do meu perfil</button>
          <button className="btn danger" onClick={wipe}>Apagar tudo deste aparelho</button>
        </div>
      </section>
    </>
  );
}
