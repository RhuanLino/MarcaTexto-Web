import { describe, expect, it } from 'vitest';
import { clozeNumbers, compareTyped, joinSegments, parseBlocks, parseImport, parseInline, plainText, wrapCloze } from './flashText';

describe('lacunas', () => {
  it('lista os números sem repetir, em ordem', () => {
    expect(clozeNumbers('{{c2::a}} {{c1::b::dica}} {{c2::c}} {{c0::x}}')).toEqual([1, 2]);
  });
  it('envolve a seleção com o próximo número e mantém a seleção', () => {
    const r = wrapCloze('{{c1::a}} prazo', 10, 15);
    expect(r.text).toBe('{{c1::a}} {{c2::prazo}}');
    expect(r.text.slice(r.start, r.end)).toBe('prazo');
    expect(wrapCloze('{{c1::a}} b', 10, 11, true).text).toBe('{{c1::a}} {{c1::b}}');
    expect(wrapCloze('b', 0, 1, true).text).toBe('{{c1::b}}');
  });
  it('mostra a resposta no texto corrido, inclusive em lacunas aninhadas', () => {
    expect(plainText('O **prazo** é {{c1::de {{c2::30}} dias::quanto?}}.')).toBe('O prazo é de 30 dias.');
    expect(plainText('*a b* e 2 * 3 * 4')).toBe('a b e 2 * 3 * 4');
  });
});

describe('Markdown dos cartões', () => {
  it('negrito, itálico, código, mídia e link', () => {
    expect(parseInline('**a** *b* `c` ![f](media:x-1) [d](https://e.com)').filter((x) => x.t !== 'text')).toEqual([
      { t: 'b', children: [{ t: 'text', text: 'a' }] }, { t: 'i', children: [{ t: 'text', text: 'b' }] }, { t: 'code', text: 'c' },
      { t: 'media', id: 'x-1', alt: 'f' }, { t: 'link', href: 'https://e.com', children: [{ t: 'text', text: 'd' }] },
    ]);
  });
  it('não transforma contas em itálico nem aceita links que não sejam http', () => {
    expect(parseInline('2 * 3 * 4')).toEqual([{ t: 'text', text: '2 * 3 * 4' }]);
    expect(parseInline('[a](javascript:alert(1))')).toEqual([{ t: 'text', text: '[a](javascript:alert(1))' }]);
  });
  it('mantém a lacuna dentro do negrito e em cada item da lista', () => {
    expect(parseBlocks(joinSegments([{ text: 'É **', cloze: false }, { text: '30', cloze: true }, { text: '** dias', cloze: false }]))).toEqual([
      { t: 'p', children: [{ t: 'text', text: 'É ' }, { t: 'b', children: [{ t: 'cloze', children: [{ t: 'text', text: '30' }] }] }, { t: 'text', text: ' dias' }] },
    ]);
    expect(parseBlocks(joinSegments([{ text: '- a\n- b', cloze: true }]))).toEqual([
      { t: 'ul', items: ['a', 'b'].map((text) => [{ t: 'cloze', children: [{ t: 'text', text }] }]) },
    ]);
  });
  it('separa parágrafos, listas numeradas e blocos de código', () => {
    expect(parseBlocks('x\ny\n\n1. a\n2. b\n```\n**c**\n```').map((b) => b.t)).toEqual(['p', 'ol', 'pre']);
  });
});

describe('resposta digitada', () => {
  it('ignora maiúsculas e espaços sobrando', () => {
    expect(compareTyped('  habeas  Corpus', 'Habeas corpus').ok).toBe(true);
  });
  it('marca o que faltou e o que sobrou', () => {
    const r = compareTyped('mandato', 'mandado');
    expect(r.ok).toBe(false);
    expect(r.typed).toEqual([{ text: 'manda', ok: true }, { text: 't', ok: false }, { text: 'o', ok: true }]);
    expect(r.expected).toEqual([{ text: 'manda', ok: true }, { text: 'd', ok: false }, { text: 'o', ok: true }]);
  });
});

describe('importação', () => {
  it('lê tabulação (Anki) e ignora o cabeçalho do arquivo', () => {
    expect(parseImport('#separator:tab\n#html:false\na; b\tc\nsó frente\n')).toEqual({ rows: [{ front: 'a; b', back: 'c' }], skipped: 1 });
  });
  it('lê ponto e vírgula com aspas e quebra de linha', () => {
    expect(parseImport('"a;1";"diz ""oi""\nfim"\nb;c').rows).toEqual([{ front: 'a;1', back: 'diz "oi"\nfim' }, { front: 'b', back: 'c' }]);
  });
  it('aspas sem fechamento são texto comum', () => {
    expect(parseImport('"aspas soltas;x\nb;c').rows).toHaveLength(2);
  });
});
