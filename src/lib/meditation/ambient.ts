// Original procedural ambience: no recordings, network calls, external models or samples.
// PCM mono at 22.05 kHz keeps long background exports reasonably small.
export const AMBIENT_RATE=22050;
export const AMBIENT_MINUTES=[5,10,15,20,30,45,60] as const;
export const AMBIENT_PREVIEW_SECONDS=15;
export const AMBIENT_LOOP_SECONDS=60;
export type AmbientSettings={tone:number;rain:number;ocean:number;forest:number;frequency:number;volume:number;seed:number};
export const AMBIENT_PRESETS=[
  {id:"mir",name:"Duboki mir",description:"Topli, spori harmonijski tonovi",settings:{tone:72,rain:0,ocean:0,forest:0,frequency:174,volume:65,seed:531}},
  {id:"kisa",name:"Tiha kiša",description:"Meki šum kiše uz nežne tonove",settings:{tone:28,rain:68,ocean:0,forest:0,frequency:220,volume:65,seed:832}},
  {id:"more",name:"Obala okeana",description:"Talasi koji se polako približavaju i povlače",settings:{tone:22,rain:0,ocean:78,forest:0,frequency:174,volume:65,seed:194}},
  {id:"suma",name:"Šumsko jutro",description:"Blagi vetar i povremeni sintetički ptičji tonovi",settings:{tone:20,rain:0,ocean:0,forest:72,frequency:261,volume:65,seed:452}}
] as const;
export const DEFAULT_AMBIENT:AmbientSettings={...AMBIENT_PRESETS[0].settings};
export function validateAmbient(raw:unknown,seconds:unknown):raw is AmbientSettings {
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||typeof seconds!=="number"||![AMBIENT_PREVIEW_SECONDS,AMBIENT_LOOP_SECONDS,...AMBIENT_MINUTES.map(m=>m*60)].includes(seconds))return false;
  const v=raw as Record<string,unknown>;
  const valid=(x:unknown,min:number,max:number)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
  return ["tone","rain","ocean","forest","volume"].every(k=>valid(v[k],0,100))&&valid(v.frequency,80,528)&&valid(v.seed,1,2147483647)&&Number.isInteger(v.seed)&&Number(v.volume)>0&&["tone","rain","ocean","forest"].some(k=>Number(v[k])>0);
}
export function wavHeader(frames:number,rate=AMBIENT_RATE){
  if(!Number.isSafeInteger(frames)||frames<1||frames>AMBIENT_RATE*3600)throw new Error("Nepodržano trajanje.");
  const bytes=new ArrayBuffer(44),v=new DataView(bytes),ascii=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)v.setUint8(offset+i,value.charCodeAt(i));};
  ascii(0,"RIFF");v.setUint32(4,36+frames*2,true);ascii(8,"WAVE");ascii(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,"data");v.setUint32(40,frames*2,true);
  return bytes;
}
// Stateful deterministic synthesis. Sequential chunks give continuous audio with
// no clicks at chunk boundaries. Layer levels are conservatively attenuated.
export function createAmbientSynth(settings:AmbientSettings,seconds:number){
  if(!validateAmbient(settings,seconds))throw new Error("Proveri trajanje, frekvenciju i jačinu zvučnih slojeva.");
  const rate=AMBIENT_RATE,total=seconds*rate,tau=2*Math.PI,f=settings.frequency,variation=settings.seed%997/997;
  let pos=0,seed=settings.seed|0,rainFast=0,rainSlow=0,oceanLow=0,oceanSlow=0,wind=0,windSlow=0;
  const gains={tone:settings.tone/100,rain:settings.rain/100,ocean:settings.ocean/100,forest:settings.forest/100};
  const scale=settings.volume/100*.72/Math.max(1,gains.tone+gains.rain+gains.ocean+gains.forest);
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2147483648-1;};
  function next(frames:number){
    const count=Math.min(Math.max(0,Math.floor(frames)),total-pos),bytes=new ArrayBuffer(count*2),view=new DataView(bytes);
    for(let i=0;i<count;i++,pos++){
      const t=pos/rate;
      let sound=0;
      if(gains.tone){
        // Slow chord breathing, warm low midrange harmonics with no abrupt notes.
        const swell=.72+.18*Math.sin(tau*t/(17+variation*5)+variation*tau)+.07*Math.sin(tau*t/31);
        sound+=gains.tone*swell*(.34*Math.sin(tau*f*t)+.18*Math.sin(tau*f*.75*t+.7+variation)+.11*Math.sin(tau*f*1.5*t+1.1+variation*2)+.045*Math.sin(tau*f*2*t+2));
      }
      if(gains.rain){
        const n=random();rainFast+=.25*(n-rainFast);rainSlow+=.017*(n-rainSlow);
        const wet=.8+.14*Math.sin(tau*t/13)+.06*Math.sin(tau*t/5.7);
        sound+=gains.rain*wet*(1.13*(rainFast-rainSlow)+.13*n);
      }
      if(gains.ocean){
        const n=random();oceanLow+=.036*(n-oceanLow);oceanSlow+=.003*(n-oceanSlow);
        const wave=.2+.8*Math.pow(.5+.5*Math.sin(tau*t/11+.4*Math.sin(tau*t/37)),2);
        sound+=gains.ocean*wave*(1.22*oceanLow+.62*oceanSlow+.15*n);
      }
      if(gains.forest){
        const n=random();wind+=.012*(n-wind);windSlow+=.0018*(n-windSlow);
        const breeze=.50+.34*Math.sin(tau*t/17)+.12*Math.sin(tau*t/7.1);
        const birdPhase=(t+settings.seed%7)%9.4;
        let chirp=0;
        if(birdPhase>1&&birdPhase<1.48){
          const u=(birdPhase-1)/.48,env=Math.sin(Math.PI*u)**2;
          chirp=.075*env*Math.sin(tau*(1430*u*.48+350*u*u*.48))*(.70+.30*Math.sin(tau*6*u));
        }
        sound+=gains.forest*(breeze*(1.7*(wind-windSlow)+.36*windSlow)+chirp);
      }
      const fade=Math.min(1,t/1.8,(total-1-pos)/rate/2.5);
      const sample=Math.max(-.85,Math.min(.85,sound*scale*Math.max(0,fade)));
      view.setInt16(i*2,Math.round(sample*32767),true);
    }
    return bytes;
  }
  return {total,next,get position(){return pos;}};
}
export const ambientFileBytes=(seconds:number)=>44+seconds*AMBIENT_RATE*2;
