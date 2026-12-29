const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/lib/competition-routes.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const helper={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/lib/route-presentation.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(helper,helper.exports);
const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,n=>n==='./route-presentation'?helper.exports:require(n));
const {competitionRoute}=mod.exports;
const root=path.join(__dirname,'../app');
const families=['desafio','desafios','despique-vivo','foge','gvg','race','shadow','sombra','territorio','marca','organizar','convite'];
let count=0;
for(const family of families){for(const name of fs.readdirSync(path.join(root,family))){if(!name.endsWith('.tsx'))continue;const route='/'+family+'/'+name.slice(0,-4);assert(competitionRoute(route),route+' not classified');count++;}}
for(const route of ['/patrocinado','/rankings','/meu-lugar','/estafeta','/chase','/sala','/sala-convidar'])assert(competitionRoute(route));
for(const route of ['/inicio','/competir','/comunidade','/perfil','/notificacoes','/conta/numero','/carteira'])assert.equal(competitionRoute(route),null);
for(const route of ['/foge/ao-vivo','/race/ao-vivo','/shadow/ao-vivo','/territorio/fechar','/despique-vivo/corredor','/gvg/piloto','/gvg/fiscal','/organizar/ao-vivo'])assert(competitionRoute(route).live);
assert(competitionRoute('/foge/canal').chat);assert(competitionRoute('/gvg/conversas').chat);assert(competitionRoute('/rankings').tabbed);
console.log('PASS: '+count+' competition route files classified; live and chat exclusions protected');
