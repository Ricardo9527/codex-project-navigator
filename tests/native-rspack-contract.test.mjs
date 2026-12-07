import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {hasRspackRuntime,openDesktopWebview} from './desktop-webview.mjs';
import vm from 'node:vm';
import {dockPreferenceExpression} from '../scripts/codex-icon-page.mjs';

const builds=[
 ['26.1103.41825','348410.46c6a64506.js','182735.d1916dd704.js'],
 ['26.1103.60933','348410.fcfef000d0.js','182735.7f13786b92.js'],
 ['26.1106.51428','348410.1a97dde15f.js','739301.37a39f26d6.js'],
 ['26.1111.21308','348410.374a9b8f98.js','907538.0572f09d40.js'],
 ['26.1117.41037','348410.35ea11b6a0.js','911644.eaf037cac0.js'],
 ['26.1120.50957','348410.f0081c7d18.js','49792.d8d33ace73.js'],
 ['26.1123.101703','348410.edd33fd3e8.js','400187.2ef54b8a93.js'],
 ['26.1201.41126','348410.747e20d74f.js','710843.f4148803f3.js'],
];

test('Supported Rspack package exposes the native draft, maintenance, transcript and Dock contracts',async t=>{
 const archive=await openDesktopWebview();
 if(!archive)return t.skip('desktop package unavailable');
 try{
  const {webview}=archive,assets=webview.assets.files;
  if(!hasRspackRuntime(assets))return t.skip('package uses native ES modules');
  const build=builds.find(([,runtime])=>assets[runtime]);
  assert.ok(build,'installed Rspack build requires a contract mapping');
  const [version,runtime,coreChunk]=build;
  const [prerequisite,creation,sharedChunk,hostChunk,transcriptChunk,projectChunk]={
   '26.1201.41126':['992177.445bed4bad.js','325804.08c696aeed.js','766965.5c9c8179e0.js','307320.a9436a8f07.js','295258.ba9598ecdb.js'],
   '26.1123.101703':['992177.1d5062da47.js','337991.769b9ee7ca.js','992878.a005cf454b.js','307320.a9436a8f07.js','806683.b5a585f6a3.js'],
   '26.1120.50957':['992177.f3936d98e5.js','659816.1b8bffa7a3.js','366996.9782070574.js','307320.a9436a8f07.js','691806.73cf1c59ae.js','36446.f994a12aaf.js'],
   '26.1117.41037':['992177.b0247e49de.js','817302.c84bd089f1.js','364313.d749d31da5.js','525885.d4875d94ab.js','821578.310bad2fc2.js','519443.0c471f139b.js'],
   '26.1106.51428':['783456.56be3fdcab.js','475196.19cfbf2397.js','514766.2d2f1ddc86.js','394447.49fa964b1a.js','129203.347da7d178.js'],
   '26.1111.21308':['992177.a875455706.js','559929.51467d90f1.js','956370.aff5cce818.js','940325.de6b1f51fb.js','129203.09e6251aee.js'],
  }[version]??['783456.a3b05bbbc0.js','497066.82fad48b12.js','189497.7105543924.js','906498.9a5baab08f.js','870386.51be716d6d.js'];
  async function read(entry){
   const buffer=await archive.read(entry);
   assert.equal(createHash('sha256').update(buffer).digest('hex'),entry.integrity.hash);
   return buffer.toString();
  }
  async function factories(name){
   const source=await read(assets.async.files[name]);
   return vm.runInNewContext(source.replaceAll('export const ','const ')+'\n;__webpack_modules__');
  }
  assert.ok((await read(webview['index.html'])).includes(`src="/assets/${runtime}"`));
  const loader=await read(assets[runtime]);
  const loaderBinding=loader.match(/var ([\w$]+)=([\w$]+);[\s\S]*export\{\1 as __webpack_require__\}/)?.[2];
  assert.ok(loaderBinding,'native loader export');
  assert.ok(loader.includes(loaderBinding+'.m='),'native module registry');
  for(const chunk of [prerequisite,creation,projectChunk].filter(Boolean)){
   const [id,hash]=chunk.split('.');
   assert.ok(loader.includes(`${id}:"${hash}"`));
  }
  const core=await factories(coreChunk);
  const shared=await factories(sharedChunk);
  const host=await factories(hostChunk);
  const maintenance=await factories(creation);
  const transcript=await factories(transcriptChunk);
  assert.match(String(core.Q8aV),/activeProject:[\s\S]*freshDraft:[\s\S]*startNewConversation:[\w$]+/);
  assert.match(String(shared.OWtl),/"AppScope"/);
  assert.match(String(shared.Nmf8),/resolve:[\s\S]*familyBindings\.get/);
  assert.match(String(core.Dgwo),/V:function[\s\S]*\.forHost\(/);
  const scopedFocus=Boolean(projectChunk)||['26.1123.101703','26.1201.41126'].includes(version);
  const route=scopedFocus?shared.tSEg:core.Oj9r;
  if(scopedFocus){
   const binding=String(route).match(/let ([\w$]+)=\(0,[\w.]+\)\("RouteScope"/)?.[1];
   assert.ok(binding,'RouteScope token binding');
   assert.ok(String(route).includes('GD:'+binding));
  }else{
   assert.match(String(route),/GD:\(\)=>([\w$]+)[\s\S]*\b\1=\(0,[\w.]+\)\("RouteScope"/);
  }
  assert.match(String(core.tl5a),/qX:\(\)=>\w+\.qX/);
  assert.match(String(shared.nlNF),/backKey:\w+\.pathname[\s\S]*x2:E/);
  assert.match(String(maintenance.eYlV),/kind:"creation"[\s\S]*Nw:async function[\s\S]*Unknown local project/);
  const projectHelpers=projectChunk?await factories(projectChunk):maintenance;
  assert.match(String(projectHelpers.f4th),/\.Ts\)\(\w+\.Q2Y\.LOCAL_PROJECTS\)[\s\S]*\.b9\)\(\w+\)/);
  assert.match(String(host.GaA7),/appServices:/);
  assert.match(String(shared.RxZZ),/LA:\(\)=>([\w$]+)[\s\S]*cz:\(\)=>([\w$]+)[\s\S]*async function \1\(e\)[\s\S]*settings\.read\(e.key\)[\s\S]*async function \2\(e,t\)[\s\S]*settings\.write\(e.key,t\)/);
  if(version==='26.1201.41126'){
   assert.match(String(core.Wbxh),/n\("J6j4"\)/);
   assert.match(String(maintenance.eYlV),/rootPath:\w+\.rootPath/);
   assert.match(String(projectHelpers.f4th),/rootPaths\.includes\(t\)/);
  }
  // Use the actual registration factory to confirm that the setter exposes the same
  // atom the transcript uses, and the capture never writes to a real scope.
  const token={},atom={},exports={};
  const require=id=>['Oj9r','tSEg'].includes(id)?{GD:token}:{bD:scope=>{assert.equal(scope,token);return atom;}};
  require.d=(target,bindings,values)=>Object.assign(target,values);
  transcript.JhHS({},exports,require);
  let captured;
  exports.ch({set:(value,key,handler)=>{assert.equal(key,'probe');assert.equal(handler,null);captured=value;}},'probe',null);
  assert.equal(captured,atom);
  assert.equal(typeof exports.mL,'function');
  assert.equal(typeof exports.Zg,'function');
  if(scopedFocus){
   let scrolled=0;
   const node={closest:()=>null,scrollIntoView:()=>scrolled++,focus(){}};
   const container={querySelectorAll:()=>[node]};
   assert.equal(exports.mL(container,'message','instant'),true);
   assert.equal(scrolled,1);
  }
 }finally{await archive.close();}
});

for(const [version,runtime] of builds)test(`${version} Dock waits for native settings and preserves forced refresh`,async()=>{
 const calls=[],settings={};
 const load=id=>({
  GaA7:{appServices:settings},
  RxZZ:{LA:async({key})=>{calls.push(['read',key]);return 'codex-system';},
        cz:async({key},value)=>calls.push(['write',key,value])},
 })[id];
 load.m={GaA7:true,RxZZ:true};
 const run=refresh=>vm.runInNewContext(
  dockPreferenceExpression('codex-system',{early:true,refresh}).replace(
   "import('app://-/assets/'+runtimeModule)",'loadFixture(runtimeModule)'),
  {loadFixture:async name=>{assert.equal(name,runtime);return {__webpack_require__:load};},window:{electronBridge:{sendMessageFromView(){throw Error('legacy route');},
   getDesktopUserAgent:()=> `Codex Desktop/${version} (Mac OS; arm64)`}},
   document:{readyState:'complete',querySelector:()=>({})}},
 );
 assert.equal(await run(true),false);
 assert.deepEqual(calls,[]);
 settings.settings={};
 assert.equal(await run(false),true);
 assert.equal(await run(true),true);
 assert.deepEqual(calls,[['read','dock-icon-preference'],['write','dock-icon-preference','codex-system']]);
});
