import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_MIX,PRODUCTION_PRESETS,captureProductionPreset,applyProductionPreset,planMixTimeline} from "../src/lib/meditation/audio.ts";

test("eight built-in presets have unique IDs and valid bounded production settings",()=>{
  assert.equal(PRODUCTION_PRESETS.length,8);
  assert.equal(new Set(PRODUCTION_PRESETS.map(p=>p.id)).size,8);
  for(const preset of PRODUCTION_PRESETS){
    assert.deepEqual(captureProductionPreset(preset.settings,preset.defaultPause),{settings:preset.settings,defaultPause:preset.defaultPause});
    assert.ok(planMixTimeline([{kind:"speech",seconds:25}],preset.settings,60).duration<=2100);
  }
});
test("default preset application changes sound but retains selected duration, looping and music positions",()=>{
  const current={...DEFAULT_MIX,duration:30,musicBedSeconds:600,musicRepeat:false,musicStart:13,musicEnd:450};
  const preset=PRODUCTION_PRESETS.find(p=>p.id==="sleep");
  const result=applyProductionPreset(current,preset,false);
  for(const key of ["duration","musicBedSeconds","musicRepeat","musicStart","musicEnd"])assert.equal(result.settings[key],current[key]);
  for(const key of ["speed","voiceLevel","musicLevel","reverb","echo","fadeIn","fadeOut","intro","outro"])assert.equal(result.settings[key],preset.settings[key]);
  assert.equal(result.defaultPause,10);
  assert.equal(current.speed,1);
});
test("optional timing applies full saved preset without changing either input",()=>{
  const template=captureProductionPreset({...DEFAULT_MIX,duration:20,musicStart:9,musicEnd:900,musicRepeat:false,musicBedSeconds:300,voiceLevel:92},15);
  const result=applyProductionPreset({...DEFAULT_MIX},template,true);
  assert.deepEqual(result,template);
  assert.notEqual(result.settings,template.settings);
});
test("capture whitelists settings, ignores non-mix data and normalizes invalid numbers",()=>{
  const raw={...DEFAULT_MIX,speed:12,musicLevel:-50,reverb:Infinity,duration:15,duck:"true",code:"must-not-save",script:"text",voiceOptions:{voiceId:"private"}};
  const output=captureProductionPreset(raw,99);
  assert.equal(output.settings.speed,1.15);
  assert.equal(output.settings.musicLevel,0);
  assert.equal(output.settings.reverb,DEFAULT_MIX.reverb);
  assert.equal(output.settings.duration,DEFAULT_MIX.duration);
  assert.equal(output.settings.duck,DEFAULT_MIX.duck);
  assert.equal(output.defaultPause,4);
  assert.deepEqual(Object.keys(output.settings).sort(),Object.keys(DEFAULT_MIX).sort());
  assert.equal(JSON.stringify(output).includes("must-not-save"),false);
  assert.equal(JSON.stringify(output).includes("private"),false);
});
