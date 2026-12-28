// node tools/test-avisos.cjs [backend/<pasta-de-compilacao>]
// O argumento opcional exercita o cliente com o Fastify e PostgreSQL em memória.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { pathToFileURL } = require('node:url');
const base = path.resolve(__dirname, '..');
function load(file, deps = {}) {
  const src = fs.readFileSync(path.join(base, 'packages/shared/src', file), 'utf8');
  const code = ts.transpileModule(src, {fileName:file, compilerOptions:{
    target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.React, esModuleInterop:true,
  }}).outputText;
  const result = {};
  Function('exports','require','__DEV__',code)(result,k=>deps[k] ?? require(k),true);
  return result;
}
const data = load('data/mobile.ts');
const domain = load('mobile/notices.ts', {'../data/mobile':data});
const {demoClient, apiClient, team, destinations, destination, filtered} = domain;
const roles = Object.keys(data.ROLE_INFO);
const route = s => fs.readFileSync(path.join(base, 'apps/ios-android/app', s + '.tsx'), 'utf8');

async function local() {
  const demo = demoClient();
  assert.deepEqual(team, ['rececao','financas','pt','dt']);
  assert.equal(roles.length,6);
  for (const r of roles) {
    for (const t of load('mobile/nav.ts').TABS[r]) assert.ok(route(r+'/'+t.route));
    const f = await demo.inbox(r);
    assert.equal(f.naoLidos,f.avisos.length);
    assert.equal(f.avisos.some(n=>n.id==='n1'), r==='rececao');
    assert.equal(f.avisos.some(n=>n.id==='n2'), team.includes(r));
    if(team.includes(r)) {
      assert.match(route(r+'/avisos'), /AvisosRecebidos/);
      assert.match(route(r+'/turno'), /Turno/);
    }
    if(r!=='dono'){
      await assert.rejects(demo.sent(r));
      await assert.rejects(demo.send(r,{destino:'membro',prioridade:'urgente',texto:'Sem acesso'}));
    }
  }
  assert.match(route('notificacoes'),/Central/);
  assert.match(route('notificacao'),/DetalheAviso/);
  assert.match(route('avisos-equipa'),/EnviarAviso/);
  assert.ok(route('filiais'));
  for(const [ctx,[receiver,link]] of Object.entries(destinations)) {
    assert.ok(route(link));
    const msg=await demo.send('dono',{destino:receiver,prioridade:'urgente',texto:'  Amostra  ',contexto:ctx});
    assert.equal(msg.texto,'Amostra');
    for(const r of roles){
      assert.equal(destination(r,msg)?.route,r===receiver?link:undefined);
      if (r!==receiver) {
        await assert.rejects(demo.detail(r,msg.id));
        await assert.rejects(demo.read(r,msg.id));
        continue;
      }
      assert.ok(filtered((await demo.inbox(r)).avisos,'urgentes').some(n=>n.id===msg.id));
      assert.equal((await demo.detail(r,msg.id)).lidoEm,null);
      const when=(await demo.read(r,msg.id)).lidoEm;
      assert.ok(when);assert.equal((await demo.read(r,msg.id)).lidoEm,when);
      assert.equal((await demo.sent('dono')).find(m=>m.id===msg.id).lidos,1);
    }
  }
  for (const contexto of ['agenda','__proto__','https://example.org','/dono/aprovacoes']) {
    const invalid={destino:'membro',prioridade:'normal',texto:'x',contexto};
    await assert.rejects(demo.send('dono',invalid));
    assert.equal(destination('membro',invalid),null);
  }
  for(const texto of [' ', 'x'.repeat(1001)]) await assert.rejects(demo.send('dono',{destino:'pt',prioridade:'normal',texto}));
  const m=await demo.send('dono',{destino:'equipa',prioridade:'normal',texto:'Reunião'});
  assert.equal(m.total,4);
  for(const r of roles) assert.equal((await demo.inbox(r)).avisos.some(n=>n.id===m.id),team.includes(r));
  assert.ok((await demo.readAll('pt')).marcados);
  assert.equal((await demo.readAll('pt')).marcados,0);
  assert.equal((await demo.inbox('pt')).naoLidos,0);
  assert.equal((await demo.detail('dt',m.id)).lidoEm,null);
  assert.equal((await demo.sent('dono'))[0].lidos,1);
  await assert.rejects(apiClient('https://api.invalid/v1',()=>null).inbox('dono'));
  console.log('OK 6 perfis, 7 contextos, rotas, filtros, detalhe, envio, leitura individual e colectiva');
}

