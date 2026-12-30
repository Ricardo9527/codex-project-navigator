import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

test('sidebar navigation follows the local project when a ChatGPT row is linked or reused',async()=>{
  const source=await readFile(new URL('../web/native.js',import.meta.url),'utf8');
  const requests=[];
  let button,notify,filter;
  const row={
    dataset:{sidebarProjectMode:'chatgpt',appActionSidebarProjectId:'g-p-cloud',sidebarLinkedProjectId:'local-a'},
    matches:selector=>selector==='[data-app-action-sidebar-project-id]',
    getAttribute(name){return name==='data-app-action-sidebar-project-id'?this.dataset.appActionSidebarProjectId:null;},
    querySelector:selector=>selector==='[data-library-entry]'?button:null,
    append(node){button=node;node.remove=()=>{button=null;};},
  };
  const document={
    head:{append(){}},body:{},addEventListener(){},querySelector:()=>null,
    querySelectorAll:selector=>selector==='[data-app-action-sidebar-project-row]'?[row]:[],
    createElement:()=>({dataset:{},isConnected:true,setAttribute(){},addEventListener(event,handler){this[event]=handler;}}),
  };
  const window={addEventListener(){},libraryIcon:()=>'',__codexLibraryConfig:{
    request:(action,args)=>requests.push([action,args.projectId]),
  }};
  class MutationObserver {
    constructor(callback){notify=callback;}
    observe(_,options){filter=options.attributeFilter;}
    disconnect(){}
  }
  runInNewContext(source,{window,document,MutationObserver,clearTimeout,setTimeout:callback=>callback()});
  const click=()=>button.click({preventDefault(){},stopPropagation(){}});
  assert.equal(button.dataset.libraryEntry,'local-a');
  assert.ok(filter.includes('data-sidebar-linked-project-id'));
  assert.ok(filter.includes('data-sidebar-project-mode'));
  await click();
  row.dataset.sidebarLinkedProjectId='local-b';
  await click();
  notify();
  assert.equal(button.dataset.libraryEntry,'local-b');
  delete row.dataset.sidebarLinkedProjectId;
  await click();
  notify();
  assert.equal(button,null);
  row.dataset.sidebarProjectMode='codex';
  row.dataset.appActionSidebarProjectId='local-c';
  notify();
  await click();
  assert.deepEqual(requests,[['openNavigation','local-a'],['openNavigation','local-b'],['openNavigation','local-c']]);
});
