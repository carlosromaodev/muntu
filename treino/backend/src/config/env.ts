import { readFileSync } from 'node:fs';
import { z } from 'zod';

const DEV_SECRET = 'muntu-treinos-segredo-de-desenvolvimento-nao-usar';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3100),
  DATABASE_URL: z.string().default('pglite://./.data/treinos'),
  JWT_SECRET: z.string().min(32).default(DEV_SECRET),
  ACCESS_TOKEN_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(60),
  /** SMS pela Ombala (código de entrada). Sem chave, o código só aparece no ecrã (desenvolvimento). */
  OMBALA_TOKEN: z.string().default(''),
  /** Nome do remetente registado no painel da Ombala (ex.: MUNTU). */
  OMBALA_REMETENTE: z.string().default('MUNTU'),
  OMBALA_API_URL: z.string().default('https://api.useombala.ao'),
  /**
   * Voz (src/voice). Provedores por ordem, separados por vírgula: o primeiro que responder gera o áudio.
   * "device" não gera nada no servidor: a app usa a voz do telemóvel quando nenhum provedor responde.
   */
  VOICE_PROVIDERS: z.string().default('elevenlabs,device'),
  /** Língua da voz: "pt" (por omissão, sempre português) ou "device" para seguir a língua do telemóvel. */
  VOICE_LANGUAGE: z.string().default('pt'),
  /** Onde ficam os ficheiros de áudio já gerados (nunca se gera o mesmo texto duas vezes). */
  VOICE_CACHE_DIR: z.string().default('./.data/voz'),
  /** Máximo de áudios novos por pessoa e por dia: com o nome dela e no total. */
  VOICE_DAILY_PERSONAL: z.coerce.number().int().min(0).default(40),
  VOICE_DAILY_TOTAL: z.coerce.number().int().min(0).default(600),
  /** ElevenLabs (https://elevenlabs.io). Sem chave, este provedor fica desligado. */
  ELEVENLABS_API_KEY: z.string().default(''),
  /** Modelo: eleven_v3 entende expressões ([excited], [whispers]…); eleven_flash_v2_5 é o mais rápido. */
  ELEVENLABS_MODEL: z.string().default('eleven_v3'),
  /** Voz por omissão e, se quiseres, uma por língua (ELEVENLABS_VOICE_PT, _EN, _FR, _ES). */
  ELEVENLABS_VOICE_ID: z.string().default('EXAVITQu4vr4xnSDxMaL'),
  /**
   * Sem ELEVENLABS_VOICE_PT, a API procura sozinha na Voice Library uma voz com sotaque de Angola
   * (ou, se não houver, de África lusófona e depois de Portugal), junta-a à conta e guarda a escolha.
   */
  ELEVENLABS_AUTO_VOICE: z.enum(['on', 'off']).default('on'),
  ELEVENLABS_VOICE_PT: z.string().default(''),
  ELEVENLABS_VOICE_EN: z.string().default(''),
  ELEVENLABS_VOICE_FR: z.string().default(''),
  ELEVENLABS_VOICE_ES: z.string().default(''),
  ELEVENLABS_API_URL: z.string().default('https://api.elevenlabs.io'),
  /**
   * Pagamentos (src/wallet): Multicaixa Express e referência.
   *  - "simulado": desenvolvimento e testes. O Express aprova sozinho ao fim de PAGAMENTOS_ATRASO_S
   *    (os números acabados em 0000 recusam por saldo insuficiente) e a referência confirma-se igual.
   *  - "gateway": o pedido segue para o gateway e a confirmação chega a POST /v1/pagamentos/notificacao,
   *    assinada com PAGAMENTOS_SEGREDO (HMAC SHA-256 do corpo, no cabeçalho x-muntu-assinatura).
   *  - "desligado": só a carteira funciona (por omissão em produção, até haver contrato com o gateway).
   */
  PAGAMENTOS_MODO: z.enum(['simulado', 'gateway', 'desligado']).optional(),
  PAGAMENTOS_GATEWAY_URL: z.string().default(''),
  PAGAMENTOS_GATEWAY_TOKEN: z.string().default(''),
  PAGAMENTOS_SEGREDO: z.string().default(''),
  PAGAMENTOS_ATRASO_S: z.coerce.number().int().min(0).default(4),
  /** Entidade das referências Multicaixa atribuída ao MUNTU. */
  PAGAMENTOS_ENTIDADE: z.string().default('11223'),
  /** Chave (64 hexadecimais) para cifrar os dados do BI. Vazio = derivada do JWT_SECRET. */
  BI_CHAVE: z.string().default(''),
  /** Endereço público dos links de convite (muntu.ao/d/7KQ2) e da página web do convite. */
  PUBLIC_URL: z.string().default('https://muntu.ao'),
  /** Fotos e vídeos das publicações. */
  MEDIA_DIR: z.string().default('./.data/media'),
  /** Endereço público da API (para o Google e a Apple voltarem): https://treinos.muntu.ao/v1. Vazio = o do pedido. */
  API_PUBLIC_URL: z.string().default(''),
  /** Entrar com Google (A2, A2b): cliente OAuth "Aplicação Web" da Google Cloud. Vazio = desligado. */
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  /** Entrar com a Apple: Services ID, equipa, chave (.p8, com 
) e o id da chave. Vazio = desligado. */
  APPLE_CLIENT_ID: z.string().default(''),
  APPLE_TEAM_ID: z.string().default(''),
  APPLE_KEY_ID: z.string().default(''),
  APPLE_PRIVATE_KEY: z.string().default(''),
  /** Para onde o Google e a Apple podem devolver a pessoa (início dos endereços, separados por vírgula). */
  SOCIAL_VOLTAS: z.string().default('muntu-treinos://,exp://,http://localhost,http://127.0.0.1,https://treinos.muntu.ao'),
});

export type Env = z.infer<typeof schema>;

/**
 * Lê o ficheiro .env da pasta do backend (se existir) sem apagar o que já vem do sistema.
 * Formato: NOME=valor, uma por linha; # comenta.
 */
export function loadDotEnv(file = '.env', target: Record<string, string | undefined> = process.env) {
  let text = '';
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (!m || line.trim().startsWith('#')) continue;
    const v = m[2]!.replace(/^(['"])(.*)\1$/, '$2');
    if (!target[m[1]!]) target[m[1]!] = v; // vazio no ambiente do Windows não tapa o .env
  }
}

/** Lê e valida a configuração. Em produção, os segredos por omissão são recusados. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const env = schema.parse(source);
  if (env.NODE_ENV === 'production') {
    if (env.JWT_SECRET.startsWith(DEV_SECRET)) throw new Error('JWT_SECRET tem de ser definido em produção.');
    if (!env.DATABASE_URL.startsWith('postgres')) throw new Error('Em produção, DATABASE_URL tem de apontar para PostgreSQL.');
    if (!env.OMBALA_TOKEN) throw new Error('Em produção, OMBALA_TOKEN tem de estar definido (SMS do código de entrada).');
    if (env.PAGAMENTOS_MODO === 'simulado') throw new Error('Em produção, os pagamentos não podem ser simulados.');
    if (env.PAGAMENTOS_MODO === 'gateway' && (!env.PAGAMENTOS_GATEWAY_URL || env.PAGAMENTOS_SEGREDO.length < 32)) throw new Error('PAGAMENTOS_GATEWAY_URL e PAGAMENTOS_SEGREDO (32+ caracteres) são obrigatórios com o gateway.');
  }
  env.PAGAMENTOS_MODO ??= env.NODE_ENV === 'production' ? 'desligado' : 'simulado';
  return env;
}

export const ENV = Symbol('ENV');
