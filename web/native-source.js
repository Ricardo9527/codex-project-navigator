async function hydrateNavigationSource(client,origin){
 const page=await client.sendRequest('thread/items/list',{threadId:origin.threadId,turnId:origin.turnId,limit:100,sortDirection:'asc'});
 const sourceIndex=page.data.findIndex(entry=>entry.item.id===origin.itemId);
 const sourceItem=page.data[sourceIndex]?.item;
 const user=sourceItem?.type==='imageGeneration'?page.data.slice(0,sourceIndex).findLast(entry=>entry.item.type==='userMessage')?.item:page.data.find(entry=>entry.item.type==='userMessage')?.item;
 const text=user?.content.filter(part=>part.type==='text').map(part=>part.text).join('\n').trim();
 if(!text)throw Error('找不到来源轮次的可检索消息，无法加载该段历史。');
 for(const searchTerm of new Set([text.slice(0,80),text.slice(-80)])){
  let cursor;
  do{
   const matches=await client.sendRequest('thread/searchOccurrences',{threadId:origin.threadId,searchTerm,limit:100,...cursor?{cursor}:{}});
   const match=matches.data.find(item=>item.turnId===origin.turnId);
   if(match){
    // The cursor and item ID must come from the same native search hit.
    await client.hydrateConversationSearchMatch({conversationId:origin.threadId,turnId:match.turnId,itemId:match.itemId,turnCursor:match.turnCursor});
    return {...origin,itemId:origin.itemId||match.itemId,...sourceItem?.type==='imageGeneration'?{sourceType:'imageGeneration',turnAnchor:user.id}:{}};
   }
   cursor=matches.nextCursor;
  }while(cursor);
 }
 throw Error('来源消息仍在记录中，但无法取得该轮历史的定位游标。');
}
function focusNavigationSourceMessage(origin){
 const key=origin.turnId+':'+origin.itemId;
 const target=[...document.querySelectorAll('[data-content-search-unit-key]')].find(node=>node.getAttribute('data-content-search-unit-key')===key&&node.checkVisibility());
 if(!target)return false;
 target.scrollIntoView({block:'center',behavior:'instant'});target.tabIndex=-1;target.focus({preventScroll:true});return true;
}
function nativeSourceModules(urls){
 for(const [primary,shared,exports,initial,sourceModule] of [
  ['app-primary-83ab2f0c1a5c.js','app-shared-eececb2d2eb0.js'],
  ['app-primary-705e2d4f1e56.js','app-shared-44edd7bfa69c.js'],
  ['app-primary-5fc751535eb1.js','app-shared-b72e16382796.js',{primary:{Ip:'Np',Lp:'Pp',Rp:'Fp'},shared:{'t$':'D$',n7t:'z7t',lJt:'UJt',Oj:'Vj',XNt:'APt'}}],
  ['app-primary-c0280d43ce72.js','app-shared-9d148924be0b.js',{primary:{Ip:'Np',Lp:'Pp',Rp:'Fp'},shared:{'t$':'D$',n7t:'B7t',lJt:'UJt',Oj:'Vj',XNt:'APt'}}],
  ['app-primary-1a9a7a89414a.js','app-shared-122c56612a72.js',{primary:{Ip:'Np',Lp:'Pp',Rp:'Fp'},shared:{'t$':'D$',n7t:'B7t',lJt:'UJt',Oj:'Vj',XNt:'APt'}}],
  ['app-primary-15d1279f1ff0.js','app-shared-6c00c2afcf84.js',{primary:{Ip:'Op',Lp:'kp',Rp:'Ap'},shared:{'t$':'Z0',n7t:'Vnn',lJt:'lXt',Oj:'JM',XNt:'OZt'}}],
  ['app-primary-5433e23a397e.js','app-shared-2f2228189a8d.js',{primary:{Ip:'vp',Lp:'yp',Rp:'bp'},shared:{'t$':'Q4',n7t:'son',lJt:'y$t',Oj:'ZP',XNt:'z1t'}}],
  ['app-primary-6f60e9ac4103.js','app-shared-8bd9d0399038.js',{primary:{Ip:'vp',Lp:'yp',Rp:'bp'},shared:{'t$':'Q4',n7t:'son',lJt:'y$t',Oj:'ZP',XNt:'z1t'}}],
  ['app-primary-2a670e99a60c.js','app-shared-8340f229c2b3.js',{primary:{Ip:'vp',Lp:'yp',Rp:'bp'},shared:{'t$':'Q4',n7t:'son',lJt:'y$t',Oj:'ZP',XNt:'z1t'}}],
  ['app-primary-a33cb51a1875.js','app-shared-01b9f268c4a3.js',{primary:{Ip:'vp',Lp:'yp',Rp:'bp'},shared:{n7t:'cSt'},initial:{'t$':'gwr',lJt:'YPr',Oj:'$8n',XNt:'FFr'}},'app-initial-3ccf4886957f.js'],
  ['app-primary-b4ce9e46e8cf.js','app-shared-52443cbe9ac4.js',{primary:{Ip:'vp',Lp:'yp',Rp:'bp'},shared:{n7t:'cSt'},initial:{'t$':'gwr',lJt:'YPr',Oj:'$8n',XNt:'FFr'}},'app-initial-90eb42395b7d.js'],
  ['app-primary-58a09006cc0c.js','app-shared-2eda13eb7044.js',{primary:{Ip:'jp',Lp:'Mp',Rp:'Np'},shared:{n7t:'TCt'},initial:{'t$':'MOr',lJt:'FBr',Oj:'Fer',XNt:'Ycr'}},'app-initial-c95ddb62696e.js'],
  ['app-primary-7d7313419f84.js','app-shared-2cae01273bae.js',{primary:{Ip:'x',Lp:'S',Rp:'C'},shared:{n7t:'kCt'},initial:{'t$':'CQn',lJt:'irr',Oj:'qSn',XNt:'Xkn'}},'app-initial-feb30b196d11.js','followup-analytics-4a9d22031a4e.js'],
  ['app-primary-b7f335b763ca.js','app-shared-e9f258fd3588.js',{primary:{Ip:'x',Lp:'S',Rp:'C'},shared:{n7t:'iwt'},initial:{'t$':'x1n',lJt:'hor',Oj:'VJn',XNt:'Zir'}},'app-initial-bc8256c3cccb.js','followup-analytics-8d54a76d734b.js'],
  ['app-primary-95a0e6d83f1e.js','app-shared-7815d5a1a42a.js',{primary:{Ip:'x',Lp:'S',Rp:'C'},shared:{n7t:'MTt'},initial:{'t$':'l5n',lJt:'hpr',Oj:'c3n',XNt:'nfr'}},'app-initial-60f141238751.js','followup-analytics-12c8845e88dd.js'],
  ['app-primary-75d53eef2374.js','app-shared-601019a330d7.js',{primary:{Ip:'x',Lp:'S',Rp:'C'},shared:{n7t:'MTt'},initial:{'t$':'p5n',lJt:'ypr',Oj:'f3n',XNt:'ofr'}},'app-initial-18b189e867e7.js','followup-analytics-4a6c326f34b1.js'],
  ['app-primary-8a31c4436352.js','app-shared-2864d2ff2296.js',{primary:{Ip:'x',Lp:'S',Rp:'C'},shared:{n7t:'iwt'},initial:{'t$':'x1n',lJt:'hor',Oj:'VJn',XNt:'Zir'}},'app-initial-b539f0af92f3.js','followup-analytics-6a053a6ff43a.js'],
  ['app-primary-9bb8fd8d770a.js','app-shared-60f4bb85435f.js',{primary:{Ip:'jp',Lp:'Mp',Rp:'Np'},shared:{n7t:'TCt'},initial:{'t$':'MOr',lJt:'FBr',Oj:'Fer',XNt:'Ycr'}},'app-initial-f3e281fb9a71.js'],
 ]){
  const sharedUrl=urls.find(u=>u.endsWith('/'+shared));
  const primaryUrl=urls.find(u=>u.endsWith('/'+primary))||(!urls.some(u=>/\/app-primary-[^/]+\.js$/.test(u))&&sharedUrl?sharedUrl.replace(/[^/]+$/,primary):undefined);
  const initialUrl=initial?(urls.find(u=>u.endsWith('/'+initial))||(!urls.some(u=>/\/app-initial-[^/]+\.js$/.test(u))&&sharedUrl?sharedUrl.replace(/[^/]+$/,initial):undefined)):undefined;
  if(primaryUrl&&sharedUrl&&(!initial||initialUrl))return {primaryUrl:sourceModule?primaryUrl.replace(/[^/]+$/,sourceModule):primaryUrl,sharedUrl,exports,initialUrl};
 }
 throw Error('对话已打开；当前 Codex 版本的来源消息定位需要适配。');
}
/* Reveal a registered source item through the installed transcript navigation API. */
window.__projectNavigationRevealSource=async origin=>{
 const entrance=[...document.querySelectorAll('script[type="module"]')].find(n=>/\/assets\/348410\.(?:46c6a64506|fcfef000d0|1a97dde15f|374a9b8f98|35ea11b6a0|f0081c7d18|edd33fd3e8|747e20d74f|9d4100e689|ea3d945f39|bfe3bfaedb|5489b060c7|00c1bec4ea|56251b834d|4f8ee088ab|4edb6f9e22|34f6a0c3c7)\.js$/.test(n.src))?.src;
 const load=entrance?(await import(entrance)).__webpack_require__:null;
 const build1218=/\/348410\.(?:4f8ee088ab|4edb6f9e22|34f6a0c3c7)\.js$/.test(entrance);
 let primary,shared,registry;
 if(!load){
  const urls=[...document.querySelectorAll('link[rel="modulepreload"]')].map(n=>n.href);
  const {primaryUrl,sharedUrl,exports,initialUrl}=nativeSourceModules(urls);
  const [rawPrimary,rawShared]=await Promise.all([import(primaryUrl),import(sharedUrl)]);
  primary=exports?Object.fromEntries(Object.entries(exports.primary).map(([name,alias])=>[name,rawPrimary[alias]])):rawPrimary;
  shared=exports?Object.fromEntries(Object.entries(exports.shared).map(([name,alias])=>[name,rawShared[alias]])):rawShared;
  if(initialUrl){const rawInitial=await import(initialUrl);Object.assign(shared,Object.fromEntries(Object.entries(exports.initial).map(([name,alias])=>[name,rawInitial[alias]])));}
 }
 const deadline=Date.now()+12000;
 while(Date.now()<deadline){
  if(load&&!primary){
   // The transcript registers the reveal handler when its route chunk mounts.
   const transcriptModule=build1218?'qha8':'JhHS';
   if(!load.m[transcriptModule]){await new Promise(resolve=>setTimeout(resolve,150));continue;}
   const shortExports=build1218||/\/348410\.(?:bfe3bfaedb|5489b060c7|00c1bec4ea|56251b834d)\.js$/.test(entrance);
   const build41427=entrance.endsWith('/348410.ea3d945f39.js');
   const scopedFocus=shortExports||build41427||/\/348410\.(?:35ea11b6a0|f0081c7d18|edd33fd3e8|747e20d74f|9d4100e689)\.js$/.test(entrance);
   const transcript=load(transcriptModule);
   const {ch,mL,Zg}=shortExports?{ch:transcript.c,mL:transcript.m,Zg:transcript.Z}:transcript;
   primary={Ip:ch,Lp:scopedFocus?(id,behavior)=>mL(document,id,behavior):mL,Rp:scopedFocus?(id,behavior)=>Zg(document,id,behavior):Zg};
   const scopeSupport=shortExports?{scopeFromFrame:load(build1218?'Tipu':'kCjN').G}:
    build41427?{scopeFromFrame:load('oRPZ').GB}:entrance.endsWith('/348410.9d4100e689.js')
    ?{scopeFromFrame:load('Af2Q').GB}:{n7t:load('Nmf8').T};
   const route=load(build1218?'HDKH':scopedFocus?'tSEg':'Oj9r');
   const host=load(build1218?'LRsl':shortExports||build41427?'Bl6U':'tl5a');
   const location=load(build1218?'HQ5u':'nlNF');
   shared={'t$':shortExports?route.G:route.GD,lJt:load(build1218?'tR6j':'Dgwo').V,Oj:shortExports?host.q:host.qX,XNt:shortExports?location.x:location.x2,...scopeSupport};
  }
  if(!registry){
   // Capture the registry descriptor without registering a handler in the live thread.
   const capture=shared.scopeFromFrame
    ?{resolve:family=>{registry=family;return {set(){}};}}
    :{set:atom=>{registry=atom;}};
   primary.Ip(capture,'navigation-source-probe',null);
  }
  const token=shared['t$'];
  for(const editor of document.querySelectorAll('[contenteditable="true"]')){
   if(!editor.checkVisibility())continue;
   let node=editor,key;while(node&&!(key=Object.keys(node).find(k=>k.startsWith('__reactFiber'))))node=node.parentElement;
   for(let fiber=node?.[key];fiber;fiber=fiber.return){
    const chain=fiber.memoizedProps?.value;if(fiber.tag!==10||!(chain instanceof Map))continue;
    const frame=chain.get(token.id);if(frame?.token!==token)continue;
    const accessor=shared.scopeFromFrame?null:shared.n7t(token,(_,{scope})=>scope);
    try{
     const scope=accessor?accessor.resolve(frame,chain):shared.scopeFromFrame(token,chain,frame);
     if(scope.value.conversationId!==origin.threadId)continue;
     const getHandler=()=>accessor?scope.get(registry,origin.threadId):scope.resolve(registry,origin.threadId).get();
     if(!getHandler())continue;
     if(origin.itemId&&(focusNavigationSourceMessage(origin)||primary.Lp(origin.itemId,'instant')))return {revealed:true,scope:'message'};
     const client=shared.lJt(scope,scope.get(shared.Oj,origin.threadId));
     const target=await hydrateNavigationSource(client,origin);
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     if(scope.get(shared.XNt)?.pathname!=='/local/'+origin.threadId)throw Error('当前页面已切换，已停止来源定位。');
     const handler=getHandler();
     await handler.revealItem({conversationId:origin.threadId,itemId:target.itemId,turnKey:target.turnId});
     if(focusNavigationSourceMessage(target)||await primary.Rp(target.itemId,'instant'))return {revealed:true,scope:origin.itemId?'message':'turn'};
     if(target.sourceType==='imageGeneration'&&focusNavigationSourceMessage({...target,itemId:target.turnAnchor}))return {revealed:true,scope:'turn'};
     throw Error('目标历史已加载，但该消息未形成可定位的页面内容。');
    }finally{if(accessor)frame.familyBindings.delete(accessor);}
   }
  }
  await new Promise(resolve=>setTimeout(resolve,150));
 }
 throw Error('来源对话没有及时加载到可定位状态，请稍后重试。');
};
