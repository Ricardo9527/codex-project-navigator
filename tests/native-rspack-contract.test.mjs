import {readFile} from 'node:fs/promises';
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
 ['26.1204.51411','348410.9d4100e689.js','952782.9d28e6f4fa.js'],
 ['26.1209.41427','348410.ea3d945f39.js','448563.52dbe3f1e8.js'],
 ['26.1212.21740','348410.bfe3bfaedb.js','785732.4ce485c45f.js'],
 ['26.1215.22330','348410.5489b060c7.js','749749.7467f067ef.js'],
 ['26.1215.41732','348410.00c1bec4ea.js','749749.26d6a92a2e.js'],
 ['26.1215.61830','348410.56251b834d.js','749749.6870f08d49.js'],
 ['26.1218.42203','348410.4f8ee088ab.js','509236.8d4d50043d.js'],
 ['26.1218.51550','348410.4edb6f9e22.js','509236.9d5822ab29.js'],
 ['26.1218.102019','348410.34f6a0c3c7.js','509236.6d399853fc.js'],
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
  const build21740=version==='26.1212.21740';
  const build1215=version.startsWith('26.1215.');
  const build1218=version.startsWith('26.1218.');
  const shortExports=build21740||build1215||build1218;
  const build41427=version==='26.1209.41427';
  const [prerequisite,creation,sharedChunk,hostChunk,transcriptChunk,projectChunk]={
   '26.1218.51550':[null,'509236.9d5822ab29.js','182679.127b0c668f.js',null,'509236.9d5822ab29.js'],
   '26.1218.102019':[null,'509236.6d399853fc.js','182679.3d3ec8027c.js',null,'509236.6d399853fc.js'],
   '26.1218.42203':[null,'509236.8d4d50043d.js','182679.594c9523ce.js',null,'509236.8d4d50043d.js'],
   '26.1215.22330':['992177.b79346cc25.js','273463.5efb95ecce.js','245081.214c9f7121.js',null,'823294.5b0fa20065.js','337632.2a5728e556.js'],
   '26.1215.41732':['992177.b79346cc25.js','273463.5efb95ecce.js','245081.21c3b50baa.js',null,'823294.5b0fa20065.js','337632.e901b516df.js'],
   '26.1215.61830':['992177.b79346cc25.js','273463.5efb95ecce.js','245081.21c3b50baa.js',null,'823294.5b0fa20065.js','337632.e901b516df.js'],
   '26.1212.21740':['992177.4656e021a6.js','17382.99ca92fb1d.js','829970.1c7f37542e.js',null,'101555.9ab59e4dc1.js','153300.be72ce6b10.js'],
   '26.1209.41427':['992177.41761203ad.js','355475.604185835e.js','897228.632c8444fa.js',null,'688167.8c4d21496c.js','101307.721688009e.js'],
   '26.1204.51411':['992177.2cb5d39fab.js','402554.aa14975590.js','620656.1298e6f5b8.js','307320.a9436a8f07.js','681612.efa2ce9cc3.js'],
   '26.1201.41126':['992177.445bed4bad.js','325804.08c696aeed.js','766965.5c9c8179e0.js','307320.a9436a8f07.js','295258.ba9598ecdb.js'],
   '26.1123.101703':['992177.1d5062da47.js','337991.769b9ee7ca.js','992878.a005cf454b.js','307320.a9436a8f07.js','806683.b5a585f6a3.js'],
   '26.1120.50957':['992177.f3936d98e5.js','659816.1b8bffa7a3.js','366996.9782070574.js','307320.a9436a8f07.js','691806.73cf1c59ae.js','36446.f994a12aaf.js'],
   '26.1117.41037':['992177.b0247e49de.js','817302.c84bd089f1.js','364313.d749d31da5.js','525885.d4875d94ab.js','821578.310bad2fc2.js','519443.0c471f139b.js'],
   '26.1106.51428':['783456.56be3fdcab.js','475196.19cfbf2397.js','514766.2d2f1ddc86.js','394447.49fa964b1a.js','129203.347da7d178.js'],
   '26.1111.21308':['992177.a875455706.js','559929.51467d90f1.js','956370.aff5cce818.js','940325.de6b1f51fb.js','129203.09e6251aee.js'],
  }[version]??['783456.a3b05bbbc0.js','497066.82fad48b12.js','189497.7105543924.js','906498.9a5baab08f.js','870386.51be716d6d.js'];
  const creationDependencies=build21740?[
   ['85188.5f7c0a70f2.js','HVBu'],['311292.9dc9c45145.js','YuuG'],
  ]:build41427?[
   ['85188.a372e7396a.js','HVBu'],['456011.8e6bf86c62.js','PAzX'],
  ]:[];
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
  for(const chunk of [prerequisite,creation,projectChunk,...creationDependencies.map(([name])=>name)].filter(Boolean)){
   const [id,hash]=chunk.split('.');
   assert.ok(loader.includes(`${id}:"${hash}"`));
  }
  if(shortExports || loader.includes('APP_SERVER_PROJECT_ID_BY_LEGACY_PROJECT_ID_BY_HOST:')){
   const draftBridge=await readFile(new URL('../web/native-draft.js',import.meta.url),'utf8');
   assert.match(draftBridge,/keys\.APP_SERVER_PROJECT_ID_BY_LEGACY_PROJECT_ID_BY_HOST/);
   assert.match(draftBridge,/existingWorkspace:\{projectId:project\.id,workspaceRoot:project\.workspaceRoot/);
   const projectState=build1218?await read(assets['446058.9c86ee8e7d.js']):build1215?await read(assets['25888.2a17f609e4.js']):loader;
   assert.ok(projectState.includes('app-server-project-id-by-legacy-project-id-by-host'));
   if(build1218){
    const latestComposer=version!=='26.1218.42203';
    const composer=await factories(latestComposer?'647747.79f6dafb28.js':'774610.9b3969f943.js');
    assert.match(String(latestComposer?composer.xfuo:composer.ygri),/\?\.existingWorkspace[\s\S]*\?\.projectId[\s\S]*existingWorkspaceRoot:/);
    assert.match(String(composer.Lv4t),/existingWorkspaceRoot\?\?[\s\S]*activeWorkspaceRoot:\w+,cwd:/);
   }else if(shortExports){
    const composerChunk={
     '26.1212.21740':'76875.5bbdb7c8fc.js',
     '26.1215.22330':'126466.63080c3d34.js',
     '26.1215.41732':'126466.db366e8d01.js',
     '26.1215.61830':'126466.db366e8d01.js',
    }[version];
    const composer=await factories(composerChunk);
    assert.match(String(build1215?composer.SbRe:composer.z6Yf),/existingWorkspace\?\.projectId[\s\S]*existingWorkspaceRoot:/);
    assert.match(String(composer.HSUP),/existingWorkspaceRoot\?\?[\s\S]*activeWorkspaceRoot:\w+,cwd:/);
   }
  }
  const core=await factories(coreChunk);
  const shared=await factories(sharedChunk);
  const host=hostChunk?await factories(hostChunk):null;
  const maintenance=creation===coreChunk?core:await factories(creation);
  const transcript=transcriptChunk===coreChunk?core:await factories(transcriptChunk);
  assert.match(String(build1218?core.eOnB:core.Q8aV),/activeProject:[\s\S]*freshDraft:[\s\S]*startNewConversation:[\w$]+/);
  assert.match(String(build1218?shared.K9HU:shared.OWtl),/"AppScope"/);
  const directScope=shortExports||build41427||version==='26.1204.51411';
  if(shortExports||build41427){
   for(const [chunk,module] of creationDependencies){
    assert.equal(typeof (await factories(chunk))[module],'function');
   }
   if(build1218){
    assert.match(String(shared.VcGF),/n\("Tipu"\)[\s\S]*\.G\(e,\w+\.X,n\)/);
    assert.match(String(shared.Tipu),/G:\(\)=>function \w+\(t,n,\w+,[\s\S]*chain:n,resolve:\w+\.R/);
    assert.match(String(shared.MixP),/familyBindings:new Map/);
    assert.match(String(core.LRsl),/q:\w+,s:\w+/);
   }else if(shortExports){
    assert.match(String(shared.UXNP),/n\("kCjN"\)[\s\S]*\.G\(e,\w+\.X,n\)/);
    assert.match(String(shared.kCjN),/G:\(\)=>function \w+\(t,n,\w+,[\s\S]*chain:n,resolve:\w+\.R/);
    assert.match(String(shared.DaNh),/familyBindings:new Map[\s\S]*value:\w+\.current\.chain/);
    assert.match(String(core.Bl6U),/q:\(\)=>\w+\.q/);
    assert.match(String(core.ds4y),/q:\w+,s:\w+/);
   }else{
    assert.match(String(shared.UXNP),/\.GB\)/);
    assert.match(String(shared.oRPZ),/GB:\(\)=>\w+\.G/);
    assert.match(String(shared.X2O5),/G:\(\)=>function \w+\(t,n,\w+,[\s\S]*chain:n,resolve:\w+\.RM/);
    assert.match(String(shared.mof0),/familyBindings:new Map/);
    assert.match(String(core.Bl6U),/qX:\(\)=>\w+\.qX/);
    assert.match(String(core.ds4y),/qX:\w+/);
   }
   assert.match(loader,build1218?/J3me\(\w+,\w+,\w+\)\{[^}]*appServices:/:/GaA7\(\w+,\w+,\w+\)\{[^}]*appServices:/);
  }else if(directScope){
   assert.match(String(shared.Af2Q),/GB:\(\)=>\w+\.G/);
   assert.match(String(shared.kCjN),/G:\(\)=>function \w+\(t,n,a,[\s\S]*chain:n,resolve:\w+\.RM[\s\S]*node:a/);
  }else{
   assert.match(String(shared.Nmf8),/resolve:[\s\S]*familyBindings\.get/);
  }
  assert.match(String(build1218?shared.tR6j:directScope?shared.Dgwo:core.Dgwo),/V:function[\s\S]*\.forHost\(/);
  const scopedFocus=Boolean(projectChunk)||directScope||['26.1123.101703','26.1201.41126'].includes(version);
  const route=build1218?shared.HDKH:scopedFocus?shared.tSEg:core.Oj9r;
  if(scopedFocus){
   const binding=String(route).match(/(?:let|,)\s*([\w$]+)=(?:\(0,[\w.]+\)|[\w.]+)\("RouteScope"/)?.[1];
   assert.ok(binding,'RouteScope token binding');
   assert.ok(String(route).includes((shortExports?'G:':'GD:')+binding));
  }else{
   assert.match(String(route),/GD:\(\)=>([\w$]+)[\s\S]*\b\1=\(0,[\w.]+\)\("RouteScope"/);
  }
  if(!shortExports&&!build41427)assert.match(String(core.tl5a),/qX:\(\)=>\w+\.qX/);
  assert.match(String(build1218?shared.HQ5u:shared.nlNF),shortExports?/let \w+=e.get\((\w+)\);[\s\S]*t\?\.pathname[\s\S]*x:\1/:/backKey:\w+\.pathname[\s\S]*x2:\w+/);
  const create=String(build1218?maintenance.efTH:build1215?maintenance.A8df:maintenance.eYlV);
  if(build1215||build1218){
   assert.match(create,/N:\(\)=>(\w+)[\s\S]*async function \1\(\{scope:[\s\S]*Unknown local project/);
  }else assert.match(create,build21740?/kind:"creation"[\s\S]*N:async function[\s\S]*Unknown local project/:/kind:"creation"[\s\S]*Nw:async function[\s\S]*Unknown local project/);
  const projectHelpers=projectChunk?await factories(projectChunk):maintenance;
  assert.match(String(build1218?projectHelpers.o9Oe:projectHelpers.f4th),shortExports?/\.T\(\w+\.h6\.LOCAL_PROJECTS\)[\s\S]*\.CK\(\w+\)/:/\.Ts\)\(\w+\.Q2Y\.LOCAL_PROJECTS\)[\s\S]*\.b9\)\(\w+\)/);
  if(host)assert.match(String(host.GaA7),/appServices:/);
  assert.match(String(build1218?shared.U8qn:shared.RxZZ),shortExports?/L:\(\)=>([\w$]+)[\s\S]*\$:\(\)=>([\w$]+)[\s\S]*async function \1\(e\)[\s\S]*settings\.read\(e.key\)[\s\S]*async function \2\(e,t\)[\s\S]*settings\.write\(e.key,t\)/:/LA:\(\)=>([\w$]+)[\s\S]*cz:\(\)=>([\w$]+)[\s\S]*async function \1\(e\)[\s\S]*settings\.read\(e.key\)[\s\S]*async function \2\(e,t\)[\s\S]*settings\.write\(e.key,t\)/);
  if(directScope||version==='26.1201.41126'){
   assert.ok(String(build1218?core.UDwz:core.Wbxh).includes(build1218?'n("zi5V")':build1215?'n("wS3P")':build21740?'n("Y0tG")':build41427?'n("meUz")':directScope?'n("HYmQ")':'n("J6j4")'));
   assert.match(create,/rootPath:\w+\.rootPath/);
   assert.match(String(build1218?projectHelpers.o9Oe:projectHelpers.f4th),/rootPaths\.includes\(t\)/);
  }
  // Use the actual registration factory to confirm that the setter exposes the same
  // atom the transcript uses, and the capture never writes to a real scope.
  const token={},atom={},exports={};
  const require=id=>{
   if(['Oj9r','tSEg','HDKH'].includes(id))return {GD:token,G:token};
   const makeRegistry=scope=>{assert.equal(scope,token);return atom;};
   return {bD:makeRegistry,OP:makeRegistry,$:makeRegistry};
  };
  require.d=(target,bindings,values)=>Object.assign(target,values);
  (build1218?transcript.qha8:transcript.JhHS)({},exports,require);
  const register=shortExports?exports.c:exports.ch;
  const focus=shortExports?exports.m:exports.mL;
  const awaitFocus=shortExports?exports.Z:exports.Zg;
  let captured;
  if(directScope){
   let registered;
   const unregister=register({resolve:(family,key)=>{
    captured=family;
    assert.equal(key,'probe');
    return {get:()=>registered,set:handler=>{registered=handler;}};
   }},'probe','handler');
   assert.equal(registered,'handler');
   unregister();
   assert.equal(registered,null);
  }else{
   register({set:(value,key,handler)=>{assert.equal(key,'probe');assert.equal(handler,null);captured=value;}},'probe',null);
  }
  assert.equal(captured,atom);
  assert.equal(typeof focus,'function');
  assert.equal(typeof awaitFocus,'function');
  if(scopedFocus){
   let scrolled=0;
   const node={closest:()=>null,scrollIntoView:()=>scrolled++,focus(){}};
   const container={querySelectorAll:()=>[node]};
   assert.equal(focus(container,'message','instant'),true);
   assert.equal(scrolled,1);
  }
 }finally{await archive.close();}
});

for(const [version,runtime] of builds)test(`${version} Dock waits for native settings and preserves forced refresh`,async()=>{
 const calls=[],settings={};
 const userAgent=`Codex Desktop/${version} (Mac OS; arm64)`;
 const build21740=version==='26.1212.21740';
 const build1215=version.startsWith('26.1215.');
 const build1218=version.startsWith('26.1218.');
 const shortExports=build21740||build1215||build1218;
 const hostModule=build1218?'J3me':'GaA7';
 const settingsModule=build1218?'U8qn':'RxZZ';
 const versionBridge=shortExports||version==='26.1209.41427'?{desktopUserAgent:userAgent}:{getDesktopUserAgent:()=>userAgent};
 const load=id=>({
  [hostModule]:{appServices:settings},
  [settingsModule]:{[shortExports?'L':'LA']:async({key})=>{calls.push(['read',key]);return 'codex-system';},
        [shortExports?'$':'cz']:async({key},value)=>calls.push(['write',key,value])},
 })[id];
 load.m={[hostModule]:true,[settingsModule]:true};
 const run=refresh=>vm.runInNewContext(
  dockPreferenceExpression('codex-system',{early:true,refresh}).replace(
   "import('app://-/assets/'+entry)",'loadFixture(entry)'),
  {loadFixture:async name=>{assert.equal(name,runtime);return {__webpack_require__:load};},
   window:{electronBridge:{sendMessageFromView(){throw Error('legacy route');},...versionBridge}},
   document:{readyState:'complete',querySelector:()=>({})}},
 );
 assert.equal(await run(true),false);
 assert.deepEqual(calls,[]);
 settings.settings={};
 assert.equal(await run(false),true);
 assert.equal(await run(true),true);
 assert.deepEqual(calls,[['read','dock-icon-preference'],['write','dock-icon-preference','codex-system']]);
});
