/* Correção de redação com IA. A chamada sai direto do navegador para o provedor
   escolhido, usando a chave de API que a pessoa cadastrar nas configurações. */

import { parseRoteiro, roteiroPrompt, type RoteiroContext } from './roteiro';
import { ESSAY_MODELS, Store } from './store';
import type { Settings } from './types';

type AiCfg = Settings['ai'];
export type Provider = AiCfg['provider'];

export const PROVIDERS: Record<Provider, { label: string; defaultModel: string; keyHint: string }> = {
  anthropic: { label: 'Claude (Anthropic)', defaultModel: 'claude-sonnet-5-5', keyHint: 'sk-ant-...' },
  openai: { label: 'OpenAI', defaultModel: 'gpt-4.1-mini', keyHint: 'sk-...' },
  gemini: { label: 'Google Gemini', defaultModel: 'gemini-2.5-flash', keyHint: 'AIza...' },
};

function extractJSON(text: string | undefined | null) {
  if (!text) throw new Error('A IA não retornou texto.');
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('A resposta da IA não veio no formato esperado.');
  return JSON.parse(raw.slice(a, b + 1));
}

async function post(url: string, headers: Record<string, string>, body: unknown, who: string) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || 'Erro ' + res.status + ' na API ' + who + '.');
  return data;
}

async function call(cfg: AiCfg, system: string, user: string): Promise<string> {
  const p = cfg.provider || 'anthropic';
  const model = cfg.model || PROVIDERS[p].defaultModel;
  if (p === 'anthropic') {
    const data = await post('https://api.anthropic.com/v1/messages', {
      'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true',
    }, { model, max_tokens: 16000, system, messages: [{ role: 'user', content: user }] }, 'da Anthropic'); // o raciocínio do modelo conta no limite
    if (data.stop_reason === 'refusal') throw new Error('A IA recusou o pedido.');
    if (data.stop_reason === 'max_tokens') throw new Error('A resposta da IA foi cortada. Tente de novo.');
    return (data.content || []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('\n');
  }
  if (p === 'openai') {
    const data = await post('https://api.openai.com/v1/chat/completions', { Authorization: 'Bearer ' + cfg.apiKey }, {
      model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_object' },
    }, 'da OpenAI');
    return data.choices?.[0]?.message?.content;
  }
  if (p === 'gemini') {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey);
    const data = await post(url, {}, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }, 'do Gemini');
    return (data.candidates?.[0]?.content?.parts || []).map((x: { text: string }) => x.text).join('\n');
  }
  throw new Error('Provedor de IA desconhecido.');
}

/* o que a correção precisa saber da redação (o tipo completo vem com a tela de Redações) */
export interface EssayForAI {
  model: string; title?: string; themeText?: string; text?: string; maxLines: number;
  criteria: { name: string; max: number }[];
}

export const AI = {
  configured() { return !!Store.settings.ai?.apiKey; },

  async correctEssay(essay: EssayForAI, lines: number) {
    const cfg = Store.settings.ai;
    if (!cfg.apiKey) throw new Error('Cadastre uma chave de API em Configurações, na aba Inteligência artificial.');
    const models = ESSAY_MODELS as Record<string, { label: string }>;
    const model = models[essay.model] || models.generico;
    const crit = essay.criteria.map((c, i) => i + 1 + '. ' + c.name + ' (nota de 0 a ' + c.max + ')').join('\n');
    const system = 'Você é um corretor experiente de provas discursivas de concursos públicos brasileiros. ' +
      'Corrija com rigor e justiça, como uma banca faria, e escreva os comentários em português do Brasil, em linguagem direta. ' +
      'Responda somente com um objeto JSON válido, sem texto antes ou depois.';
    const user = 'Corrija a redação abaixo.\n\n' +
      'TEMA E COMANDO DA QUESTÃO:\n' + (essay.themeText || essay.title || 'Tema livre') + '\n\n' +
      'MODELO DE CORREÇÃO: ' + model.label + '\n' +
      'CRITÉRIOS:\n' + crit + '\n' +
      (essay.model === 'cebraspe' ? 'Conte também o número de erros de língua portuguesa (NE): grafia, acentuação, morfossintaxe, pontuação, propriedade vocabular.\n' : '') +
      'LIMITE DE LINHAS: ' + essay.maxLines + '. O texto tem aproximadamente ' + lines + ' linhas.\n\n' +
      'TEXTO DO CANDIDATO:\n"""\n' + (essay.text || '') + '\n"""\n\n' +
      'Formato da resposta (JSON):\n' +
      '{"criterios":[{"nome":"<nome do critério>","nota":<número>,"max":<número>,"comentario":"<justificativa curta>"}],' +
      '"erros_lingua":<número inteiro>,"lista_erros":[{"trecho":"<trecho com erro>","correcao":"<como fica>","tipo":"<tipo>"}],' +
      '"pontos_fortes":["..."],"pontos_a_melhorar":["..."],"comentario_geral":"<parágrafo com a avaliação>","sugestao_reescrita":"<reescrita de um parágrafo fraco>"}';
    const obj = extractJSON(await call(cfg, system, user));
    if (!Array.isArray(obj.criterios)) throw new Error('A IA não devolveu as notas por critério.');
    return obj;
  },

  /* divide um tópico grande em partes de estudo */
  async topicRoadmap(ctx: RoteiroContext): Promise<string[]> {
    const cfg = Store.settings.ai;
    if (!cfg.apiKey) throw new Error('Cadastre uma chave de API em Configurações, na aba Inteligência artificial.');
    const system = 'Você é um professor experiente em preparação para concursos públicos brasileiros. Responda somente com um objeto JSON válido, sem texto antes ou depois.';
    const obj = extractJSON(await call(cfg, system, roteiroPrompt(ctx, 'json')));
    const parts = Array.isArray(obj.partes) ? parseRoteiro(obj.partes.filter((x: unknown) => typeof x === 'string').join('\n')) : [];
    if (!parts.length) throw new Error('A IA não devolveu as partes do tópico.');
    return parts;
  },

  async test() {
    const cfg = Store.settings.ai;
    if (!cfg.apiKey) throw new Error('Informe a chave de API.');
    return extractJSON(await call(cfg, 'Responda apenas com JSON.', 'Responda {"ok": true}')).ok === true;
  },
};
