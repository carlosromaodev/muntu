// Testes isolados dos componentes. Corre na raiz de treino com node tools/test-entrada.cjs.
// Sem Metro, base de dados, sensores, telefone ou rede. A navegação e as respostas da API são simuladas.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const React = require('react');
const calls = [], routes = [];
let data, params, terms, reduced, slots, cursor, effects, end, focus, resume, component;
let complete, fail;
const store = state => Object.assign(fn => fn(state), {getState:()=>state});
const session = store({set: p => Object.assign(session.getState(),p)});
const hooks = {...React,
  useState(initial) {
    const i=cursor++;
    if (!(i in slots)) slots[i]=initial;
    return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];
  },
  useRef(value) {return slots[cursor++] ??= { current:value };},
  useCallback(fn) {return slots[cursor++] ??= fn;},
  useEffect(fn,deps) {
    const i=cursor++, prev=slots[i];
    if (!prev || !deps || deps.some((d,j)=>!Object.is(d,prev.deps[j]))) {
      effects.push(()=>{prev?.stop?.(); slots[i]={deps,stop:fn()};});
    }
  }
};
const sub = () => ({remove(){}});
const uxRules={};
Function('exports',ts.transpileModule(fs.readFileSync('src/lib/ux-rules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(uxRules);
const mocks = {
  '../lib/ux-rules':uxRules,
  react:hooks,
  'react-native':{Animated:{View:'AnimatedView',Value:class { setValue(){} interpolate(){return 1;} },
    timing:()=>({start:cb=>{end=()=>cb({finished:true});},stop(){}}),
    parallel:()=>({start:cb=>{end=()=>cb({finished:true});},stop(){}})},
    StyleSheet:{create:x=>x},Platform:{OS:'android'},Easing:{linear:x=>x,bezier:()=>x=>x,out:x=>x,quad:x=>x,cubic:x=>x},
    AccessibilityInfo:{addEventListener:sub,isReduceMotionEnabled:async()=>reduced},
    AppState:{addEventListener:(_,f)=>{resume=f;return sub();}}},
  'react-native-reanimated':{useReducedMotion:()=>reduced,FadeIn:{duration:()=>null},FadeInDown:{duration:()=>null},View:'Animated'},
  'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:18,bottom:16})},
  'expo-router':{router:{push:p=>routes.push(p),replace:p=>routes.push(p)},useLocalSearchParams:()=>params,
    useFocusEffect(fn){hooks.useEffect(()=>{focus=fn;fn();},[fn]);}},
  zustand:{create:fn=>{const obj=fn(p=>Object.assign(obj,p));return store(obj);}},
  '../lib/api':{useSession:session,api:async(path,opt)=>{
    calls.push([path,opt]);
    if (path==='/auth/codigo') return {codigoDev:'123456',reenviarEm:60};
    if (path==='/auth/verificar') {
      if(fail) throw new Error('Código inválido');
      return {perfilCompleto:complete,userId:'teste',accessToken:'simulado',refreshToken:'teste'};
    }
    if (path==='/eu') return {nome:'Teste'};
    throw new Error(path);
  }},
  '../store':{useTreino:store({setPermsSeen(){}})},
  './definicoes':{useTermos:f=>f({ok:terms,set:x=>{terms=x;}})},
  '../theme':{C:{},T:{},F:{},GUTTER:20},
  '../dock-system-bar':{useDockSystemBar(){}},'../lib/fmt':{dur:String},'../motion':{haptic(){}},'../responsive':{useFrame:()=>({width:360,height:740})}
};
function load(name) {
  const file='src/screens/'+name+'.tsx';
  const {outputText}=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}});
  const out={};
  const stub = id=>new Proxy(mocks[id]||{},{get:(obj,key)=> key==='__esModule'?false:obj[key]??String(key)});
  Function('exports','require','setInterval',outputText)(out,stub,()=>0);
  return out;
}
const {IntroScreen,WelcomeScreen}=load('intro');
const {NumeroScreen,CodigoScreen}=load('conta');
function frame(){
  cursor=0; effects=[];
  data=component();
  effects.forEach(f=>f());
}
function mount(c,p={}) {
  for(const s of slots||[]) s?.stop?.();
  slots=[];component=c;params=p;end=undefined;routes.length=0;calls.length=0;frame();frame();
}
function nodes(n=data) {
  if(Array.isArray(n))return n.flatMap(x=>nodes(x));
  if(!n?.props)return [];
  return [n,...(n.props.children==null?[]:nodes(n.props.children))];
}
function get(type,label) {
  const n=nodes().find(t=>t.type===type&&(!label||t.props.label===label||t.props.accessibilityLabel===label||t.props.children?.props?.children===label));
  assert.ok(n,type+' '+(label||''));
  return n.props;
}
function reset(token=null, hydrated=true) {
  Object.assign(session.getState(),{hydrated,accessToken:token,ultimo:null});
  reduced=false;terms=false;fail=false;
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
  reset(); mount(IntroScreen);
  const early=get('Pressable','Começar a correr');
  assert.ok(early.disabled);early.onPress();assert.deepEqual(routes,[]);
  end();frame();resume('active');await tick();frame();assert.deepEqual(routes,[]);
  const go=get('Pressable','Começar a correr');
  assert.equal(go.disabled,false);go.onPress();go.onPress();
  assert.deepEqual(routes,['/boas-vindas']);assert.deepEqual(calls,[]);
  console.log('OK abertura, regresso, espera e toque duplo');
  reset(null,false);mount(IntroScreen);end();frame();
  assert.ok(get('Pressable').disabled);reset('sessao');frame();frame();
  assert.deepEqual(routes,['/inicio']);
  reset('sessao'); reduced=true; mount(IntroScreen);
  assert.equal(end,undefined);assert.deepEqual(routes,['/inicio']);
  reset();reduced=true;mount(IntroScreen);
  assert.equal(get('Pressable').disabled,false);assert.deepEqual(routes,[]);
  console.log('OK sessão restaurada, leitura tardia e redução de movimento');
  mount(WelcomeScreen);
  const jumps=nodes().filter(t=>t.props.accessibilityState?.selected!==undefined);
  assert.equal(jumps.length,4);
  for(let i=0;i<4;i++){
    jumps[i].props.onPress();frame();
    assert.equal(nodes().filter(t=>t.props.accessibilityState?.selected).length,1);
    if(i===2){
      const map=nodes().find(t=>t.type.name==='TerritoryCanvas');
      const model=nodes(map.type(map.props)).find(t=>t.type==='RealMap').props;
      assert.ok(model.interactive);assert.ok(model.territoryLabels);assert.equal(model.territory.features.length,3);
      assert.ok(model.territory.features.some(f=>f.properties.nome==='Território do André'));assert.equal(model.me,undefined);
    }
  }
  get('Pressable','Criar conta').onPress();get('Pressable','Já tenho conta').onPress();
  assert.deepEqual(routes,['/conta/numero']);focus();get('Pressable','Já tenho conta').onPress();
  assert.equal(routes.at(-1),'/conta/numero?entrar=1');
  console.log('OK quatro etapas, mapa de exemplo, criar conta e entrar');
  reset();mount(WelcomeScreen);
  const currentStep=()=>nodes().find(t=>t.props.accessibilityState?.selected)?.props.accessibilityLabel;
  const next=get('Pressable','Avançar. Competição');
  const root=nodes().find(t=>t.props.testID==='welcome-frame').props;
  const button=nodes().find(t=>t.props.testID==='welcome-next').props;
  root.ref.current={measureInWindow: cb=>cb(100,25,360,740)};
  button.ref.current={measureInWindow: cb=>cb(183,670,194,50)};
  next.onPress({nativeEvent:{pageX:365,pageY:714}});next.onPress();frame();
  const circle=nodes().find(t=>t.props.testID==='welcome-reveal').props.style;
  assert.equal(circle.left+circle.width/2,180);
  assert.equal(circle.top+circle.height/2,670);
  assert.equal(currentStep(),'Corrida com GPS');
  assert.ok(get('Pressable','Voltar').disabled);
  end();frame();assert.equal(currentStep(),'Competição');
  assert.ok(nodes().find(t=>t.props.testID==='welcome-reveal'), 'new page remains masked during retract');
  end();frame();assert.equal(get('Pressable','Voltar').disabled,false);
  const back=nodes().find(t=>t.props.testID==='welcome-back').props;
  back.ref.current={measureInWindow: cb=>cb(118,627,48,44)};
  get('Pressable','Voltar').onPress();frame();
  const reverse=nodes().find(t=>t.props.testID==='welcome-reveal').props.style;
  assert.equal(reverse.left+reverse.width/2,42);
  assert.equal(reverse.top+reverse.height/2,624);
  end();frame();end();frame();
  assert.equal(currentStep(),'Corrida com GPS');
  console.log('OK expansão, bloqueio de toque duplo, retorno e navegação');
  for(const existing of [false,true]){
    reset();mount(NumeroScreen,existing?{entrar:'1'}:{});
    get('TextInput').onChangeText('814');frame();get('TextInput').onSubmitEditing();
    assert.equal(calls.length,0);
    get('TextInput').onChangeText('+244 923 123 456');frame();
    assert.equal(get('TextInput').value,'923 123 456');
    if(!existing){
      get('TextInput').onSubmitEditing();assert.equal(calls.length,0);
      get('Check').onPress();frame();
    }
    get('TextInput').onSubmitEditing();get('Btn').onPress();await tick();
    assert.equal(calls.length,1);assert.equal(calls[0][0],'/auth/codigo');
    assert.equal(calls[0][1].body.telefone,'923123456');
    assert.equal(routes[0].pathname,'/conta/codigo');
    complete=existing;mount(CodigoScreen,routes[0].params);
    fail=true;get('Mini','Usar este código').onPress();await tick();frame();
    assert.equal(routes.length,0);assert.equal(session.getState().accessToken,null);
    fail=false;const verify=get('Mini','Usar este código');verify.onPress();verify.onPress();await tick();
    assert.equal(calls.filter(c=>c[0]==='/auth/verificar').length,2);
    assert.deepEqual(routes,[existing?'/inicio':'/conta/perfil']);
    assert.equal(session.getState().accessToken,'simulado');
  }
  console.log('OK número, termos, código inválido, nova tentativa, toque duplo e perfis');
})().catch(e=>{console.error(e);process.exitCode=1;});
