'use client';

/* Roteiro de um tópico grande: a lista de partes, escrita à mão, gerada pela IA
   ou colada de um chat. A caixa de texto é o próprio editor, uma parte por linha. */

import { useState } from 'react';
import Link from 'next/link';
import { Store } from '@/lib/store';
import { AI } from '@/lib/ai';
import { parseRoteiro, roteiroPrompt, stepKey, type RoteiroContext } from '@/lib/roteiro';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import { Icon } from './Icon';
import { Modal } from './ui';

export function RoteiroModal({ subjectId, topicId, onClose }: { subjectId: string; topicId: string; onClose: () => void }) {
  const sub = Store.subject(subjectId);
  const topic = Store.topic(subjectId, topicId);
  const [initial] = useState(() => (topic?.steps || []).map((s) => s.name).join('\n'));
  const [text, setText] = useState(initial);
  const [done, setDone] = useState(() => new Set((topic?.steps || []).filter((s) => s.done).map((s) => stepKey(s.name))));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prompt, setPrompt] = useState(''); // só aparece se não der para copiar sozinho
  if (!sub || !topic) return null;

  const names = parseRoteiro(text);
  const keys = new Set(names.map(stepKey));
  const lost = (topic.steps || []).filter((s) => s.done && !keys.has(stepKey(s.name)));
  const doneCount = names.filter((n) => done.has(stepKey(n))).length;

  const context = (): RoteiroContext => {
    const plan = Store.plan(sub.planId);
    return {
      banca: plan?.banca || '', cargo: plan?.cargo || '', subject: sub.name, topic: topic.name, notes: topic.notes,
      others: sub.topics.filter((t) => t.id !== topic.id).map((t) => t.name),
      blockMinutes: Store.cycleConfig(sub.planId).blockMinutes,
    };
  };

  const generate = async () => {
    setBusy(true); setError('');
    try { setText((await AI.topicRoadmap(context())).join('\n')); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível gerar o roteiro.'); }
    setBusy(false);
  };

  const copy = async () => {
    const p = roteiroPrompt(context(), 'texto');
    try { await navigator.clipboard.writeText(p); setPrompt(''); toast('Pedido copiado. Cole no chat e traga a resposta para a caixa.', 'ok'); }
    catch { setPrompt(p); }
  };

  const toggle = (name: string, v: boolean) => {
    const n = new Set(done);
    if (v) n.add(stepKey(name)); else n.delete(stepKey(name));
    setDone(n);
  };

  const save = () => {
    if (!names.length && !topic.steps?.length) { toast('Escreva ou gere pelo menos uma parte.', 'bad'); return false; }
    Store.saveRoteiro(subjectId, topicId, names, done);
    toast(names.length ? 'Roteiro salvo com ' + U.plural(names.length, 'parte', 'partes') + '.' : 'Roteiro removido.', 'ok');
  };

  return (
    <Modal
      title={'Roteiro: ' + topic.name}
      size="xl"
      sticky={text !== initial}
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, { label: 'Salvar roteiro', cls: 'primary', onClick: save }]}
    >
      <p style={{ marginTop: 0 }}>Divida o tópico em partes que cabem em um bloco. O <strong>Estudar agora</strong> mostra uma por vez, e o tópico fica estudado quando todas estiverem feitas.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        {AI.configured()
          ? <button type="button" className="btn mark" disabled={busy} onClick={generate}><Icon name="spark" />{busy ? 'Gerando...' : 'Gerar com IA'}</button>
          : <Link className="btn" href="/config/ia" onClick={onClose}><Icon name="spark" />Configurar IA para gerar aqui</Link>}
        <button type="button" className="btn" onClick={copy}>Copiar pedido para um chat</button>
      </div>
      {error && <p className="small" role="alert" style={{ color: 'var(--bad)', marginTop: 0 }}>{error}</p>}
      {prompt && (
        <label className="field" style={{ marginBottom: 12 }}><span>Copie o pedido abaixo</span>
          <textarea className="input" rows={6} readOnly value={prompt} onFocus={(e) => e.target.select()} />
        </label>
      )}
      <div className="grid cols-2">
        <label className="field">
          <span>Partes, uma por linha, em ordem de estudo</span>
          <textarea className="input" rows={14} value={text} disabled={busy} onChange={(e) => setText(e.target.value)}
            placeholder={'Sintaxe e tipos básicos\nClasses e objetos\nHerança e polimorfismo\nInterfaces'} />
        </label>
        <div className="field">
          <span>Marque o que você já estudou {names.length > 0 && <span className="muted small num">({doneCount}/{names.length})</span>}</span>
          <div className="theme-box" style={{ maxHeight: 330, minHeight: 200, whiteSpace: 'normal' }}>
            {names.length ? names.map((n) => (
              <div key={stepKey(n)}>
                <label className="check" style={{ padding: '3px 0' }}>
                  <input type="checkbox" checked={done.has(stepKey(n))} onChange={(e) => toggle(n, e.target.checked)} /> {n}
                </label>
              </div>
            )) : <span className="muted">As partes aparecem aqui.</span>}
          </div>
        </div>
      </div>
      {lost.length > 0 && <p className="small" style={{ color: 'var(--bad)' }}>Ao salvar, {U.plural(lost.length, 'parte já estudada sai', 'partes já estudadas saem')} da lista: {lost.map((s) => s.name).join(', ')}.</p>}
      {topic.teoria && <p className="small muted">Este tópico já está marcado como estudado. Para ele voltar à fila, desmarque Teoria no edital.</p>}
    </Modal>
  );
}
