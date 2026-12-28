import {randomUUID} from 'node:crypto';
export function dockPreferenceExpression(value,{early=false,refresh=false}={}){
 return `(async()=>{
  if(!window.electronBridge?.sendMessageFromView)return false;
  if(!${early}&&(document.readyState!=='complete'||!document.querySelector('[data-app-shell-main-surface],nav[data-app-navigation-rail]')))return false;
  const key='dock-icon-preference',value=${JSON.stringify(value)};
  if(window.electronBridge.getSentryInitOptions&&window.electronBridge.getSentryInitOptions()==null)return false;
  const userAgent=window.electronBridge.desktopUserAgent??await window.electronBridge.getDesktopUserAgent?.();
  const runtimeModule=${JSON.stringify([
   ['26.1103.41825','348410.46c6a64506.js'],
   ['26.1103.60933','348410.fcfef000d0.js'],
   ['26.1106.51428','348410.1a97dde15f.js'],
   ['26.1111.21308','348410.374a9b8f98.js'],
   ['26.1117.41037','348410.35ea11b6a0.js'],
   ['26.1120.50957','348410.f0081c7d18.js'],
   ['26.1123.101703','348410.edd33fd3e8.js'],
   ['26.1201.41126','348410.747e20d74f.js'],
   ['26.1204.51411','348410.9d4100e689.js'],
   ['26.1209.41427','348410.ea3d945f39.js'],
   ['26.1212.21740','348410.bfe3bfaedb.js','L','$'],
   ['26.1215.22330','348410.5489b060c7.js','L','$'],
   ['26.1215.41732','348410.00c1bec4ea.js','L','$'],
   ['26.1215.61830','348410.56251b834d.js','L','$'],
   ['26.1218.42203','348410.4f8ee088ab.js','L','$','J3me','U8qn'],
   ['26.1218.51550','348410.4edb6f9e22.js','L','$','J3me','U8qn'],
   ['26.1218.102019','348410.34f6a0c3c7.js','L','$','J3me','U8qn'],
  ])}.find(([version])=>userAgent?.startsWith('Codex Desktop/'+version+' '));
  if(runtimeModule){
   const [,entry,readExport='LA',writeExport='cz',hostModule='GaA7',settingsModule='RxZZ']=runtimeModule;
   if(document.readyState!=='complete'||!document.querySelector('[data-app-shell-main-surface],nav[data-app-navigation-rail]'))return false;
   const {__webpack_require__:load}=await import('app://-/assets/'+entry);
   if(!load.m[hostModule]||!load(hostModule).appServices?.settings||!load.m[settingsModule])return false;
   const {[readExport]:read,[writeExport]:write}=load(settingsModule);
   if(${refresh}||await read({key})!==value)await write({key},value);
   return true;
  }
  const build=${JSON.stringify([
   {version:'26.1021.31345',module:'app-shared-2cae01273bae.js',init:'zit',read:'Bit',write:'Yit'},
   {version:'26.1023.50603',module:'app-shared-2864d2ff2296.js',init:'sat',read:'cat',write:'_at'},
   {version:'26.1023.51421',module:'app-shared-e9f258fd3588.js',init:'sat',read:'cat',write:'_at'},
   {version:'26.1027.30824',module:'app-shared-7815d5a1a42a.js',init:'wot',read:'Tot',write:'Fot',host:'Vct'},
   {version:'26.1027.61615',module:'app-shared-601019a330d7.js',init:'wot',read:'Tot',write:'Fot',host:'Vct'},
  ])}.find(build=>userAgent?.startsWith('Codex Desktop/'+build.version+' '));
  if(build){
   if(document.readyState!=='complete'||!document.querySelector('[data-app-shell-main-surface],nav[data-app-navigation-rail]'))return false;
   const settings=await import('app://-/assets/'+build.module);
   if(build.host&&!settings[build.host]?.settings)return false;
   settings[build.init]();
   if(${refresh}||await settings[build.read]({key})!==value)await settings[build.write]({key},value);
   return true;
  }
  const prefix=${JSON.stringify(randomUUID())};let sequence=0;
  const call=(name,args)=>new Promise((resolve,reject)=>{
   const requestId=prefix+':'+(++sequence);
   const on=e=>{const r=e.data;if(r?.type!=='fetch-response'||r.requestId!==requestId)return;clearTimeout(timer);window.removeEventListener('message',on);r.responseType==='success'?resolve(JSON.parse(r.bodyJsonString)):reject(Error(r.error));};
   const timer=setTimeout(()=>{window.removeEventListener('message',on);reject(Error('Dock 图标设置超时'));},8000);
   window.addEventListener('message',on);
   window.electronBridge.sendMessageFromView({type:'fetch',requestId,url:'vscode://codex/'+name,method:'POST',body:JSON.stringify(args)}).catch(error=>{clearTimeout(timer);window.removeEventListener('message',on);reject(error)});
  });
  if(${refresh})await call('set-configuration',{key,value});
  else if((await call('get-setting',{key})).value!==value)await call('set-setting',{key,value});
  return true;
 })()`;
}
