import test from "node:test";
import assert from "node:assert/strict";
import {projectBytes,projectInfo,assetInfo,studioStorageName,storageError} from "../src/lib/meditation/storage.ts";
import {DEFAULT_MIX} from "../src/lib/meditation/audio.ts";

test("project metadata counts saved original audio, cached voices and final output",()=>{
  const blob=new Blob(["123456"],{type:"audio/wav"});
  const track={blob,name:"test.wav",seconds:1};
  const snap={settings:DEFAULT_MIX,music:track,imported:null,extended:null,narration:{...track,current:true},result:{...track,rate:44100,current:true},speech:[{key:"segment",blob}]};
  assert.equal(projectBytes(snap),24);
  const meta=projectInfo({id:"p",name:"Test",updatedAt:123,version:"v",snapshot:snap});
  assert.deepEqual(meta,{id:"p",name:"Test",updatedAt:123,version:"v",seconds:1,bytes:24});
  assert.equal("snapshot" in meta,false);
  assert.equal(projectInfo({id:"p",name:"Test",updatedAt:123,version:"v",snapshot:{...snap,result:null}}).seconds,180);
});
test("library listing contains size and metadata without loading audio into React state",()=>{
  const blob=new Blob(["abcd"],{type:"audio/wav"});
  assert.deepEqual(assetInfo({id:"a",name:"Muzika",blob,seconds:1,kind:"music",createdAt:1}),{id:"a",name:"Muzika",seconds:1,kind:"music",createdAt:1,bytes:4});
});
test("local storage namespaces differ by account; quota failure is actionable",()=>{
  assert.notEqual(studioStorageName("owner-a"),studioStorageName("owner-b"));
  assert.throws(()=>studioStorageName(""));
  assert.match(storageError(new DOMException("quota","QuotaExceededError")),/Nema dovoljno prostora/);
});

// Minimal transaction double exercises our request callbacks, write confirmation and
// version conflict handling without calling a browser or a paid service.
import {saveProject,getProject,listProjects,saveAsset,getAsset,listAssets,deleteRecord} from "../src/lib/meditation/storage.ts";
function testIndexedDB(){
  const databases=new Map();
  return {open(name){
    const req={};
    queueMicrotask(()=>{
      const fresh=!databases.has(name);
      if(fresh)databases.set(name,new Map());
      const stores=databases.get(name);
      req.result={
        close(){},objectStoreNames:{contains:k=>stores.has(k)},
        createObjectStore(k){stores.set(k,new Map())},
        transaction(k){
          const real=stores.get(k),stage=new Map(real),tx={};let pending=0,aborted=false;
          const request=(fn)=>{
            const r={};pending++;
            queueMicrotask(()=>{if(aborted)return;r.result=fn();r.onsuccess?.();pending--;if(!pending)queueMicrotask(()=>{if(!aborted){stores.set(k,stage);tx.oncomplete?.()}});});
            return r;
          };
          tx.abort=()=>{aborted=true;queueMicrotask(()=>tx.onabort?.())};
          tx.objectStore=()=>({
            get:id=>request(()=>stage.has(id)?structuredClone(stage.get(id)):undefined),
            put:v=>request(()=>{stage.set(v.id,structuredClone(v));return v.id}),
            add:v=>request(()=>{stage.set(v.id,structuredClone(v));return v.id}),
            delete:id=>request(()=>stage.delete(id)),
            openCursor(){
              const entries=[...stage.values()];let i=0;
              const r={};pending++;
              const next=()=>queueMicrotask(()=>{if(aborted)return;r.result=i<entries.length?{value:structuredClone(entries[i++]),continue:next}:null;r.onsuccess?.();if(!r.result){pending--;if(!pending)queueMicrotask(()=>{if(!aborted)tx.oncomplete?.()})}});
              next();return r;
            }
          });
          return tx;
        }
      };
      if(fresh)req.onupgradeneeded?.();req.onsuccess?.();
    });return req;
  }};
}
test("project round trip preserves blobs, protects recent edits and isolates owners; independent library item survives project deletion",async()=>{
  globalThis.indexedDB=testIndexedDB();
  try{
    const blob=new Blob(["voice"],{type:"audio/mpeg"}),track={name:"voice.mp3",blob,seconds:1};
    const snapshot={settings:DEFAULT_MIX,music:track,imported:null,extended:null,narration:null,result:null,speech:[{key:"matching-cache",blob}]};
    const p={id:"p",name:"Prva",version:"v1",updatedAt:1,snapshot};
    await saveProject("a",p,null);
    const restored=await getProject("a","p");
    assert.equal(await restored.snapshot.speech[0].blob.text(),"voice");
    assert.equal(await restored.snapshot.music.blob.text(),"voice");
    assert.equal(await getProject("b","p"),undefined);
    assert.equal((await listProjects("a"))[0].name,"Prva");
    await saveProject("a",{...p,version:"v2",name:"Nova"},"v1");
    await assert.rejects(saveProject("a",{...p,version:"stale"},"v1"),/međuvremenu/);
    assert.equal((await getProject("a","p")).name,"Nova");
    await saveAsset("a",{...track,id:"a1",kind:"voice",createdAt:1});
    await deleteRecord("a","projects","p");
    assert.equal((await listProjects("a")).length,0);
    assert.equal((await listAssets("a")).length,1);
    assert.equal(await (await getAsset("a","a1")).blob.text(),"voice");
    await deleteRecord("a","assets","a1");
    assert.equal((await listAssets("a")).length,0);
  }finally{delete globalThis.indexedDB;}
});

import {listPresets,savePreset} from "../src/lib/meditation/storage.ts";
test("personal presets use a separate owner-scoped database and never delete saved projects or audio",async()=>{
  globalThis.indexedDB=testIndexedDB();
  try{
    const blob=new Blob(["track"],{type:"audio/wav"}),track={name:"track.wav",blob,seconds:2};
    const snapshot={settings:DEFAULT_MIX,music:track,imported:null,extended:null,narration:null,result:null,speech:[]};
    await saveProject("a",{id:"p",name:"Sačuvana meditacija",version:"v1",updatedAt:1,snapshot},null);
    await saveAsset("a",{...track,id:"a",kind:"music",createdAt:1});
    const preset={id:"p",name:"Moj šablon",createdAt:2,settings:{...DEFAULT_MIX,musicLevel:8},defaultPause:15};
    assert.equal((await listPresets("a")).length,0);
    await savePreset("a",preset);
    assert.deepEqual(await listPresets("a"),[preset]);
    assert.equal((await listPresets("b")).length,0);
    await deleteRecord("a","presets","p");
    assert.equal((await listPresets("a")).length,0);
    assert.equal((await getProject("a","p")).name,"Sačuvana meditacija");
    assert.equal(await (await getAsset("a","a")).blob.text(),"track");
  }finally{delete globalThis.indexedDB;}
});
