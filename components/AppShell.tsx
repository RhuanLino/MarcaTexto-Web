'use client';

/* Casca do app: confere o login na Greefy API, carrega os dados da conta,
   aplica o tema, mostra login e primeiro plano quando preciso e desenha menu
   lateral, barra do topo e atalhos. */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Store } from '@/lib/store';
import { Sync } from '@/lib/sync';
import { Timer, useTimer } from '@/lib/timer';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import { notifyPermission, registerServiceWorker, startReminders, unlockAudio } from '@/lib/notify';
import { fmtDateTime } from '@/lib/utils';
import { BOTTOM, NAV, viewById } from '@/lib/nav';
import { DialogsProvider, useDialogs } from './Dialogs';
import { Icon } from './Icon';
import { AuthScreen, OfflineScreen, PlanStep } from './Onboarding';
import { Avatar, Popover, Toaster } from './ui';
import { Tooltip } from './charts';
import { TimerPip } from './TimerPip';

export function AppShell({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    Store.init();
    Timer.load();
    registerServiceWorker();
    return unlockAudio();
  }, []);
  return (
    <DialogsProvider>
      {/* a página é sempre renderizada (o Next valida a navegação instantânea);
          cada tela espera Store.loaded antes de ler os dados */}
      <Gate>{children}</Gate>
      <Toaster />
      <Tooltip />
    </DialogsProvider>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  useStore();
  // conta recém-criada: passa pela criação do primeiro plano
  const [firstPlan, setFirstPlan] = useState(false);
  const theme = Store.user?.theme;

  useEffect(() => {
    const t = theme || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', t);
    const meta = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
    if (meta) meta.content = t === 'dark' ? '#0a0f1c' : '#18233A';
  }, [theme]);

  const hidden = <div hidden>{children}</div>;
  if (Store.status === 'loading') return <><div className="onboard"><p className="muted">Carregando seus dados...</p></div>{hidden}</>;
  if (Store.status === 'offline') return <><OfflineScreen />{hidden}</>;
  if (Store.status === 'anon' || !Store.loaded) return <><AuthScreen onRegistered={() => setFirstPlan(true)} />{hidden}</>;
  if (firstPlan) return <><PlanStep onDone={() => setFirstPlan(false)} />{hidden}</>;
  return <Chrome>{children}</Chrome>;
}

/* aviso discreto quando há alterações ainda não salvas no servidor */
function SyncChip() {
  useSyncExternalStore(Sync.subscribe, Sync.getVersion, () => -1);
  if (Sync.status === 'offline') {
    return (
      <button className="chip warn" type="button" title="As alterações ficam guardadas nesta aba e são enviadas quando a conexão voltar." onClick={() => Sync.retry()}>
        Sem conexão: tentar de novo
      </button>
    );
  }
  if (Sync.status === 'saving') return <span className="chip" aria-live="polite">Salvando...</span>;
  return null;
}

type Pop = { kind: 'profile' | 'bell' | 'plan'; anchor: HTMLElement } | null;

