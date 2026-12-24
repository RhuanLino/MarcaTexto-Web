/* Cliente HTTP da Greefy API (Spring Boot, pasta ../api).
   Endereço em NEXT_PUBLIC_API_URL (padrão http://localhost:8080). O token de
   login (JWT) fica no navegador; os dados de estudo ficam só no servidor. */

import type { Account, Challenge, ChallengeMetric, ProfileData, RankingEntry, Settings } from './types';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080').replace(/\/+$/, '');
const TOKEN_KEY = 'mt_token';

/* status 0: não chegou ao servidor (sem rede ou API fora do ar) */
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
  get offline() { return this.status === 0 || this.status >= 500; }
}

let token: string | null | undefined;
let onUnauthorized: (() => void) | null = null;

export const Auth = {
  get token() {
    if (token === undefined) { try { token = localStorage.getItem(TOKEN_KEY); } catch { token = null; } }
    return token;
  },
  set(t: string) { token = t; try { localStorage.setItem(TOKEN_KEY, t); } catch { /* fica só em memória */ } },
  clear() { token = null; try { localStorage.removeItem(TOKEN_KEY); } catch { /* ok */ } },
  /* chamado quando a API recusa o token (expirado ou conta apagada) */
  onUnauthorized(fn: (() => void) | null) { onUnauthorized = fn; },
};

/* body: objeto (vai como JSON) ou arquivo (vai como está, com o próprio tipo) */
async function send(method: string, path: string, body?: unknown, auth = true): Promise<Response> {
  const headers: Record<string, string> = {};
  const file = body instanceof Blob;
  if (body !== undefined) headers['Content-Type'] = file ? body.type : 'application/json';
  if (auth && Auth.token) headers.Authorization = 'Bearer ' + Auth.token;
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method, headers, body: body === undefined ? undefined : file ? body : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Confira a internet ou se a API está no ar.');
  }
  if (res.status === 401 && auth) {
    Auth.clear();
    onUnauthorized?.();
    throw new ApiError(401, 'Sua sessão expirou. Entre de novo.');
  }
  if (!res.ok) {
    let msg = '';
    try { const p = await res.json(); msg = p.detail || p.title || ''; } catch { /* corpo vazio */ }
    if (!msg || msg === 'Invalid request content.') msg = res.status === 400 ? 'Dados inválidos.' : 'Erro ' + res.status + ' na API.';
    throw new ApiError(res.status, msg);
  }
  return res;
}

async function request<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  const res = await send(method, path, body, auth);
  const text = res.status === 204 ? '' : await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const http = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T = void>(path: string) => request<T>('DELETE', path),
  /* arquivo da conta (o endereço exige o token, então não serve direto num <img>) */
  blob: async (path: string) => (await send('GET', path)).blob(),
};

interface TokenResponse { token: string; tokenType: string; expiresAt: number; user: Account }

export const api = {
  /* conta */
  async login(email: string, password: string) {
    const r = await request<TokenResponse>('POST', '/api/auth/login', { email: email.trim(), password }, false);
    Auth.set(r.token);
    return r.user;
  },
  async register(f: { name: string; email: string; password: string; emoji?: string; color?: string }) {
    const r = await request<TokenResponse>('POST', '/api/auth/register', { ...f, name: f.name.trim(), email: f.email.trim() }, false);
    Auth.set(r.token);
    return r.user;
  },
  me: () => http.get<Account>('/api/me'),
  updateMe: (patch: Partial<Pick<Account, 'name' | 'emoji' | 'color' | 'theme' | 'activePlanId'>>) => http.patch<Account>('/api/me', patch),
  changePassword: (currentPassword: string, newPassword: string) => http.put<void>('/api/me/password', { currentPassword, newPassword }),
  deleteAccount: () => http.del('/api/me'),

  /* todos os dados de uma vez */
  data: () => http.get<ProfileData>('/api/me/data'),
  importData: (data: ProfileData) => http.post<ProfileData>('/api/me/data/import', data),
  resetData: () => http.del('/api/me/data'),
  updateSettings: (s: Settings) => http.patch<Settings>('/api/me/settings', s),

  /* competição */
  challenges: () => http.get<Challenge[]>('/api/challenges'),
  createChallenge: (c: { title: string; metric: ChallengeMetric; goal: number; start: string; end: string; participantEmails: string[] }) =>
    http.post<Challenge>('/api/challenges', c),
  deleteChallenge: (id: string) => http.del('/api/challenges/' + encodeURIComponent(id)),
  leaveChallenge: (id: string) => http.post<void>('/api/challenges/' + encodeURIComponent(id) + '/leave'),
  ranking: (id: string) => http.get<RankingEntry[]>('/api/challenges/' + encodeURIComponent(id) + '/ranking'),
};
