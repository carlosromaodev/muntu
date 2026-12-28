import { createApp } from './app.js';
import { loadDotEnv, loadEnv } from './config/env.js';

loadDotEnv();
const env = loadEnv();
const { app } = await createApp(env);
await app.listen(env.PORT, '0.0.0.0');
console.log(`MUNTU RUN API a ouvir em http://localhost:${env.PORT}/v1 (base de dados: ${env.DATABASE_URL.split('@').pop()})`);
console.log(env.OMBALA_TOKEN ? `SMS: Ombala, remetente "${env.OMBALA_REMETENTE}".` : 'SMS: desligado (sem OMBALA_TOKEN no .env); o código aparece no ecrã.');
console.log(env.ELEVENLABS_API_KEY ? `Voz: ElevenLabs (${env.ELEVENLABS_MODEL}), cache em ${env.VOICE_CACHE_DIR}.` : 'Voz: sem ELEVENLABS_API_KEY no .env; a app usa a voz do telemóvel.');
