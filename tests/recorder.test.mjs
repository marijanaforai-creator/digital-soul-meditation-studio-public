import test from "node:test";
import assert from "node:assert/strict";
import {LocalMicrophoneCapture,RecordingClock,recordingMime,audioExtension,MAX_RECORDING_SECONDS,microphoneError} from "../src/lib/meditation/recorder.ts";

function fake(){
  let now=0,tick,stopped=0,cleared=0;
  const phases=[],elapsed=[],complete=[],errors=[];
  const track={stop(){stopped++},addEventListener(){}};
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  const recorder={
    state:"inactive",mimeType:"audio/webm;codecs=opus",
    start(ms){assert.equal(ms,1000);this.state="recording";},
    pause(){this.state="paused";},
    resume(){this.state="recording";},
    stop(){this.state="inactive";},
    data(str){this.ondataavailable?.({data:new Blob([str],{type:this.mimeType})});},
    finish(){this.state="inactive";this.onstop?.();}
  };
  const platform={request:async()=>stream,create:()=>recorder,now:()=>now,interval:fn=>{tick=fn;return 7;},clear:()=>{cleared++;tick=undefined;}};
  const callbacks={phase:p=>phases.push(p),elapsed:t=>elapsed.push(t),complete:b=>complete.push(b),error:e=>errors.push(e)};
  return {platform,callbacks,phases,elapsed,complete,errors,stream,recorder,
    advance(ms){now+=ms;tick?.();},get stopped(){return stopped},get cleared(){return cleared}};
}
test("MIME selection follows available browser support and retains original download extension",()=>{
  assert.equal(recordingMime(t=>t==="audio/mp4"),"audio/mp4");
  assert.equal(recordingMime(()=>false),undefined);
  assert.equal(audioExtension("audio/webm;codecs=opus"),".webm");
  assert.equal(audioExtension("audio/mp4"),".m4a");
  assert.equal(audioExtension("audio/ogg;codecs=opus"),".ogg");
  assert.equal(audioExtension("audio/mpeg"),".mp3");
});
test("recording clock excludes time spent paused",()=>{
  const c=new RecordingClock();c.resume(0);c.pause(2000);assert.equal(c.seconds(9000),2);
  c.resume(9000);assert.equal(c.seconds(10000),3);c.pause(10000);assert.equal(c.seconds(20000),3);
});
test("capture records chunks, pauses, resumes and includes final chunk before releasing microphone",async()=>{
  const f=fake(),c=new LocalMicrophoneCapture(f.callbacks,f.platform);await c.start();
  f.advance(3000);f.recorder.data("first");c.pause();f.advance(4000);c.resume();f.advance(2000);
  c.stop();f.recorder.data("last");f.recorder.finish();
  assert.deepEqual(f.phases,["requesting","recording","paused","recording","finishing"]);
  assert.equal(f.elapsed.at(-1),5);
  assert.equal(await f.complete[0].text(),"firstlast");assert.equal(f.complete[0].type,"audio/webm;codecs=opus");
  assert.equal(f.stopped,1);assert.equal(f.cleared,1);assert.equal(f.errors.length,0);
});
test("cancelling while permission is pending stops late-arriving stream",async()=>{
  const f=fake();let grant;f.platform.request=()=>new Promise(r=>grant=r);
  const c=new LocalMicrophoneCapture(f.callbacks,f.platform),p=c.start();c.dispose();grant(f.stream);await p;
  assert.equal(f.stopped,1);assert.deepEqual(f.phases,["requesting"]);assert.equal(f.complete.length,0);
});
test("dispose while recording stops microphone and discards pending chunks",async()=>{
  const f=fake(),c=new LocalMicrophoneCapture(f.callbacks,f.platform);await c.start();f.recorder.data("test");c.dispose();f.recorder.finish();
  assert.equal(f.stopped,1);assert.equal(f.recorder.state,"inactive");assert.equal(f.complete.length,0);
});
test("recording stops automatically at the active recording cap",async()=>{
  const f=fake(),c=new LocalMicrophoneCapture(f.callbacks,f.platform);await c.start();f.advance(MAX_RECORDING_SECONDS*1000);
  assert.equal(f.phases.at(-1),"finishing");f.recorder.data("sample");f.recorder.finish();
  assert.equal(f.stopped,1);assert.equal(f.complete.length,1);
});
test("microphone permission failure offers a useful error and does not record",async()=>{
  const f=fake();f.platform.request=async()=>{throw new DOMException("denied","NotAllowedError");};
  const c=new LocalMicrophoneCapture(f.callbacks,f.platform);await c.start();
  assert.match(f.errors[0],/dozvoli mikrofon/);assert.equal(f.complete.length,0);
  assert.match(microphoneError(new DOMException("no input","NotFoundError")),/Nije pronađen/);
});
test("recorder error releases the microphone and never delivers an invalid take",async()=>{
  const f=fake(),c=new LocalMicrophoneCapture(f.callbacks,f.platform);await c.start();f.recorder.onerror();f.recorder.finish();
  assert.equal(f.errors.length,1);assert.equal(f.stopped,1);assert.equal(f.complete.length,0);
});
