import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {DEMO_WORLD,DEMO_SESSION} from './demo-config';
import {demoWorldRequest,DemoBlocked} from './demo-world';
import {UX} from './ux-rules';
import {boundedFetchText,DeadlineError} from './request-deadline';
import {beginStatus,updateStatus,feedbackSpec} from './interaction-status';

/**
 * Ligação à API do MUNTU RUN (treino/backend, porta 3100).
 *
 * Em desenvolvimento a API passa pelo servidor do Expo em /v1 (metro.config.js):
 * o telemóvel já fala com ele para descarregar a app, por isso chega à API pelo
 * mesmo endereço, também com "tunel" e sem abrir outra porta na firewall.
 * Em Perfil · Servidor dá para escrever outro endereço.
 */
export const API_PORT = 3100;

export function guessApiUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/v1`;
  const host = Constants.expoConfig?.hostUri ?? (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } }).manifest2?.extra?.expoGo?.debuggerHost;
  if (host) {
    const h = host.replace(/\/.*$/, '');
    const name = h.split(':')[0]!;
    const local = /^(\d+\.){3}\d+$/.test(name) || name === 'localhost' || name.endsWith('.local');
    return `${local ? 'http' : 'https'}://${h}/v1`;
  }
  return `http://localhost:${API_PORT}/v1`;
}

type Session = {
  accessToken: string | null;
  refreshToken: string | null;
  userId: string | null;
  telefone: string | null;
  /** Endereço escrito à mão (Perfil · Servidor); vazio = descobrir sozinho. */
  apiOverride: string;
  /** A última conta usada neste telemóvel (A2b · Entrar): fica mesmo depois de sair. */
  ultimo: { telefone: string; nome: string; foto: string | null } | null;
  hydrated: boolean;
  set: (p: Partial<Omit<Session, 'set' | 'clear'>>) => void;
  clear: () => void;
};

export const useSession = create<Session>()(
  persist(
    (set) => ({
      accessToken: DEMO_WORLD?DEMO_SESSION.accessToken:null,
      refreshToken: DEMO_WORLD?DEMO_SESSION.refreshToken:null,
      userId: DEMO_WORLD?DEMO_SESSION.userId:null,
      telefone: DEMO_WORLD?DEMO_SESSION.telefone:null,
      apiOverride: '',
      ultimo: null,
      hydrated: false,
      set: (p) => set(p),
      clear: () => set({ accessToken: null, refreshToken: null, userId: null, telefone: null }),
    }),
    {
      name: DEMO_WORLD?'muntu-run-demonstracao-local':'muntu-treinos-sessao',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ accessToken: s.accessToken, refreshToken: s.refreshToken, userId: s.userId, telefone: s.telefone, apiOverride: s.apiOverride, ultimo: s.ultimo }),
      onRehydrateStorage: () => () => useSession.setState({ hydrated: true }),
    },
  ),
);

export const apiUrl = () => useSession.getState().apiOverride.trim().replace(/\/$/, '') || guessApiUrl();

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
  }
}