async function storeTest() {
  const {useMuntu} = load('store/useMuntu.ts', {'../data/mobile':data});
  const {useInbox,mark,reload,bindNotices} = load('mobile/noticeFeed.ts', {
    '../store/useMuntu':{useMuntu}, './notices':domain, react:{useCallback:f=>f},
    'expo-router':{useFocusEffect:()=>{}}, zustand:{create:fn=>{
      const s=require('zustand/vanilla').createStore(fn);
      return Object.assign(()=>s.getState(),s);
    }},
  });
  const sign=r=>useMuntu.getState().signIn(r);
  sign('rececao');await reload();assert.equal(useInbox('rececao').count,3);
  await mark('rececao','n1');assert.equal(useInbox('rececao').count,2);
  sign('pt');assert.equal(useInbox('pt').items.length,0);await reload();
  assert.equal(useInbox('pt').count,2);assert.equal(await mark('rececao'),false);
  await mark('pt');assert.equal(useInbox('pt').count,0);
  sign('rececao');await reload();assert.equal(useInbox('rececao').count,2);
  let resolve;
  bindNotices({...demoClient(),inbox:()=>new Promise(r=>{resolve=r;})});
  assert.ok(useInbox('rececao').busy);
  sign('dono');resolve({avisos:[],naoLidos:88});await Promise.resolve();
  assert.equal(useInbox('dono').count,0);
  bindNotices({...demoClient(),demo:false,inbox:async()=>{throw Error('offline');}});
  await new Promise(r=>setImmediate(r));
  assert.ok(useInbox('dono').error);assert.equal(useInbox('dono').items.length,0);
  useMuntu.getState().signOut();
  assert.equal(useInbox('dono').role,null);
  console.log('OK badge, mudança de perfil, resposta tardia, falha sem fallback e saída');
}

async function integration(dir) {
  const {setup,gym}=await import(pathToFileURL(path.resolve(base,dir,'test/helpers.js')).href);
  const t=await setup(), original=global.fetch;
  try {
    const g=await gym(t);
    global.fetch=async(url,options)=>{
      const u=new URL(url);assert.equal(u.origin,'https://test.invalid');
      const r=await t.app.inject({method:options.method,url:u.pathname+u.search,headers:options.headers,payload:options.body});
      return new Response(r.body,{status:r.statusCode});
    };
    const make=jwt=>apiClient('https://test.invalid/v1',()=>jwt);
    const dono=make(g.dono),front=make(g.rececao.token);
    const sent=await dono.send('dono',{destino:'rececao',prioridade:'urgente',texto:'Porta 2',contexto:'entradas'});
    assert.equal(sent.total,2);
    const feed=await front.inbox('rececao');
    assert.equal(feed.naoLidos,1);assert.equal(feed.avisos[0].id,sent.id);
    const notice=await front.detail('rececao',sent.id);
    assert.equal(destination('rececao',notice).route,'/rececao/entradas');
    assert.ok((await front.read('rececao',sent.id)).lidoEm);
    assert.equal((await front.readAll('rececao')).marcados,0);
    assert.equal((await dono.sent('dono'))[0].lidos,1);
    await assert.rejects(front.inbox('dono'));
    await assert.rejects(make(g.financas.token).detail('financas',sent.id));
    console.log('OK cliente móvel com Fastify, JWT de teste e base isolada em memória');
  } finally {global.fetch=original;await t.close();}
}
(async()=>{await local();await storeTest();await screens();if(process.argv[2])await integration(process.argv[2]);})()
  .catch(e=>{console.error(e);process.exitCode=1;});

