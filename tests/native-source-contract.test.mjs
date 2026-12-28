import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {hasRspackRuntime,openDesktopWebview} from './desktop-webview.mjs';
test('source reveal adapter matches installed transcript registry and focus exports',async t=>{
 const archive=await openDesktopWebview();
 if(!archive)return t.skip('no installed desktop bundle');
 t.after(()=>archive.close());
 const assets=archive.webview.assets.files;
 if(hasRspackRuntime(assets))return t.skip('covered by native-rspack-contract.test.mjs');
 const {default:vm}=await import('node:vm');
 const bridge=await readFile(new URL('../web/native-source.js',import.meta.url),'utf8');
 const select=vm.runInNewContext(bridge.slice(0,bridge.indexOf('/* Reveal'))+';nativeSourceModules');
 const build=select(Object.keys(assets).map(n=>'app://-/assets/'+n));
 const entry=assets[build.primaryUrl.split('/').at(-1)];
 const src=(await archive.read(entry)).toString(),exports=src.slice(src.lastIndexOf('export{'));
 const alias=name=>build.exports?.primary[name]||name;
 const registry=exports.match(new RegExp('([\\w$]+) as '+alias('Ip')+'[,}]'))[1],focus=exports.match(new RegExp('([\\w$]+) as '+alias('Lp')+'[,}]'))[1];
 assert.match(src.slice(src.indexOf('function '+registry+'('),src.indexOf('function '+registry+'(')+180),/\.set\(/);
 assert.match(src.slice(src.indexOf('function '+focus+'('),src.indexOf('function '+focus+'(')+240),/scrollIntoView/);
 const sharedEntry=assets[build.sharedUrl.split('/').at(-1)];
 const shared=(await archive.read(sharedEntry)).toString();
 const sharedExports=shared.slice(shared.lastIndexOf('export{'));
 const initialEntry=build.initialUrl?assets[build.initialUrl.split('/').at(-1)]:null;
 const initial=initialEntry?(await archive.read(initialEntry)).toString():'';
 const moduleSource=key=>build.exports?.initial?.[key]?initial:shared;
 const name=key=>moduleSource(key).slice(moduleSource(key).lastIndexOf('export{')).match(new RegExp('([\\w$]+) as '+(build.exports?.initial?.[key]||build.exports?.shared[key]||key).replace(/[$]/g,'\\$')+'[,}]'))[1];
 assert.match(moduleSource('t$'),new RegExp(name('t$')+'=\\w+\\(`RouteScope`'));
 const resolver=name('n7t'),rpc=name('lJt');
 assert.match(shared.slice(shared.indexOf('function '+resolver+'('),shared.indexOf('function '+resolver+'(')+800),/familyBindings.get/);
 assert.match(moduleSource('lJt').slice(moduleSource('lJt').indexOf('function '+rpc+'('),moduleSource('lJt').indexOf('function '+rpc+'(')+1300),/forHost/);
 assert.ok(moduleSource('lJt').includes('hydrateConversationSearchMatch('));
 const initializer=key=>{
  const text=moduleSource(key),binding=name(key).replace(/[$]/g,'\\$');
  const match=text.match(new RegExp(binding+'=[\\w$]+\\([\\w$]+,'));
  assert.ok(match,`exported ${key} must have a native atom initializer`);
  return text.slice(match.index,match.index+650);
 };
 assert.match(initializer('Oj'),/\.has\(`local`\)/);
 assert.match(initializer('XNt'),/backKey:\w+\.pathname/);


});

test('source reveal hydrates the native search hit and preserves the exact target',async()=>{
 const {default:vm}=await import('node:vm');
 const source=await readFile(new URL('../web/native-source.js',import.meta.url),'utf8');
 const hydrate=vm.runInNewContext(source.slice(0,source.indexOf('/* Reveal'))+';hydrateNavigationSource');
 const calls=[],origin={threadId:'thread',turnId:'older-turn',itemId:'assistant-source'};
 const client={
  async sendRequest(method,args){
   calls.push({method,args});
   if(method==='thread/items/list')return {data:[
    {item:{id:'user-source',type:'userMessage',content:[{type:'text',text:'the original request'}]}},
    {item:{id:'assistant-source',type:'agentMessage'}},
   ]};
   return args.cursor?{data:[{turnId:'older-turn',itemId:'user-source',turnCursor:'exact-anchor'}],nextCursor:null}:{data:[{turnId:'different-turn',itemId:'wrong-anchor'}],nextCursor:'next'};
  },
  async hydrateConversationSearchMatch(args){
   if(args.itemId!=='user-source')throw Error('Persisted conversation search match is no longer available');
   calls.push({method:'hydrate',args});
  },
 };
 const target=await hydrate(client,origin);
 assert.equal(calls.at(-1).args.turnCursor,'exact-anchor');
 assert.equal(calls.at(-1).args.itemId,'user-source');
 assert.equal(target.itemId,'assistant-source');
 assert.equal(calls[0].args.turnId,'older-turn');
 assert.equal(calls.filter(c=>c.method==='hydrate').length,1);
});

test('text source focus uses the exact turn and search item key, not tool-block IDs',async()=>{
 const {default:vm}=await import('node:vm');const source=await readFile(new URL('../web/native-source.js',import.meta.url),'utf8');
 let scrolled=0,focused=0;
 const node={getAttribute:()=> 'turn:message',checkVisibility:()=>true,scrollIntoView(){scrolled++},focus(){focused++}};
 const focus=vm.runInNewContext(source.slice(0,source.indexOf('/* Reveal'))+';focusNavigationSourceMessage',{document:{querySelectorAll:()=>[node]}});
 assert.equal(focus({turnId:'other',itemId:'message'}),false);
 assert.equal(focus({turnId:'turn',itemId:'message'}),true);assert.equal(scrolled,1);assert.equal(focused,1);
});


test('legacy null item IDs locate the recorded turn using its real search message ID',async()=>{
 const {default:vm}=await import('node:vm');
 const source=await readFile(new URL('../web/native-source.js',import.meta.url),'utf8');
 const hydrate=vm.runInNewContext(source.slice(0,source.indexOf('/* Reveal'))+';hydrateNavigationSource');
 let loaded;const origin={threadId:'thread',turnId:'older-turn',itemId:null};
 const client={async sendRequest(method){return method==='thread/items/list'?{data:[{item:{type:'userMessage',content:[{type:'text',text:'original request'}]}}]}:{data:[{turnId:'other',itemId:'wrong',turnCursor:'wrong'},{turnId:'older-turn',itemId:'real-user-message',turnCursor:'exact-anchor'}]};},async hydrateConversationSearchMatch(args){loaded=args;}};
 const target=await hydrate(client,origin);
 assert.equal(target.itemId,'real-user-message');assert.equal(loaded.turnId,'older-turn');assert.equal(loaded.turnCursor,'exact-anchor');assert.equal(loaded.itemId,'real-user-message');assert.equal(origin.itemId,null);
});


test('non-addressable image generation anchors to its preceding request, not the latest message',async()=>{
 const {default:vm}=await import('node:vm');
 const source=await readFile(new URL('../web/native-source.js',import.meta.url),'utf8');
 const hydrate=vm.runInNewContext(source.slice(0,source.indexOf('/* Reveal'))+';hydrateNavigationSource');
 const client={async sendRequest(method){return method==='thread/items/list'?{data:[{item:{id:'first',type:'userMessage',content:[{type:'text',text:'earlier request'}]}},{item:{id:'request',type:'userMessage',content:[{type:'text',text:'source request'}]}},{item:{id:'image',type:'imageGeneration'}},{item:{id:'latest',type:'userMessage',content:[{type:'text',text:'latest request'}]}}]}:{data:[{turnId:'turn',itemId:'request',turnCursor:'cursor'}]};},async hydrateConversationSearchMatch(args){assert.equal(args.itemId,'request');}};
 const target=await hydrate(client,{threadId:'thread',turnId:'turn',itemId:'image'});
 assert.equal(target.sourceType,'imageGeneration');assert.equal(target.turnAnchor,'request');assert.equal(target.itemId,'image');
});

test('source adapter loads the relocated transcript module without requiring it to be preloaded',async()=>{
 const {default:vm}=await import('node:vm');
 const source=await readFile(new URL('../web/native-source.js',import.meta.url),'utf8');
 const select=vm.runInNewContext(source.slice(0,source.indexOf('/* Reveal'))+';nativeSourceModules');
 const urls=['app-primary-7d7313419f84.js','app-shared-2cae01273bae.js','app-initial-feb30b196d11.js'].map(name=>'app://-/assets/'+name);
 assert.equal(select(urls).primaryUrl,'app://-/assets/followup-analytics-4a9d22031a4e.js');
 assert.equal(select([urls[1]]).primaryUrl,'app://-/assets/followup-analytics-4a9d22031a4e.js');
 assert.throws(()=>select([...urls.slice(0,2),'app://-/assets/app-initial-unknown.js']),/需要适配/);
});

for(const [version,runtime,scopeModule,hostModule] of [
 ['51411','9d4100e689','Af2Q','tl5a'],
 ['41427','ea3d945f39','oRPZ','Bl6U'],
 ['21740','bfe3bfaedb','kCjN','Bl6U'],
 ['22330','5489b060c7','kCjN','Bl6U'],
 ['41732','00c1bec4ea','kCjN','Bl6U'],
 ['61830','56251b834d','kCjN','Bl6U'],
 ['42203','4f8ee088ab','Tipu','LRsl'],
 ['51550','4edb6f9e22','Tipu','LRsl'],
 ['102019','34f6a0c3c7','Tipu','LRsl'],
])test(`${version} reveals a stored source through the native signal registry`,async()=>{
 const build1218=scopeModule==='Tipu';
 const shortExports=scopeModule==='kCjN'||build1218;
 const {default:vm}=await import('node:vm');
 const source=await readFile(new URL('../web/native-source.js',import.meta.url),'utf8');
 const origin={threadId:'thread',turnId:'turn',itemId:'assistant-output'};
 const routeToken={id:Symbol('RouteScope')};
 const frame={token:routeToken,familyBindings:new Map()};
 const chain=new Map([[routeToken.id,frame]]);
 const registry={},host={},location={};
 let didReveal=false,hydrated,revealed,registryReads=0;
 const scope={
  value:{conversationId:origin.threadId},
  resolve(descriptor,key){
   assert.equal(descriptor,registry);
   assert.equal(key,origin.threadId);
   registryReads++;
   return {get:()=>({async revealItem(target){revealed=target;didReveal=true;}})};
  },
  get(atom){
   if(atom===host)return 'local';
   assert.equal(atom,location);
   return {pathname:'/local/'+origin.threadId};
  },
 };
 const rpc={
  async sendRequest(method){
   if(method==='thread/items/list')return {data:[{item:{id:'user-input',type:'userMessage',content:[{type:'text',text:'request'}]}}]};
   assert.equal(method,'thread/searchOccurrences');
   return {data:[{turnId:origin.turnId,itemId:'user-input',turnCursor:'cursor'}]};
  },
  async hydrateConversationSearchMatch(args){hydrated=args;},
 };
 const modules={
  [scopeModule]:{[shortExports?'G':'GB'](token,actualChain,node){
   assert.equal(token,routeToken);
   assert.equal(actualChain,chain);
   assert.equal(node,frame);
   return scope;
  }},
  [build1218?'HDKH':'tSEg']:{[shortExports?'G':'GD']:routeToken},
  [build1218?'qha8':'JhHS']:{
   [shortExports?'c':'ch'](scoped,key,handler){scoped.resolve(registry,key).set(handler);},
   [shortExports?'m':'mL']:()=>false,
   [shortExports?'Z':'Zg'](doc,id){assert.equal(doc,document);return didReveal&&id===origin.itemId;},
  },
  [build1218?'tR6j':'Dgwo']:{V(actualScope,hostId){assert.equal(actualScope,scope);assert.equal(hostId,'local');return rpc;}},
  [hostModule]:{[shortExports?'q':'qX']:host},
  [build1218?'HQ5u':'nlNF']:{[shortExports?'x':'x2']:location},
 };
 const load=id=>{assert.ok(modules[id],id);return modules[id];};
 load.m=modules;
 const entrance=`app://-/assets/348410.${runtime}.js`;
 const editor={checkVisibility:()=>true,__reactFiber$fixture:{tag:10,memoizedProps:{value:chain},return:null}};
 const document={querySelectorAll(selector){
  if(selector==='script[type="module"]')return [{src:entrance}];
  return selector==='[contenteditable="true"]'?[editor]:[];
 }};
 const window={};
 vm.runInNewContext(source.replace('await import(entrance)','await loadRuntime(entrance)'),{
  window,document,Map,requestAnimationFrame:callback=>callback(),
  loadRuntime:async url=>{assert.equal(url,entrance);return {__webpack_require__:load};},
 });
 const result=await window.__projectNavigationRevealSource(origin);
 assert.equal(result.scope,'message');
 assert.equal(hydrated.itemId,'user-input');
 assert.equal(revealed.itemId,origin.itemId);
 assert.equal(revealed.turnKey,origin.turnId);
 assert.equal(registryReads,2);
});