let refreshing:Promise<boolean>|null=null;
/** Timer owns both response headers and response-body consumption. */
async function fetchText(url:string,init:RequestInit,deadline:number,mutation=false){
 try{return await boundedFetchText(url,init,deadline);}
 catch(e){if(e instanceof DeadlineError)throw new ApiError('TEMPO_ESGOTADO',mutation?'O servidor não confirmou a operação a tempo. Consulta o estado antes de repetir.':'A resposta demorou demasiado. Tenta atualizar.',0);throw new ApiError('SEM_LIGACAO',mutation?'A ligação foi interrompida. Consulta o estado antes de repetir o pedido.':'Não foi possível contactar o MUNTU RUN. Confirma a rede e tenta novamente.',0);}
}
async function refresh(deadline:number):Promise<boolean>{
 const session=useSession.getState(),rt=session.refreshToken;if(!rt)return false;
 refreshing??=(async()=>{try{
  const {response,body}=await fetchText(apiUrl()+'/auth/renovar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({refreshToken:rt})},Math.min(deadline,Date.now()+10000));
  if(response.status===401||response.status===403)return false;
  if(!response.ok)throw new ApiError('RENOVACAO_INDISPONIVEL','Não foi possível renovar a sessão. Tenta novamente.',response.status);
  const b=JSON.parse(body);
  if(typeof b.accessToken!=='string'||typeof b.refreshToken!=='string')throw new ApiError('RESPOSTA_INVALIDA','A sessão não pôde ser validada.',response.status);
  if(useSession.getState().refreshToken!==rt)return false;
  useSession.getState().set({accessToken:b.accessToken,refreshToken:b.refreshToken});return true;
 }finally{setTimeout(()=>{refreshing=null;},0);}})();
 return refreshing;
}

/** Uma actividade legada nunca é convertida numa corrida. */
export function isRun(a: unknown): a is { desporto: 'corrida' } {
  return !!a && typeof a === 'object' && 'desporto' in a && a.desporto === 'corrida';
}

/** Chama a API. Lança ApiError com a mensagem em português para mostrar. */
async function requestApi<T = any>(path: string, opts: { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown; auth?: boolean; timeoutMs?: number } = {}): Promise<T> {
  if(DEMO_WORLD){try{return demoWorldRequest(path,opts.method??'GET',opts.body) as T;}catch(e){if(e instanceof DemoBlocked)throw new ApiError(e.code,e.message,400);throw e;}}
  const endpoint = path.split('?')[0];
  if (opts.method === 'POST') {
    const batch = (opts.body as { actividades?: unknown } | undefined)?.actividades;
    if ((endpoint === '/actividades' && !isRun(opts.body)) ||
        (endpoint === '/actividades/lote' && (!Array.isArray(batch) || !batch.every(isRun)))) {
      throw new ApiError('DESPORTO_INVALIDO', 'O MUNTU RUN só regista corridas.', 400);
    }
  }
  const method=opts.method??'GET',deadline=Date.now()+(opts.timeoutMs??UX.requestMs),authSession=useSession.getState().userId;
  const doFetch=()=>{const token=useSession.getState().accessToken;return fetchText(apiUrl()+path,{method,headers:{...(opts.body!==undefined?{'content-type':'application/json'}:{}),...(opts.auth!==false&&token?{authorization:`Bearer ${token}`}:{})},body:opts.body!==undefined?JSON.stringify(opts.body):undefined},deadline,method!=='GET');};
  let result=await doFetch();
  if(result.response.status===401&&opts.auth!==false&&await refresh(deadline)&&useSession.getState().userId===authSession)result=await doFetch();
  const r=result.response,text=result.body;
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Resposta que não é da API (página de erro do túnel, proxy…).
    throw new ApiError('RESPOSTA_INVALIDA', `O servidor em ${apiUrl()} não respondeu como a API do MUNTU RUN (erro ${r.status}). Em Perfil · Servidor confirma o endereço.`, r.status);
  }
  if (!r.ok) {
    if (r.status === 401 && opts.auth !== false&&useSession.getState().userId===authSession) useSession.getState().clear();
    throw new ApiError(typeof body?.code==='string'?body.code:'ERRO',typeof body?.message==='string'?body.message:`Erro ${r.status}`,r.status,body?.details);
  }
  // Também protege a aplicação quando se liga a uma versão anterior da API.
  if (!opts.method || opts.method === 'GET') {
    if (endpoint === '/actividades' && Array.isArray(body)) body = body.filter(isRun);
    if (endpoint === '/feed' && Array.isArray(body?.lista)) body.lista = body.lista.filter(isRun);
    if (endpoint && /^\/actividades\/[^/]+$/.test(endpoint) && !isRun(body)) {
      throw new ApiError('CORRIDA_INDISPONIVEL', 'Esta corrida não está disponível.', 404);
    }
  }
  return body as T;
}

/** Only deliberate, user-initiated mutations animate the status capsule.
 * Payment outcomes have their own verified server-state machine in PayFlow. */
export async function api<T=any>(path:string,opts:{method?:'GET'|'POST'|'PATCH'|'PUT'|'DELETE';body?:unknown;auth?:boolean;timeoutMs?:number}={}):Promise<T>{
 const spec=feedbackSpec(path,opts.method??'GET'),id=spec?beginStatus('action',spec.pending):null;
 try{const result=await requestApi<T>(path,opts);if(id!==null&&spec)updateStatus(id,'success',spec.done);return result;}
 catch(e){if(id!==null)updateStatus(id,'error','Não foi possível concluir',e instanceof Error?e.message:undefined);throw e;}
}

/** UUID v7 gerado na app. O servidor reconhece corridas repetidas pelo id. */
export function uuidv7(): string {
  const ms = Date.now();
  const b = new Uint8Array(16);
  for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[0] = (ms / 2 ** 40) & 0xff;
  b[1] = (ms / 2 ** 32) & 0xff;
  b[2] = (ms >>> 24) & 0xff;
  b[3] = (ms >>> 16) & 0xff;
  b[4] = (ms >>> 8) & 0xff;
  b[5] = ms & 0xff;
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