function Chrome({ children }: { children: React.ReactNode }) {
  useStore();
  const pathname = usePathname();
  const router = useRouter();
  const dialogs = useDialogs();
  const current = pathname.split('/')[1] || 'painel';
  const view = viewById(current);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pop, setPop] = useState<Pop>(null);
  const closePop = useCallback(() => setPop(null), []);

  // lembretes agendados enquanto o app estiver aberto, e o service worker (offline)
  useEffect(() => startReminders(), []);

  const me = Store.me!;
  const plan = Store.plan();
  const unread = Store.d.notifications.some((n) => !n.read);
  const pending = plan ? Store.pendingReviews().length : 0;

  // fecha o menu e popovers ao trocar de tela
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setSidebarOpen(false); setPop(null); }

  const toggleTheme = () => {
    const cur = document.documentElement.getAttribute('data-theme');
    Store.setTheme(cur === 'dark' ? 'light' : 'dark');
  };

  const logout = async () => {
    if (Timer.active) {
      const ok = await dialogs.confirm('Há um cronômetro em andamento. Sair da conta vai descartá-lo. Continuar?', { danger: true, ok: 'Sair e descartar' });
      if (!ok) return;
      Timer.reset();
    }
    await Store.logout();
    router.push('/painel');
  };

  return (
    <div id="app" className="app">
      <aside className={'sidebar' + (sidebarOpen ? ' open' : '')} aria-label="Menu principal">
        <Link className="brand" href="/painel" aria-label="Marca-Texto, ir para o painel">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Marca-Texto</span>
        </Link>
        <nav className="nav">
          {NAV.map((n, i) => {
            if (!('id' in n)) return n.group ? <div key={i} className="nav-group">{n.group}</div> : <div key={i} style={{ flex: 1 }} />;
            const active = current === n.id;
            const badge = n.id === 'revisoes' ? pending : 0;
            return (
              <Link key={n.id} href={'/' + n.id} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
                <Icon name={n.icon} /><span>{n.label}</span>
                {badge ? <span className="badge-count" aria-label={badge + ' pendentes'}>{badge}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <button className="plan-switch" type="button" onClick={(e) => setPop({ kind: 'plan', anchor: e.currentTarget })}>
            <small>Plano ativo</small><strong>{plan ? plan.name : 'Nenhum plano'}</strong>
          </button>
        </div>
      </aside>
      {sidebarOpen && <div className="scrim" onClick={() => setSidebarOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" type="button" aria-label="Abrir menu" onClick={() => setSidebarOpen(true)}><Icon name="menu" /></button>
          <h1 className="page-title">{view?.label || 'Painel'}</h1>
          <div className="topbar-actions">
            <SyncChip />
            <TimerChip hidden={current === 'cronometro'} onOpen={() => router.push('/cronometro')} />
            <button className="icon-btn" type="button" aria-label="Alternar tema claro e escuro" onClick={toggleTheme}><Icon name="moon" /></button>
            <button className="icon-btn bell" type="button" aria-label="Notificações" onClick={(e) => {
              setPop({ kind: 'bell', anchor: e.currentTarget });
              if (unread) Store.markNotifsRead();
            }}>
              <Icon name="bell" />
              <span className="bell-dot" hidden={!unread} />
            </button>
            <button className="profile-btn" type="button" aria-haspopup="true" onClick={(e) => setPop({ kind: 'profile', anchor: e.currentTarget })}>
              <Avatar p={me} /><span className="name">{me.name}</span>
            </button>
          </div>
        </header>
        <main id="view" className="view" tabIndex={-1}>{children}</main>
      </div>

      <nav className="bottom-nav" aria-label="Atalhos">
        {BOTTOM.map((id) => {
          const n = viewById(id)!;
          return <Link key={id} href={'/' + id} className={current === id ? 'active' : ''}><Icon name={n.icon} /><span>{n.label.split(' ')[0]}</span></Link>;
        })}
        <a href="#" onClick={(e) => { e.preventDefault(); setSidebarOpen(true); }}><Icon name="more" /><span>Mais</span></a>
      </nav>

      <TimerPip />
      <div id="popover-root">
        {pop?.kind === 'profile' && (
          <Popover anchor={pop.anchor} onClose={closePop}>
            <div className="pop-title">Sua conta</div>
            <div className="pop-item on"><Avatar p={me} size="sm" /><span><strong>{me.name}</strong><br /><span className="muted small">{me.email}</span></span></div>
            <hr />
            <button className="pop-item" onClick={() => { closePop(); dialogs.openProfile(); }}>Editar meu perfil</button>
            <button className="pop-item" onClick={() => { closePop(); router.push('/competicao'); }}>Ver competição</button>
            <button className="pop-item" onClick={() => { closePop(); router.push('/config/conta'); }}>Conta e backup</button>
            <hr />
            <button className="pop-item" onClick={() => { closePop(); logout(); }}>Sair</button>
          </Popover>
        )}
        {pop?.kind === 'bell' && (
          <Popover anchor={pop.anchor} onClose={closePop}>
            <div className="pop-title">Notificações</div>
            {(!Store.settings.notify.enabled || notifyPermission() !== 'granted') && (
              <div className="notif" style={{ background: 'var(--warn-soft)' }}>
                Os lembretes de horários e revisões estão {Store.settings.notify.enabled ? 'ativos só dentro do app' : 'desligados'}. <Link href="/config/notificacoes" onClick={closePop}>Configurar</Link>
              </div>
            )}
            <div className="notif-list">
              {Store.d.notifications.length
                ? Store.d.notifications.slice(0, 30).map((n) => (
                  <div key={n.id} className={'notif ' + (n.read ? '' : 'unread')}><strong>{n.title}</strong><div>{n.body}</div><time>{fmtDateTime(n.at)}</time></div>
                ))
                : <div className="notif muted">Nenhuma notificação ainda.</div>}
            </div>
            {Store.d.notifications.length > 0 && <><hr /><button className="pop-item" onClick={() => { Store.clearNotifs(); closePop(); }}>Limpar notificações</button></>}
          </Popover>
        )}
        {pop?.kind === 'plan' && (
          <Popover anchor={pop.anchor} onClose={closePop} placement="above">
            <div className="pop-title">Seus planos</div>
            {Store.plans().length
              ? Store.plans().map((p) => (
                <button key={p.id} className={'pop-item ' + (plan && p.id === plan.id ? 'on' : '')} onClick={() => { Store.setActivePlan(p.id); closePop(); toast('Plano ativo trocado.', 'ok'); }}>
                  <span><strong>{p.name}</strong><br /><span className="muted small">{[p.cargo, p.banca].filter(Boolean).join(', ') || 'Sem cargo ou banca'}</span></span>
                </button>
              ))
              : <div className="notif muted">Nenhum plano criado.</div>}
            <hr />
            <button className="pop-item" onClick={() => { closePop(); dialogs.openPlan(); }}>Novo plano</button>
            <Link className="pop-item" href="/plano" style={{ textDecoration: 'none', color: 'inherit' }} onClick={closePop}>Gerenciar planos</Link>
          </Popover>
        )}
      </div>
    </div>
  );
}

/* Chip do cronômetro na barra do topo (e o tempo no título da aba) */
function TimerChip({ hidden, onOpen }: { hidden: boolean; onOpen: () => void }) {
  const timer = useTimer();
  const st = timer.state;
  const show = !!st && st.profileId === Store.user?.id && !hidden;
  const display = show ? timer.display() : '';

  useEffect(() => {
    const base = document.title.replace(/^\(\S+\) /, '');
    document.title = show ? '(' + display + ') ' + base : base;
  }, [show, display]);

  if (!show) return null;
  return (
    <button className={'timer-chip' + (st.running ? '' : ' paused')} type="button" onClick={onOpen} aria-label={'Cronômetro: ' + display + '. Abrir cronômetro'}>
      <span className="pulse" />{display}<span className="small" style={{ fontWeight: 400 }}>{timer.phaseLabel()}</span>
    </button>
  );
}
