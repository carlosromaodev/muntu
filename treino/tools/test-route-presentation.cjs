const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map(),root=path.resolve(__dirname,'..');
function load(file){if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',js)(m,m.exports,p=>p.startsWith('.')?load(path.resolve(path.dirname(file),p+'.ts')):require(p));return m.exports;}
const lib=path.join(root,'src/lib'),{canonicalRoute,isStandaloneRoute,isWrappedTabRoute}=load(path.join(lib,'route-presentation.ts')),
 {competitionRoute}=load(path.join(lib,'competition-routes.ts')),{socialRoute}=load(path.join(lib,'social-routes.ts'));
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?files(path.join(dir,d.name)):d.name.endsWith('.tsx')?[path.join(dir,d.name)]:[]);}
const app=path.join(root,'app'),all=files(app),results=[];
for(const file of all){
 const route=canonicalRoute(path.relative(app,file).replace(/\.tsx$/,''));
 const raw=fs.readFileSync(file,'utf8'),wrapped=raw.includes('<WithTab')||['inicio','competir','comunidade','perfil','treinar'].includes(route);
 const model=competitionRoute(route)??socialRoute(route);
 if(route.endsWith('_layout')||route==='+not-found'){results.push({route,kind:'layout'});continue;}
 assert(model||isStandaloneRoute(route),'unclassified route: '+route);
 assert.equal(isWrappedTabRoute(route),wrapped,'native inset/wrapper mismatch: '+route);
 if(model)assert.equal(model.tabbed,wrapped,'contextual model wrapper mismatch: '+route);
 results.push({route,kind:model?model.live?'live':model.chat?'chat':model.label:'standalone'});
}
const actual=new Set(results.map(x=>x.route));
const targets=new Set();
for(const file of files(path.join(root,'src'))){
 const source=fs.readFileSync(file,'utf8');
 for(const m of source.matchAll(/(?:href\s*=\s*\{?\s*|(?:router\.(?:push|replace|navigate)|nav|go|onNavigate)\s*\(\s*)['"`](\/[^'"`\s\}\$\\]*)/g)){
  const r=canonicalRoute(m[1].split('?')[0]);if(!r)continue;
  if(actual.has(r))targets.add(r);else if(![...actual].some(p=>p.includes('[')&&new RegExp('^'+p.replace(/\[[^\]]+\]/g,'[^/]+')+'$').test(r)))throw new Error('Unresolved literal destination '+r+' from '+path.relative(root,file));
 }
}
console.log('PASS',all.length,'route files inventoried, correct contextual/standalone wrappers; literal targets validated:',targets.size);
