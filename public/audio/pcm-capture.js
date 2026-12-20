/* Local PCM capture. No microphone monitoring: outputs remain silent. */
class DigitalSoulPcmCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.active=true;this.finished=false;this.buffer=new Int16Array(8192);this.used=0;this.frames=0;this.last=null;this.gaps=[];
    this.limit=options.processorOptions?.maxFrames||sampleRate*600;
    this.port.onmessage=e=>{
      if(this.finished)return;
      if(e.data==="pause"){this.active=false;this.last=null;}
      else if(e.data==="resume"){this.active=true;this.last=null;}
      else if(e.data==="stop")this.finish();
    };
  }
  flush(){
    if(!this.used)return;
    const data=this.buffer.slice(0,this.used).buffer;
    this.port.postMessage({kind:"pcm",data},[data]);
    this.used=0;
  }
  finish(){
    if(this.finished)return;
    this.finished=true;this.flush();
    this.port.postMessage({kind:"done",frames:this.frames,gaps:this.gaps});
  }
  process(inputs){
    if(this.finished)return false;
    if(!this.active)return true;
    const channels=inputs[0],length=channels?.[0]?.length||128;
    if(this.last!==null&&currentFrame>this.last+sampleRate*.08)this.gaps.push({at:this.frames/sampleRate,seconds:(currentFrame-this.last)/sampleRate});
    this.last=currentFrame+length;
    if(!channels?.length){this.missing=(this.missing||0)+length;return true;}
    if(this.missing>=sampleRate*.08)this.gaps.push({at:this.frames/sampleRate,seconds:this.missing/sampleRate});
    this.missing=0;
    for(let i=0;i<length;i++){
      let sample=0;for(const channel of channels)sample+=channel[i];sample=Math.max(-1,Math.min(1,sample/channels.length));
      this.buffer[this.used++]=sample<0?sample*32768:sample*32767;this.frames++;
      if(this.used===this.buffer.length)this.flush();
      if(this.frames>=this.limit){this.finish();return false;}
    }
    return true;
  }
}
registerProcessor("digital-soul-pcm-capture",DigitalSoulPcmCapture);
