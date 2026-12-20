import type {MixSettings,ProductionPreset} from "./audio";
import type {VoiceOptions} from "../voice/pronunciation";

export type SavedTrack={name:string;blob:Blob;seconds:number};
export type SavedMix=SavedTrack&{rate:number;current:boolean};
export type SavedNarration=SavedTrack&{current:boolean};
export type ProjectSnapshot={
  topic:string;style:string;suggestion:string;suggestionFull:boolean;script:string;pause:number;
  settings:MixSettings;musicPrompt:string;musicDuration:number;voiceOptions:VoiceOptions;
  overrides:Record<string,string>;resolved:Record<string,string>;perSentence:boolean;
  music:SavedTrack|null;imported:SavedTrack|null;extended:SavedTrack|null;
  narration:SavedNarration|null;result:SavedMix|null;speech:{key:string;blob:Blob}[];
};
export type SavedProject={id:string;name:string;updatedAt:number;version:string;snapshot:ProjectSnapshot};
export type AssetKind="music"|"voice"|"mix";
export type SavedAsset=SavedTrack&{id:string;kind:AssetKind;createdAt:number};
export type ProjectInfo=Omit<SavedProject,"snapshot">&{seconds:number;bytes:number};
export type AssetInfo=Omit<SavedAsset,"blob">&{bytes:number};
export type SavedPreset=ProductionPreset&{id:string;name:string;createdAt:number};

export function projectBytes(snapshot:ProjectSnapshot){
  return [snapshot.music,snapshot.imported,snapshot.extended,snapshot.narration,snapshot.result].reduce((n,t)=>n+(t?.blob.size??0),0)+snapshot.speech.reduce((n,t)=>n+t.blob.size,0);
}
export function projectInfo(p:SavedProject):ProjectInfo{
  return {id:p.id,name:p.name,updatedAt:p.updatedAt,version:p.version,seconds:p.snapshot.result?.seconds??p.snapshot.settings.duration*60,bytes:projectBytes(p.snapshot)};
}
export function assetInfo(a:SavedAsset):AssetInfo{
  return {id:a.id,name:a.name,kind:a.kind,seconds:a.seconds,createdAt:a.createdAt,bytes:a.blob.size};
}
// Local storage is scoped to the authenticated owner and the current origin.
// API credentials and the private access code are deliberately not part of the snapshot.
export function studioStorageName(owner:string){
  if(!owner||owner.length>100)throw new Error("Privatni nalog nije dostupan.");
  return "digital-soul-studio-v1-"+owner;
}
type Store="projects"|"assets"|"presets";
function open(owner:string,store:Store):Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    // A separate small database avoids any schema change to existing projects/audio.
    const presets=store==="presets";
    const req=indexedDB.open(studioStorageName(owner)+(presets?"-presets":""),1);
    req.onupgradeneeded=()=>{
      for(const name of (presets?["presets"]:["projects","assets"]))if(!req.result.objectStoreNames.contains(name))req.result.createObjectStore(name,{keyPath:"id"});
    };
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error("Zatvori druge kartice studija i pokušaj ponovo."));
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db);};
  });
}
async function operation<T>(owner:string,store:Store,mode:IDBTransactionMode,run:(object:IDBObjectStore,finish:(value:T)=>void,fail:(error:Error)=>void)=>void):Promise<T>{
  const db=await open(owner,store);
  try{return await new Promise<T>((resolve,reject)=>{
    const tx=db.transaction(store,mode);let value:T;let failure:Error|undefined;
    tx.oncomplete=()=>resolve(value);
    tx.onabort=()=>reject(failure??tx.error??new Error("Čuvanje nije završeno."));
    tx.onerror=()=>{ /* onabort reports the failure; never report success before commit. */ };
    try{run(tx.objectStore(store),v=>{value=v;},e=>{failure=e;tx.abort();});}catch(e){failure=e instanceof Error?e:new Error("Lokalna baza nije dostupna.");tx.abort();}
  });}finally{db.close();}
}
async function get<T>(owner:string,store:Store,id:string):Promise<T|undefined>{
  return operation(owner,store,"readonly",(s,done)=>{const req=s.get(id);req.onsuccess=()=>done(req.result as T|undefined);});
}
async function list<T,U>(owner:string,store:Store,convert:(record:T)=>U):Promise<U[]>{
  return operation(owner,store,"readonly",(s,done)=>{
    const result:U[]=[];const req=s.openCursor();
    req.onsuccess=()=>{const c=req.result;if(!c){done(result);return;}result.push(convert(c.value as T));c.continue();};
  });
}
export const listProjects=(owner:string)=>list<SavedProject,ProjectInfo>(owner,"projects",projectInfo).then(items=>items.sort((a,b)=>b.updatedAt-a.updatedAt));
export const listAssets=(owner:string)=>list<SavedAsset,AssetInfo>(owner,"assets",assetInfo).then(items=>items.sort((a,b)=>b.createdAt-a.createdAt));
export const getProject=(owner:string,id:string)=>get<SavedProject>(owner,"projects",id);
export const getAsset=(owner:string,id:string)=>get<SavedAsset>(owner,"assets",id);
export function saveProject(owner:string,project:SavedProject,expected:string|null){
  return operation<void>(owner,"projects","readwrite",(s,done,fail)=>{
    const read=s.get(project.id);
    read.onsuccess=()=>{
      const old=read.result as SavedProject|undefined;
      if((old?.version??null)!==expected){fail(new Error("Projekat je u međuvremenu izmenjen ili obrisan. Sačuvaj kao kopiju da ne izgubiš rad."));return;}
      const put=s.put(project);put.onsuccess=()=>done(undefined);
    };
  });
}
export function saveAsset(owner:string,asset:SavedAsset){
  return operation<void>(owner,"assets","readwrite",(s,done)=>{const req=s.add(asset);req.onsuccess=()=>done(undefined);});
}
export const listPresets=(owner:string)=>list<SavedPreset,SavedPreset>(owner,"presets",preset=>preset).then(items=>items.sort((a,b)=>b.createdAt-a.createdAt));
export function savePreset(owner:string,preset:SavedPreset){
  return operation<void>(owner,"presets","readwrite",(s,done)=>{const req=s.add(preset);req.onsuccess=()=>done(undefined);});
}
export function deleteRecord(owner:string,store:Store,id:string){
  return operation<void>(owner,store,"readwrite",(s,done)=>{const req=s.delete(id);req.onsuccess=()=>done(undefined);});
}
export function storageError(e:unknown){
  if(e instanceof DOMException&&e.name==="QuotaExceededError")return "Nema dovoljno prostora u pregledaču. Preuzmi audio fajlove i oslobodi prostor ili sačuvaj u manjem projektu.";
  return e instanceof Error?e.message:"Lokalno čuvanje nije dostupno.";
}
