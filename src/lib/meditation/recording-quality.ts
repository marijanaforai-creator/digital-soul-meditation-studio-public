// Narrow local diagnostic for browser-produced WebM/Opus. Unsupported or laced
// containers are reported as unchecked, not falsely certified as gap-free.
export type RecordingGap={at:number;seconds:number};
export type RecordingQuality={checked:boolean;gaps:RecordingGap[];note?:string};
function vint(bytes:Uint8Array,offset:number,id=false){
  if(offset>=bytes.length||!bytes[offset])throw new Error("Invalid EBML");
  let length=1,mask=128;while(!(bytes[offset]&mask)){mask>>=1;length++;}
  if(length>(id?4:8)||offset+length>bytes.length)throw new Error("Invalid EBML");
  let value=id?bytes[offset]:bytes[offset]&(mask-1),unknown=!id&&(bytes[offset]&(mask-1))===mask-1;
  for(let i=1;i<length;i++){value=value*256+bytes[offset+i];unknown=unknown&&bytes[offset+i]===255;}
  if(!unknown&&!Number.isSafeInteger(value))throw new Error("Invalid EBML length");
  return {value,length,unknown};
}
function uint(bytes:Uint8Array,offset:number,end:number){
  if(end-offset>8)throw new Error("Invalid EBML integer");
  let n=0;for(let i=offset;i<end;i++)n=n*256+bytes[i];return n;
}
export function opusPacketMilliseconds(packet:Uint8Array){
  if(!packet.length)return 0;
  const config=packet[0]>>3,code=packet[0]&3;
  const frame=config>=16?2.5*2**(config&3):config>=12?10*2**(config&1):(config&3)===3?60:10*2**(config&3);
  const count=code===0?1:code===1||code===2?2:packet.length>1?(packet[1]&63):0;
  const total=frame*count;return total>0&&total<=120?total:0;
}
export function inspectWebmOpus(data:ArrayBuffer):RecordingQuality{
  try{
    const b=new Uint8Array(data),gaps:RecordingGap[]=[];
    let pos=0,cluster=0,scale=1_000_000,previousEnd:number|null=null,packets=0;
    // Chrome MediaRecorder uses one audio track, unlaced Opus blocks.
    // Enter only known framing containers, skipping other metadata.
    while(pos<b.length){
      const id=vint(b,pos,true);pos+=id.length;
      const size=vint(b,pos);pos+=size.length;
      const end=size.unknown?b.length:pos+size.value;
      if(end>b.length||end<pos)throw new Error("Truncated EBML");
      if([0x18538067,0x1549a966,0x1f43b675,0xa0].includes(id.value)){
        if(id.value===0x1f43b675)cluster=0;
        continue;
      }
      if(id.value===0x2ad7b1)scale=uint(b,pos,end);
      if(id.value===0xe7)cluster=uint(b,pos,end);
      if(id.value===0xa3||id.value===0xa1){
        const track=vint(b,pos);const head=pos+track.length;
        if(head+3>=end||(b[head+2]&6)!==0)throw new Error("Unsupported block");
        const signed=(b[head]<<8)|b[head+1],relative=signed>=32768?signed-65536:signed;
        const at=(cluster+relative)*scale/1e9;
        const duration=opusPacketMilliseconds(b.subarray(head+3,end))/1000;
        if(!duration||!Number.isFinite(at)||at<0)throw new Error("Unsupported Opus");
        if(previousEnd!==null&&at-previousEnd>.08)gaps.push({at:previousEnd,seconds:at-previousEnd});
        if(previousEnd!==null&&at<previousEnd-.1)throw new Error("Unordered packets");
        previousEnd=at+duration;packets++;
      }
      if(size.unknown)throw new Error("Unsupported container");
      pos=end;
    }
    return {checked:packets>1,gaps};
  }catch{return {checked:false,gaps:[]};}
}
export function pcm16Wav(chunks:ArrayBuffer[],sampleRate:number){
  const size=chunks.reduce((n,c)=>n+c.byteLength,0);
  if(!size||size%2||size>80*1024*1024-44||!Number.isFinite(sampleRate)||sampleRate<=0)throw new Error("WAV snimak je prazan ili prevelik.");
  const header=new ArrayBuffer(44),v=new DataView(header);
  const ascii=(o:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
  ascii(0,"RIFF");v.setUint32(4,36+size,true);ascii(8,"WAVE");ascii(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,"data");v.setUint32(40,size,true);
  return new Blob([header,...chunks],{type:"audio/wav"});
}
