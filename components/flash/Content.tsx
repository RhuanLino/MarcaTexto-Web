'use client';

/* Conteúdo dos cartões: Markdown, imagens e áudios da API e oclusão de imagem.
   O texto vira elementos do React, nunca HTML direto. */

import { Fragment, useEffect, useState } from 'react';
import { loadMedia, type Media, type Occlusion } from '@/lib/flashcards';
import { joinSegments, parseBlocks, type Inline, type Segment } from '@/lib/flashText';

export function useMedia(id: string) {
  const [got, setGot] = useState<{ id: string; media: Media | null }>({ id: '', media: null });
  useEffect(() => {
    let on = true;
    loadMedia(id).then((media) => { if (on) setGot({ id, media }); }, () => { if (on) setGot({ id, media: null }); });
    return () => { on = false; };
  }, [id]);
  return { loading: got.id !== id, media: got.id === id ? got.media : null };
}

function MediaView({ id, alt }: { id: string; alt: string }) {
  const { loading, media } = useMedia(id);
  if (loading) return <span className="muted small">Carregando arquivo...</span>;
  if (!media) return <span className="muted small">[não foi possível abrir {alt || 'o arquivo'}]</span>;
  // o toque no áudio não pode virar o cartão
  if (media.type.startsWith('audio/')) return <audio controls src={media.url} aria-label={alt || 'Áudio'} onClick={(e) => e.stopPropagation()} />;
  // eslint-disable-next-line @next/next/no-img-element -- endereço blob: local, fora do otimizador
  return <img src={media.url} alt={alt} />;
}

function Inlines({ list }: { list: Inline[] }) {
  return list.map((x, i) => {
    switch (x.t) {
      case 'text': return <Fragment key={i}>{x.text}</Fragment>;
      case 'br': return <br key={i} />;
      case 'code': return <code key={i}>{x.text}</code>;
      case 'media': return <MediaView key={i} id={x.id} alt={x.alt} />;
      case 'link': return <a key={i} href={x.href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}><Inlines list={x.children} /></a>;
      case 'b': return <strong key={i}><Inlines list={x.children} /></strong>;
      case 'i': return <em key={i}><Inlines list={x.children} /></em>;
      case 'cloze': return <mark key={i} className="fc-cloze"><Inlines list={x.children} /></mark>;
    }
  });
}

export function Rich({ segments }: { segments: Segment[] }) {
  return (
    <div className="fc-rich">
      {parseBlocks(joinSegments(segments)).map((b, i) => {
        if (b.t === 'pre') return <pre key={i}>{b.text}</pre>;
        if ('children' in b) { const Tag = b.t === 'h' ? 'h3' : 'p'; return <Tag key={i}><Inlines list={b.children} /></Tag>; }
        const items = b.items.map((it, j) => <li key={j}><Inlines list={it} /></li>);
        return b.t === 'ul' ? <ul key={i}>{items}</ul> : <ol key={i}>{items}</ol>;
      })}
    </div>
  );
}

export function OcclusionShape({ o, className, ...rest }: { o: Occlusion; className: string } & React.SVGProps<SVGElement>) {
  const p = { className, vectorEffect: 'non-scaling-stroke' as const, ...(rest as object) };
  if (o.shape === 'polygon') return <polygon {...p} points={(o.points || []).map((q) => q.x * 100 + ',' + q.y * 100).join(' ')} />;
  const x = (o.x || 0) * 100, y = (o.y || 0) * 100, w = (o.width || 0) * 100, h = (o.height || 0) * 100;
  if (o.shape === 'ellipse') return <ellipse {...p} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} />;
  return <rect {...p} x={x} y={y} width={w} height={h} />;
}

/* A área perguntada fica em destaque e, na resposta, só com o contorno.
   No modo hide_all, as outras continuam cobertas dos dois lados, como no Anki. */
export function OcclusionView({ image, revealed }: {
  image: { mediaId: string; mode: 'hide_all' | 'hide_one'; group: number; occlusions: Occlusion[] }; revealed: boolean;
}) {
  const { loading, media } = useMedia(image.mediaId);
  if (loading) return <p className="muted small">Carregando imagem...</p>;
  if (!media) return <p className="muted small">Não foi possível abrir a imagem deste cartão.</p>;
  const shown = image.occlusions.filter((o) => o.group === image.group || image.mode === 'hide_all');
  return (
    <div className="fc-occ">
      {/* eslint-disable-next-line @next/next/no-img-element -- endereço blob: local */}
      <img src={media.url} alt="Imagem do cartão, com partes cobertas" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {shown.map((o, i) => <OcclusionShape key={i} o={o} className={o.group !== image.group ? 'mask' : revealed ? 'open' : 'mask ask'} />)}
      </svg>
    </div>
  );
}
