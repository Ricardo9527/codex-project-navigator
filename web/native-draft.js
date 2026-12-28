/* Project routing uses the installed Codex native draft action, without submitting a turn. */
(() => {
 let scopeAccessor;
 function nativeModules(urls){
  const builds=[
   {initial:'app-initial-74096abaa6b3.js',shared:'app-shared-5d8e744d1fa1.js',draftExport:'CLt'},
   {initial:'app-initial-135a4ef2552c.js',shared:'app-shared-eececb2d2eb0.js',draftExport:'kIt',maintenanceExport:'oC'},
   {initial:'app-initial-8a7b00193cb6.js',shared:'app-shared-44edd7bfa69c.js',draftExport:'kIt',maintenanceExport:'oC'},
   {initial:'app-initial-576fc7ca620e.js',shared:'app-shared-b72e16382796.js',draftExport:'tIt',maintenanceExport:'Px',sharedExports:{dJt:'GJt',n7t:'z7t',gTt:'WTt',lJt:'UJt'}},
   {initial:'app-initial-f9b16fbf8fc7.js',shared:'app-shared-9d148924be0b.js',draftExport:'nIt',maintenanceExport:'Px',sharedExports:{dJt:'GJt',n7t:'B7t',gTt:'WTt',lJt:'UJt'}},
   {initial:'app-initial-69cd8dbddec5.js',shared:'app-shared-122c56612a72.js',draftExport:'nIt',maintenanceExport:'Px',sharedExports:{dJt:'GJt',n7t:'B7t',gTt:'WTt',lJt:'UJt'}},
   {initial:'app-initial-61c077dcc1af.js',shared:'app-shared-6c00c2afcf84.js',draftExport:'LYt',maintenanceExport:'N0',sharedExports:{dJt:'kQt',n7t:'Vnn',gTt:'JEt',lJt:'lXt'}},
   {initial:'app-initial-c468e3fd7f91.js',shared:'app-shared-2f2228189a8d.js',draftExport:'VXt',maintenanceExport:'y2',sharedExports:{dJt:'H0t',n7t:'son',gTt:'Kkt',lJt:'y$t'}},
   {initial:'app-initial-6350d04672d0.js',shared:'app-shared-8bd9d0399038.js',draftExport:'VXt',maintenanceExport:'y2',sharedExports:{dJt:'H0t',n7t:'son',gTt:'Kkt',lJt:'y$t'}},
   {initial:'app-initial-1ab6fbe93c4f.js',shared:'app-shared-8340f229c2b3.js',draftExport:'VXt',maintenanceExport:'y2',sharedExports:{dJt:'H0t',n7t:'son',gTt:'Kkt',lJt:'y$t'}},
   {initial:'app-initial-3ccf4886957f.js',shared:'app-shared-01b9f268c4a3.js',draftExport:'zYt',maintenanceExport:'k9',sharedExports:{dJt:'Cot',n7t:'cSt'},initialSharedExports:{gTt:'h_r',lJt:'YPr'}},
   {initial:'app-initial-90eb42395b7d.js',shared:'app-shared-52443cbe9ac4.js',draftExport:'zYt',maintenanceExport:'k9',sharedExports:{dJt:'Cot',n7t:'cSt'},initialSharedExports:{gTt:'h_r',lJt:'YPr'}},
   {initial:'app-initial-c95ddb62696e.js',shared:'app-shared-2eda13eb7044.js',draftExport:'Eqt',maintenanceExport:'Zet',sharedExports:{dJt:'Qst',n7t:'TCt'},initialSharedExports:{gTt:'pxr',lJt:'FBr'}},
   {initial:'app-initial-feb30b196d11.js',shared:'app-shared-2cae01273bae.js',draftExport:'N0',maintenanceExport:'ny',sharedExports:{dJt:'Bst',n7t:'kCt'},initialSharedExports:{gTt:'JBn',lJt:'irr'}},
   {initial:'app-initial-bc8256c3cccb.js',shared:'app-shared-e9f258fd3588.js',draftExport:'w4',maintenanceExport:'qv',sharedExports:{dJt:'uct',n7t:'iwt'},initialSharedExports:{gTt:'xHn',lJt:'hor'}},
   {initial:'app-initial-60f141238751.js',shared:'app-shared-7815d5a1a42a.js',draftExport:'P3',maintenanceExport:'jy',sharedExports:{dJt:'klt',n7t:'MTt'},initialSharedExports:{gTt:'eVn',lJt:'hpr'}},
   {initial:'app-initial-18b189e867e7.js',shared:'app-shared-601019a330d7.js',draftExport:'L3',maintenanceExport:'My',sharedExports:{dJt:'klt',n7t:'MTt'},initialSharedExports:{gTt:'iVn',lJt:'ypr'}},
   {initial:'app-initial-b539f0af92f3.js',shared:'app-shared-2864d2ff2296.js',draftExport:'w4',maintenanceExport:'qv',sharedExports:{dJt:'uct',n7t:'iwt'},initialSharedExports:{gTt:'xHn',lJt:'hor'}},
   {initial:'app-initial-f3e281fb9a71.js',shared:'app-shared-60f4bb85435f.js',draftExport:'Eqt',maintenanceExport:'Zet',sharedExports:{dJt:'Qst',n7t:'TCt'},initialSharedExports:{gTt:'pxr',lJt:'FBr'}},
  ];
  for(const build of builds){
   const sharedUrl=urls.find(u=>u.endsWith('/'+build.shared));
   const initialUrl=urls.find(u=>u.endsWith('/'+build.initial))||(!urls.some(u=>/\/app-initial-[^/]+\.js$/.test(u))&&sharedUrl?sharedUrl.replace(/[^/]+$/,build.initial):undefined);
   if(initialUrl&&sharedUrl)return {initialUrl,sharedUrl,draftExport:build.draftExport,maintenanceExport:build.maintenanceExport,sharedExports:build.sharedExports,initialSharedExports:build.initialSharedExports};
  }
  throw Error('当前 Codex 版本的项目草稿入口需要适配。');
 }
 function resolveDesktopProject(project,projects){
  const id=project.desktopId||project.id,desktop=projects[id];
  if(!desktop?.rootPaths.includes(project.path))throw Error('卡片所属项目未在桌面项目目录中匹配到工作区：'+id+' · '+project.path);
  return desktop;
 }
 async function resolveDraftProject(project,projects,nativeProjectId,readMapping,getRpc){
  const registered=projects[project.desktopId||project.id];
  if(registered?.rootPaths[0]===project.path||!readMapping)
   return resolveDesktopProject(project,projects);

  // Recover the current desktop ID even when a renamed project lost its cached alias.
  const mapping=await readMapping();
  const candidates=new Set();
  for(const [host,links] of Object.entries(mapping||{})){
   if(!host.startsWith('local:'))continue;
   for(const [id,serverId] of Object.entries(links||{})){
    if(serverId===nativeProjectId&&projects[id])candidates.add(id);
   }
  }
  const [id]=candidates;
  if(candidates.size!==1||Object.entries(mapping).some(([host,links])=>
   host.startsWith('local:')&&links?.[id]&&links[id]!==nativeProjectId))
   throw Error('无法唯一确认本机项目身份，请刷新项目导航后重试。');
  const {project:current}=await getRpc().sendRequest('project/read',{projectId:nativeProjectId});
  if(current?.id!==nativeProjectId||current.roots?.[0]?.path!==project.path)
   throw Error('项目根目录已变化，请刷新项目导航后重试。');
  const desktop=projects[id];
  return desktop.rootPaths[0]===project.path?desktop:{...desktop,workspaceRoot:project.path};
 }
 function nativeDraftOptions({project,context,cardTitle,prompt=''}){
  const attachment={id:crypto.randomUUID(),kind:'context',untrusted:true,sourceName:cardTitle,
   server:'project-navigator-flow',composerLabel:cardTitle,composerAttachmentLayout:'pill',
   content:[{type:'text',text:context.text}]};
  const workspace=project.workspaceRoot?{existingWorkspace:{projectId:project.id,workspaceRoot:project.workspaceRoot}}:{};
  return {...workspace,activeProject:{projectId:project.id,projectKind:'local'},freshDraft:true,
   prefillComposerMode:'local',prefillMcpAppAttachments:[attachment],prefillPrompt:prompt};
 }
 async function startMaintenance(scope,create,{project,prompt,maintenanceContextWindows},readConfig){
  const settings=await readConfig(project.path),model=settings.model;
  const config=maintenanceContextWindows?.[model];
  const result=await create({scope,prompt,model,config,target:{type:'project',projectId:project.id,rootPath:project.path,environment:{type:'local'}},title:'更新 '+project.name+' 项目记录',threadSource:'user',turnTrigger:'app_tool_create_thread'});
  if(result.kind!=='creation'||result.result.status!=='created')throw Error('整理任务未启动：'+(result.result?.status||result.kind));
  return {started:true,threadId:result.result.conversationId,projectId:project.id};
 }
 async function continueMaintenance(rpc,{project,prompt,reuseThreadId}){
  await rpc.sendRequest('thread/resume',{threadId:reuseThreadId,excludeTurns:true});
  await rpc.sendRequest('turn/start',{threadId:reuseThreadId,input:[{type:'text',text:prompt,text_elements:[]}]});
  return {started:true,reused:true,threadId:reuseThreadId,projectId:project.id};
 }
 function findAppScope(fiber,token){
  for(let current=fiber;current;current=current.return){
   if(current.tag!==10)continue;
   const chain=current.memoizedProps.value;
   if(!(chain instanceof Map))continue;
   const node=Map.prototype.get.call(chain,token.id);
   if(node?.token===token&&node.familyBindings instanceof Map)return {chain,node};
  }
  return null;
 }
 function editorChain(shared){
  let node=[...document.querySelectorAll('[contenteditable="true"]')].find(n=>n.checkVisibility()),key;
  while(node&&!(key=Object.keys(node).find(k=>k.startsWith('__reactFiber'))))node=node.parentElement;
  return findAppScope(node?.[key],shared.dJt);
 }
 async function bundledDraftActions(entrance,kind,reuseThreadId){
  const {__webpack_require__:load}=await import(entrance);
  const runtime=entrance.split('/').at(-1);
  const build1218=['348410.4f8ee088ab.js','348410.4edb6f9e22.js','348410.34f6a0c3c7.js'].includes(runtime);
  const {u:appScope}=load(build1218?'K9HU':'OWtl');
  const {V:rpcForHost}=load(build1218?'tR6j':'Dgwo');
  const build21740=runtime==='348410.bfe3bfaedb.js';
  const build1215=['348410.5489b060c7.js','348410.00c1bec4ea.js','348410.56251b834d.js'].includes(runtime);
  const shortExports=build21740||build1215||build1218;
  const build41427=runtime==='348410.ea3d945f39.js';
  const directScope=build41427||runtime==='348410.9d4100e689.js';
  const scopeSupport=shortExports?{scopeFromFrame:load(build1218?'Tipu':'kCjN').G}:
   directScope?{scopeFromFrame:load(build41427?'oRPZ':'Af2Q').GB}:{n7t:load('Nmf8').T};
  if(kind==='maintenance'&&!reuseThreadId){
   const chunks=build1218?[509236]:build1215?[992177,337632,273463]:{
    '348410.1a97dde15f.js':[783456,475196],
    '348410.374a9b8f98.js':[992177,559929],
    '348410.35ea11b6a0.js':[992177,817302,519443],
    '348410.f0081c7d18.js':[992177,659816,36446],
    '348410.edd33fd3e8.js':[992177,337991],
    '348410.747e20d74f.js':[992177,325804],
    '348410.9d4100e689.js':[992177,402554],
    '348410.ea3d945f39.js':[85188,992177,456011,355475,101307],
    '348410.bfe3bfaedb.js':[85188,992177,311292,17382,153300],
   }[runtime]??[783456,497066];
   await Promise.all(chunks.map(id=>load.e(id)));
  }
  const catalog=load(build1218?'zi5V':build1215?'wS3P':build21740?'Y0tG':build41427?'meUz':directScope?'HYmQ':runtime==='348410.747e20d74f.js'?'J6j4':'DBCl');
  const keys=shortExports?catalog.h6:catalog.Q2Y;
  const readState=load(build1218?'UDwz':'Wbxh')[shortExports?'T':'Ts'];
  const mappingKey=keys.APP_SERVER_PROJECT_ID_BY_LEGACY_PROJECT_ID_BY_HOST;
  return {
   shared:{dJt:appScope,lJt:rpcForHost,...scopeSupport},
   draft:load(build1218?'eOnB':'Q8aV').startNewConversation,
   create:kind==='maintenance'&&!reuseThreadId?load(build1218?'efTH':build1215?'A8df':'eYlV')[shortExports?'N':'Nw']:undefined,
   readMapping:mappingKey?async ()=>(await readState(mappingKey)).value:undefined,
   projects:async ()=>{
    const {value}=await readState(keys.LOCAL_PROJECTS);
    return catalog[shortExports?'CK':'b9'](value);
   },
  };
 }
 window.__projectNavigationPrepareDraft=async ({project,context,cardId,cardTitle,nativeProjectId,prompt,kind,maintenanceContextWindows,reuseThreadId})=>{
  const entrance=[...document.querySelectorAll('script[type="module"]')].find(n=>/\/assets\/348410\.(?:46c6a64506|fcfef000d0|1a97dde15f|374a9b8f98|35ea11b6a0|f0081c7d18|edd33fd3e8|747e20d74f|9d4100e689|ea3d945f39|bfe3bfaedb|5489b060c7|00c1bec4ea|56251b834d|4f8ee088ab|4edb6f9e22|34f6a0c3c7)\.js$/.test(n.src))?.src;
  let shared,draft,create,projects,readMapping;
  if(entrance){
   ({shared,draft,create,projects,readMapping}=await bundledDraftActions(entrance,kind,reuseThreadId));
  }else{
   const urls=[...document.querySelectorAll('link[rel="modulepreload"]')].map(n=>n.href);
   const modules=nativeModules(urls);
   const initial=await import(modules.initialUrl);
   const rawShared=await import(modules.sharedUrl);
   shared=modules.sharedExports?Object.fromEntries(Object.entries(modules.sharedExports).map(([name,alias])=>[name,rawShared[alias]])):rawShared;
   if(modules.initialSharedExports)Object.assign(shared,Object.fromEntries(Object.entries(modules.initialSharedExports).map(([name,alias])=>[name,initial[alias]])));
   draft=initial[modules.draftExport];
   create=initial[modules.maintenanceExport];
   projects=scope=>scope.get(shared.gTt);
  }
  if(typeof draft!=='function')throw Error('当前 Codex 版本的原生草稿动作需要适配。');
  const match=editorChain(shared);
  if(!match)throw Error('当前窗口尚未找到符合原生契约的应用上下文。');
  const {chain,node:scopeNode}=match;
  const scope=shared.scopeFromFrame?shared.scopeFromFrame(shared.dJt,chain,scopeNode):
   (scopeAccessor??=shared.n7t(shared.dJt,(_,{scope})=>scope)).resolve(scopeNode,chain);
  if(kind==='maintenance'&&reuseThreadId)return continueMaintenance(shared.lJt(scope,'local'),{project,prompt,reuseThreadId});
  const catalog=await projects(scope);
  const desktopProject=await resolveDraftProject(project,catalog,project.serverId||nativeProjectId,readMapping,()=>shared.lJt(scope,'local'));
  if(kind==='maintenance'){
   if(desktopProject.workspaceRoot)throw Error('桌面项目目录仍指向旧路径，暂时无法在新目录创建整理对话。');
   if(typeof create!=='function')throw Error('当前 Codex 版本的整理任务自动启动入口需要适配。');
   return startMaintenance(scope,create,{project:{...desktopProject,path:project.path},prompt,maintenanceContextWindows},async cwd=>{const rpc=shared.lJt(scope,'local');const {config}=await rpc.sendRequest('config/read',{cwd,includeLayers:false});if(config.model)return config;const models=await rpc.sendRequest('model/list',{});const model=models.data.find(m=>m.isDefault)?.model;if(!model)throw Error('未能确认整理使用的模型，任务未启动。');return {...config,model};});
  }
  const options=nativeDraftOptions({project:desktopProject,context,cardTitle,prompt});
  window.__codexLibrary?.close();
  draft(scope,options);
  return {draftRequested:true,projectId:project.id,nativeProjectId:desktopProject.id,appServerProjectId:nativeProjectId,projectPath:project.path,cardId};
 };
})();
