'use client';

/* Criar e editar cartões. Na criação, o diálogo continua aberto depois de salvar,
   para cadastrar vários em sequência. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Decks, NOTE_TYPES, deckForSubject, deckRows, flash, useDecks, type Note, type NoteFields, type NoteType, type Occlusion } from '@/lib/flashcards';
import { clozeNumbers, wrapCloze } from '@/lib/flashText';
import { Store } from '@/lib/store';
import { toast } from '@/lib/toast';
import { SubjectSelect, TopicSelect } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal } from '../ui';
import { OcclusionShape, Rich, useMedia } from './Content';

const IMAGES = 'image/png,image/jpeg,image/webp,image/gif';
const AUDIOS = 'audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/webm';

async function upload(file: File) {
  if (file.size > 5 * 1024 * 1024) { toast('O arquivo pode ter no máximo 5 MB.', 'bad'); return null; }
  try { return (await flash.upload(file)).id; } catch (e) { toast((e as Error).message, 'bad'); return null; }
}

export function DeckSelect({ value, onChange, empty, exclude }: { value: string; onChange: (id: string) => void; empty?: string; exclude?: Set<string> }) {
  const decks = useDecks();
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {deckRows(decks.list || []).filter((r) => !exclude?.has(r.deck.id)).map((r) => <option key={r.deck.id} value={r.deck.id}>{r.path}</option>)}
    </select>
  );
}

/* atalho das revisões: começa pela disciplina e pelo tópico, e o baralho vem deles.
   Disciplina sem baralho ganha um ao salvar o primeiro cartão. */
export interface CardPreset { subjectId?: string; topicId?: string }

export function QuickCard({ preset, onClose }: { preset: CardPreset; onClose: () => void }) {
  const decks = useDecks();
  const saved = useCallback(() => { Decks.load(); }, []);
  if (!decks.list) {
    return (
      <Modal top title="Criar flashcard" onClose={onClose} actions={decks.error ? [{ label: 'Fechar' }, { label: 'Tentar de novo', cls: 'primary', onClick: () => { Decks.load(); return false; } }] : []}>
        <p className="muted">{decks.error || 'Carregando seus baralhos...'}</p>
      </Modal>
    );
  }
  return <Form note={null} deckId="" preset={preset} onClose={onClose} onSaved={saved} />;
}

export function NoteEditor({ noteId, deckId, onClose, onSaved }: { noteId?: string; deckId: string; onClose: () => void; onSaved: () => void }) {
  const [note, setNote] = useState<Note | null>(null);
  useEffect(() => {
    if (!noteId) return;
    let on = true;
    flash.note(noteId).then((n) => { if (on) setNote(n); }, (e: Error) => { if (on) { toast(e.message, 'bad'); onClose(); } });
    return () => { on = false; };
  }, [noteId, onClose]);
  if (noteId && !note) return <Modal title="Editar cartão" onClose={onClose}><p className="muted">Carregando...</p></Modal>;
  return <Form note={note} deckId={deckId} onClose={onClose} onSaved={onSaved} />;
}

const EMPTY: NoteFields = { front: '', back: '', text: '', extra: '', header: '', mediaId: null, occlusionMode: 'hide_all', occlusions: [] };

