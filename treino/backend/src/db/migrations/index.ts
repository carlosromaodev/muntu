import m0001 from './0001_inicial.js';
import m0002 from './0002_perfil_publico.js';
import m0003 from './0003_voz.js';
import m0004 from './0004_salas_conversas.js';
import m0005 from './0005_carteira_desafios.js';
import m0006 from './0006_paridade_desenho.js';
import m0007 from './0007_entrar_google_apple.js';
import m0008 from './0008_saude.js';
import m0009 from './0009_percursos_guardados.js';
import m0010 from './0010_notice_actor.js';
import m0011 from './0011_map_run.js';
import m0012 from './0012_map_run_code.js';
import m0013 from './0013_post_text.js';
import m0014 from './0014_group_posts.js';

/** Migrações por ordem. Nunca alterar uma migração já aplicada: criar uma nova. */
export const MIGRATIONS: [string, string][] = [
  ['0001_inicial', m0001],
  ['0002_perfil_publico', m0002],
  ['0003_voz', m0003],
  ['0004_salas_conversas', m0004],
  ['0005_carteira_desafios', m0005],
  ['0006_paridade_desenho', m0006],
  ['0007_entrar_google_apple', m0007],
  ['0008_saude', m0008],
  ['0009_percursos_guardados', m0009],
  ['0010_notice_actor', m0010],
  ['0011_map_run', m0011],
  ['0012_map_run_code', m0012],
  ['0013_post_text', m0013],
  ['0014_group_posts', m0014],
];