// Smoke test de composição TSX com componentes anfitriões em memória. Sem emulador.
async function screens() {
  const React = require('react');
  const mocks={react:React,'react-native':{View:'view',ActivityIndicator:'loader',Platform:{OS:'android'}}};
  const routes=[], calls=[];
  let role='dono', params={};
  const nav=load('mobile/nav.ts');
  const router={navigate:r=>routes.push(r),push:r=>routes.push(r),replace:r=>routes.push(r)};
  const useMuntu=f=>f({role,signIn:r=>{throw Error('Troca indevida '+r)}});
  useMuntu.getState=()=>({role});
  const api=demoClient();
  const group={...mocks,
    'expo-router':{useRouter:()=>router,useLocalSearchParams:()=>params,usePathname:()=>nav.home(role),Redirect:'redirect',useFocusEffect:cb=>React.useEffect(cb,[cb])},
    'expo-router/tabs':{Tabs:'tabs'},
    '../store/useMuntu':{useMuntu},'../../store/useMuntu':{useMuntu},
    '../theme/tokens':{C:{},type:()=>({})},'../../theme/tokens':{C:{},type:()=>({})},
    '../../data/mobile':data,'../data/mobile':data,'../nav':nav,'./nav':nav,
    '../notices':domain,'./notices':domain,
    '../RefreshPage':{RefreshAction:React.createContext(null)},
    '../Layout':{StackScreen:'stack',TabScreen:'tab',Section:'section'},'./Layout':{},
  };
  const ui=new Proxy({useToast:()=>s=>calls.push(s)}, {get:(o,k)=>o[k]||String(k).toLowerCase()});
  group['../../ui']=group['../ui']=ui;
  let feed;
  const feedApi={useInbox:()=>feed,noticesFor:()=>api,identity:()=>1,reload:async()=>{},mark:async(r,id)=>{await api.read(r,id);return true;}};
  group['./noticeFeed']=group['../noticeFeed']=feedApi;
  let pos,slots,effects;
  const hooks={...React,
    useRef(x){return slots[pos++]??={current:x}},
    useState(x){const i=pos++;if(!(i in slots))slots[i]=x;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]},
    useCallback(fn,deps){const i=pos++,prev=slots[i];if(!prev||deps.some((d,j)=>prev.deps[j]!==d))slots[i]={fn,deps};return slots[i].fn},
    useEffect(fn,deps){const i=pos++,prev=slots[i];if(!prev||deps.some((d,j)=>prev[j]!==d)){slots[i]=deps;effects.push(fn)}}
  };
  group.react=hooks;
  group['expo-router'].useFocusEffect=fn=>hooks.useEffect(fn,[fn]);
  const {Central,AvisosRecebidos,DetalheAviso,EnviarAviso}=load('mobile/screens/central.tsx',group);
  const {NoticeBell}=load('mobile/NoticeBell.tsx',group);
  const {RoleTabs}=load('mobile/Navigation.tsx',group);
  const flatten=n=>{
    if(Array.isArray(n))return n.flatMap(flatten);
    if(!n?.props)return [];
    if(typeof n.type==='function') return flatten(n.type(n.props));
    return [n,...flatten(n.props.children)];
  };
  const paint=async(fn,props={},fresh=true)=>{
    if(fresh)slots=[];
    let tree;
    for(let i=0;i<3;i++){
      pos=0;effects=[];
      tree=flatten(fn(props));if(!effects.length)break;
      effects.forEach(f=>f());await new Promise(resolve=>setImmediate(resolve));
    }
    return tree;
  };
  const button=(tree,label)=>tree.find(t=>t.type==='button'&&t.props.label===label)?.props;
  for (const r of roles) {
    role=r;
    const box=await api.inbox(role);
    feed={items:box.avisos,count:box.naoLidos,loaded:true,busy:false,demo:true,error:null};
    const b=await paint(NoticeBell,{role});
    b.find(t=>t.type==='press').props.onPress();
    const tab=team.includes(r);
    assert.equal(routes.pop(),tab?'/'+r+'/avisos':'/notificacoes');
    const inbox=await paint(tab?AvisosRecebidos:Central,{role});
    assert.ok(button(inbox,'Marcar todos como lidos'));
    inbox.find(t=>t.type==='press').props.onPress();
    const opened=routes.pop();assert.equal(opened.pathname,'/notificacao');
    params=opened.params;
    const detail=await paint(DetalheAviso);
    await button(detail,'Marcar como lido').onPress();
    assert.ok((await api.detail(r,params.id)).lidoEm);
    if(r!=='dono'){
      assert.equal((await paint(EnviarAviso))[0].type,'redirect');
      assert.equal((await paint(RoleTabs,{role:'dono'}))[0].type,'redirect');
    }
  }
  role='dono';
  let form=await paint(EnviarAviso);
  form.find(t=>t.type==='chipgroup').props.onChange('membro');
  form.find(t=>t.type==='textarea').props.onChangeText('Mensagem só para membros');
  form=await paint(EnviarAviso,{},false);
  const action=button(form,'Simular envio');
  assert.equal(action.disabled,false);
  await Promise.all([action.onPress(),action.onPress()]);
  assert.equal((await api.inbox('membro')).avisos.filter(n=>n.texto==='Mensagem só para membros').length,1);
  assert.equal(calls.length,1);
  role=null;
  for(const fn of [Central,DetalheAviso,EnviarAviso]) assert.equal((await paint(fn))[0].props.href,'/');
  console.log('OK TSX dos seis perfis, sino, lista, detalhe, leitura, protecção de rotas e envio duplo');
}