function Form({ note, deckId, preset, onClose, onSaved }: { note: Note | null; deckId: string; preset?: CardPreset; onClose: () => void; onSaved: () => void }) {
  const decks = useDecks();
  const [type, setType] = useState<NoteType>(note?.type || 'basic');
  const [picked, setDeck] = useState(note?.deckId || deckId);
  const [subject, setSubject] = useState(preset?.subjectId || '');
  const [topicId, setTopicId] = useState(note?.topicId || preset?.topicId || '');
  const [f, setF] = useState<NoteFields>({ ...EMPTY, ...note?.fields });
  const [tags, setTags] = useState((note?.tags || []).join(' '));
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const [round, setRound] = useState(0); // recria os campos depois de adicionar, com o foco no primeiro
  const set = useCallback((patch: Partial<NoteFields>) => setF((x) => ({ ...x, ...patch })), []);

  // no atalho, enquanto a pessoa não escolher outro, vale o baralho da disciplina ('' = criar um)
  const deck = picked || (preset ? deckForSubject(decks.list || [], subject)?.id || '' : '');
  const newDeck = Store.subject(subject)?.name || 'Geral';
  const subjectId = preset ? subject : decks.list?.find((d) => d.id === deck)?.subjectId || '';
  // cloze e oclusão não trocam de tipo depois de criados (regra da API)
  const special = (t: NoteType) => t === 'cloze' || t === 'image_occlusion';
  const types = NOTE_TYPES.filter((t) => !note || (special(note.type) ? t.id === note.type : !special(t.id)));
  const basic = !special(type);

  const problem = () => {
    if (!deck && !preset) return 'Escolha um baralho.';
    if (type === 'cloze') return clozeNumbers(f.text || '').length ? '' : 'Selecione um trecho e toque em "Lacuna".';
    if (type === 'image_occlusion') return !f.mediaId ? 'Escolha a imagem.' : !f.occlusions?.length ? 'Desenhe pelo menos uma área sobre a imagem.' : '';
    if (!f.front?.trim()) return 'Preencha a frente do cartão.';
    return f.back?.trim() ? '' : 'Preencha o verso do cartão.';
  };

  const save = async () => {
    if (lock.current) return false;
    const p = problem();
    if (p) { toast(p, 'bad'); return false; }
    const extra = f.extra?.trim() || null;
    const fields: NoteFields = basic ? { front: f.front, back: f.back, addReverse: f.addReverse, extra }
      : type === 'cloze' ? { text: f.text, extra }
        : { header: f.header?.trim() || null, mediaId: f.mediaId, occlusionMode: f.occlusionMode, occlusions: f.occlusions, extra };
    const body = { topicId: topicId || null, type, fields, tags: [...new Set(tags.split(/[\s,]+/).map((t) => t.replace(/^#/, '')).filter(Boolean))] };
    lock.current = true; setSaving(true);
    try {
      let to = deck;
      if (!to) {
        to = (await flash.createDeck({ name: newDeck, planId: Store.subject(subject)?.planId || Store.plan()?.id, subjectId: subject })).id;
        await Decks.load(); // se o cartão falhar, a nova tentativa já usa este baralho
      }
      if (note) await flash.updateNote(note.id, { ...body, deckId: to });
      else {
        const n = await flash.createNote({ ...body, deckId: to });
        toast(n.cards.length > 1 ? n.cards.length + ' cartões criados.' : 'Cartão criado.', 'ok');
      }
      onSaved();
    } catch (e) { toast((e as Error).message, 'bad'); return false; } finally { lock.current = false; setSaving(false); }
    if (note) { toast('Cartão salvo.', 'ok'); return true; }
    // baralho, tipo e etiquetas ficam para o próximo
    setF(EMPTY);
    setRound((n) => n + 1);
    return false;
  };

  return (
    <Modal
      title={note ? 'Editar cartão' : preset ? 'Criar flashcard' : 'Novo cartão'}
      top={!!preset}
      size="wide"
      sticky
      onClose={onClose}
      actions={[{ label: note ? 'Cancelar' : 'Fechar' }, { label: saving ? 'Salvando...' : note ? 'Salvar' : 'Adicionar', cls: 'primary', onClick: save }]}
    >
      <div className="fc-editor">
        <div className="form-grid">
          {preset && <>
            <label className="field"><span>Disciplina</span><SubjectSelect value={subject} onChange={(id) => { setSubject(id); setTopicId(''); setDeck(''); }} /></label>
            <label className="field"><span>Tópico do edital</span><TopicSelect subjectId={subject} value={topicId} onChange={setTopicId} /></label>
          </>}
          <label className="field">
            <span>Baralho</span>
            {preset
              ? <DeckSelect value={deck} empty={deck ? undefined : 'Criar baralho: ' + newDeck} onChange={setDeck} />
              : <DeckSelect value={deck} onChange={(id) => { setDeck(id); setTopicId(''); }} />}
          </label>
          <label className="field">
            <span>Tipo</span>
            <select className="input" value={type} onChange={(e) => setType(e.target.value as NoteType)}>
              {type === 'basic_optional_reversed' && <option value={type}>Frente e verso + invertido opcional</option>}
              {types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <small>{NOTE_TYPES.find((t) => t.id === type)?.hint}</small>
          </label>
        </div>

        <div key={round} className="stack">
          {basic && <>
            <TextField label="Frente" value={f.front || ''} onChange={(front) => set({ front })} placeholder="Qual é o prazo do mandado de segurança?" focus={round > 0} />
            <TextField label="Verso" value={f.back || ''} onChange={(back) => set({ back })} placeholder="120 dias, contados da ciência do ato" />
            {type === 'basic_optional_reversed' && (
              <label className="check"><input type="checkbox" checked={!!f.addReverse} onChange={(e) => set({ addReverse: e.target.checked })} />Criar também o cartão invertido</label>
            )}
          </>}
          {type === 'cloze' && <TextField label="Texto" value={f.text || ''} onChange={(text) => set({ text })} cloze placeholder="O prazo do mandado de segurança é de {{c1::120 dias}}." focus={round > 0} />}
          {type === 'image_occlusion' && <>
            <label className="field"><span>Título</span><input className="input" value={f.header || ''} placeholder="Opcional: aparece acima da imagem" onChange={(e) => set({ header: e.target.value })} /></label>
            <OcclusionEditor mediaId={f.mediaId || ''} list={f.occlusions || []} onChange={set} />
            <label className="field">
              <span>Na pergunta</span>
              <select className="input" value={f.occlusionMode || 'hide_all'} onChange={(e) => set({ occlusionMode: e.target.value as 'hide_all' | 'hide_one' })}>
                <option value="hide_all">Cobrir todas as áreas</option>
                <option value="hide_one">Cobrir só a área perguntada</option>
              </select>
            </label>
          </>}
          <TextField label="Observação" value={f.extra || ''} onChange={(extra) => set({ extra })} placeholder="Opcional: aparece junto da resposta (fonte, artigo, macete)" small />
        </div>

        <div className="form-grid">
          <label className="field"><span>Etiquetas</span><input className="input" value={tags} autoCapitalize="off" placeholder="prazos lei-12016" onChange={(e) => setTags(e.target.value)} /><small>Separe com espaço.</small></label>
          {!preset && subjectId && <label className="field"><span>Tópico do edital</span><TopicSelect subjectId={subjectId} value={topicId} onChange={setTopicId} /></label>}
        </div>
      </div>
    </Modal>
  );
}

/* ---------- campo de texto com formatação ---------- */
function TextField({ label, value, onChange, placeholder, cloze, small, focus }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; cloze?: boolean; small?: boolean; focus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(value);
  useEffect(() => { latest.current = value; });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (focus) ref.current?.focus(); }, [focus]);

  const apply = (text: string, start: number, end: number) => {
    onChange(text);
    // a seleção só pode ser refeita depois que o React escrever o texto novo
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(start, end); });
  };
  const wrap = (mark: string) => {
    const el = ref.current!, s = el.selectionStart, e = el.selectionEnd;
    apply(value.slice(0, s) + mark + value.slice(s, e) + mark + value.slice(e), s + mark.length, e + mark.length);
  };
  const gap = (same: boolean) => { const el = ref.current!, r = wrapCloze(value, el.selectionStart, el.selectionEnd, same); apply(r.text, r.start, r.end); };
  const attach = async (file: File) => {
    const at = ref.current?.selectionEnd ?? value.length;
    setBusy(true);
    const id = await upload(file);
    setBusy(false);
    if (!id) return;
    const md = '![' + file.name.replace(/[[\]\n]/g, '') + '](media:' + id + ')';
    const text = latest.current; // pode ter mudado durante o envio
    apply(text.slice(0, at) + md + text.slice(at), at + md.length, at + md.length);
  };
  // não tira o foco do texto: no celular, o teclado fecharia a cada toque
  const keep = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div className="field">
      <div className="fc-tools">
        <span>{label}</span>
        {cloze && <>
          <button type="button" className="btn sm mark" onMouseDown={keep} onClick={() => gap(false)}>Lacuna</button>
          <button type="button" className="btn sm" onMouseDown={keep} onClick={() => gap(true)} title="Some junto com a última lacuna, no mesmo cartão">Mesma lacuna</button>
        </>}
        <button type="button" className="btn sm ghost" aria-label="Negrito" onMouseDown={keep} onClick={() => wrap('**')}><b>N</b></button>
        <button type="button" className="btn sm ghost" aria-label="Itálico" onMouseDown={keep} onClick={() => wrap('*')}><i>I</i></button>
        <label className="btn sm ghost" title="Imagem ou áudio, até 5 MB">
          <Icon name="upload" />{busy ? 'Enviando...' : 'Mídia'}
          <input type="file" className="sr-only" accept={IMAGES + ',' + AUDIOS} disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) attach(file); }} />
        </label>
      </div>
      <textarea ref={ref} className="input" aria-label={label} rows={small ? 2 : cloze ? 5 : 3} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        onPaste={(e) => { const file = [...e.clipboardData.files].find((x) => IMAGES.includes(x.type)); if (file) { e.preventDefault(); attach(file); } }} />
      {/\*|`|\]\(media:/.test(value) && <div className="fc-preview"><Rich segments={[{ text: value, cloze: false }]} /></div>}
    </div>
  );
}

/* ---------- áreas sobre a imagem (dedo, caneta ou mouse) ---------- */
function OcclusionEditor({ mediaId, list, onChange }: { mediaId: string; list: Occlusion[]; onChange: (p: Partial<NoteFields>) => void }) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ x0: number; y0: number; x: number; y: number } | null>(null);
  const pick = async (file: File) => {
    setBusy(true);
    const id = await upload(file);
    setBusy(false);
    if (id) onChange({ mediaId: id, occlusions: [] });
  };
  const at = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const c = (v: number) => Math.min(1, Math.max(0, v));
    return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) };
  };
  const box = draft && { x: Math.min(draft.x0, draft.x), y: Math.min(draft.y0, draft.y), width: Math.abs(draft.x - draft.x0), height: Math.abs(draft.y - draft.y0) };
  const finish = () => {
    setDraft(null);
    if (!box || box.width < 0.015 || box.height < 0.015) return; // toque sem arrastar
    onChange({ occlusions: [...list, { group: Math.max(0, ...list.map((o) => o.group)) + 1, shape: 'rect', ...box }] });
  };
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row">
        <label className="btn sm">
          <Icon name="upload" />{busy ? 'Enviando...' : mediaId ? 'Trocar imagem' : 'Escolher imagem'}
          <input type="file" className="sr-only" accept={IMAGES} disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) pick(file); }} />
        </label>
        {mediaId && <span className="muted small">Arraste sobre a imagem para cobrir uma área.</span>}
      </div>
      {mediaId && (
        <EditorImage id={mediaId}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="draw"
            onPointerDown={(e) => { if (!e.isPrimary || e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setDraft({ x0: p.x, y0: p.y, ...p }); }}
            onPointerMove={(e) => { if (draft) { const p = at(e); setDraft((d) => d && { ...d, ...p }); } }}
            onPointerUp={finish} onPointerCancel={() => setDraft(null)}>
            {list.map((o, i) => <OcclusionShape key={i} o={o} className="mask edit" />)}
            {box && <OcclusionShape o={{ group: 0, shape: 'rect', ...box }} className="mask ask" />}
          </svg>
        </EditorImage>
      )}
      {list.map((o, i) => (
        <div key={i} className="fc-area">
          <span className="chip">Cartão {o.group}</span>
          <input className="input" value={o.label || ''} aria-label={'Resposta da área ' + (i + 1)} placeholder="Nome do que está coberto (opcional)"
            onChange={(e) => onChange({ occlusions: list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
          <button type="button" className="btn sm ghost" aria-label={'Remover área ' + (i + 1)} onClick={() => onChange({ occlusions: list.filter((_, j) => j !== i) })}><Icon name="trash" /></button>
        </div>
      ))}
    </div>
  );
}

function EditorImage({ id, children }: { id: string; children: React.ReactNode }) {
  const { loading, media } = useMedia(id);
  if (!media) return <p className="muted small">{loading ? 'Carregando imagem...' : 'Não foi possível abrir a imagem.'}</p>;
  // eslint-disable-next-line @next/next/no-img-element -- endereço blob: local
  return <div className="fc-occ"><img src={media.url} alt="Imagem do cartão" draggable={false} />{children}</div>;
}
