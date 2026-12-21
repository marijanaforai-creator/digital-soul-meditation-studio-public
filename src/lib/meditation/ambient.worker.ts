import {AMBIENT_RATE,createAmbientSynth,wavHeader,type AmbientSettings} from "./ambient";
const worker=globalThis as unknown as {onmessage:((event:MessageEvent<{settings:AmbientSettings;seconds:number}>)=>void)|null;postMessage:(message:unknown)=>void};
worker.onmessage=event=>{
  try{
    const {settings,seconds}=event.data;
    const synth=createAmbientSynth(settings,seconds);
    const chunks:BlobPart[]=[wavHeader(synth.total)];
    let previous=-1;
    while(synth.position<synth.total){
      chunks.push(synth.next(AMBIENT_RATE*3));
      const progress=Math.floor(synth.position/synth.total*100);
      if(progress!==previous){previous=progress;worker.postMessage({type:"progress",progress});}
    }
    const blob=new Blob(chunks,{type:"audio/wav"});
    worker.postMessage({type:"done",blob,seconds});
  }catch(error){worker.postMessage({type:"error",message:error instanceof Error?error.message:"Generisanje nije završeno."});}
};
