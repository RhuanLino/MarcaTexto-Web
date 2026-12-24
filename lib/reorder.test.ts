import { describe, expect, it } from 'vitest';
import { dropIndex, shifts } from './reorder';
import { parsePrefs } from './timerPrefs';

// alturas 40, 80, 40 e 40, com 8 px entre os itens
const boxes = [{ top: 0, bottom: 40 }, { top: 48, bottom: 128 }, { top: 136, bottom: 176 }, { top: 184, bottom: 224 }];

describe('dropIndex', () => {
  it('fica no lugar até a borda passar do meio do vizinho', () => {
    expect(dropIndex(boxes, 0, 0)).toBe(0);
    expect(dropIndex(boxes, 0, 47)).toBe(0);
    expect(dropIndex(boxes, 0, 49)).toBe(1);
  });
  it('desce e sobe vários itens e para nas pontas', () => {
    expect(dropIndex(boxes, 0, 130)).toBe(2);
    expect(dropIndex(boxes, 0, 5000)).toBe(3);
    expect(dropIndex(boxes, 3, -5000)).toBe(0);
    expect(dropIndex(boxes, 3, -35)).toBe(2);
  });
});

describe('shifts', () => {
  it('abre espaço do tamanho do item e o leva ao novo lugar', () => {
    expect(shifts(boxes, 0, 2)).toEqual([136, -48, -48, 0]);
    expect(shifts(boxes, 2, 0)).toEqual([48, 48, -136, 0]);
    expect(shifts(boxes, 1, 1)).toEqual([0, 0, 0, 0]);
  });
  it('mantém os itens colados, sem sobrepor, com alturas diferentes', () => {
    for (let from = 0; from < 4; from++) for (let over = 0; over < 4; over++) {
      const s = shifts(boxes, from, over);
      const moved = boxes.map((b, i) => ({ top: b.top + s[i], bottom: b.bottom + s[i] })).sort((a, b) => a.top - b.top);
      expect(moved.slice(1).map((b, i) => b.top - moved[i].bottom)).toEqual([8, 8, 8]);
    }
  });
});

describe('parsePrefs', () => {
  it('usa o padrão quando não há nada ou o texto está quebrado', () => {
    expect(parsePrefs(null).asked).toBe(false);
    expect(parsePrefs('{x').tone).toBe('sino');
  });
  it('corrige som e volume inválidos', () => {
    const p = parsePrefs('{"asked":true,"tone":"xx","volume":900}');
    expect([p.asked, p.tone, p.volume]).toEqual([true, 'sino', 100]);
  });
});
