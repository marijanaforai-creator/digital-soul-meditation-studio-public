import test from "node:test";
import assert from "node:assert/strict";
import {applyPronunciation,normalizeRule,sanitizeRules,upsertRule,voiceCacheKey,DEFAULT_VOICE} from "../src/lib/voice/pronunciation.ts";
import {splitScript} from "../src/lib/meditation/script.ts";
test("dictionary uses complete Serbian words and leaves the original unchanged",()=>{
  const original="Čujem mir i ČUJEM, ali ne osećam nemir.";
  const result=applyPronunciation(original,[{word:"čujem",spokenAs:"ču-jem"},{word:"mir",spokenAs:"miir"}]);
  assert.equal(result,"ču-jem miir i ču-jem, ali ne osećam nemir.");
  assert.equal(original,"Čujem mir i ČUJEM, ali ne osećam nemir.");
});
test("phrase priority and one-pass substitutions avoid cascade",()=>{
 assert.equal(applyPronunciation("Miran dan. Miran glas.",[{word:"miran",spokenAs:"dan"},{word:"miran dan",spokenAs:"mirno"},{word:"dan",spokenAs:"daan"}]),"mirno. dan glas.");
});
test("invalid saved rules are ignored and rules are editable case-insensitively",()=>{
 const rules=sanitizeRules([null,{word:"",spokenAs:"x"},{word:"mir",spokenAs:"miiir"},{word:"MIR",spokenAs:"miir"}]);
 assert.deepEqual(rules,[{word:"MIR",spokenAs:"miir"}]);
 assert.equal(normalizeRule("test","[bad]"),null);
 assert.deepEqual(upsertRule(rules,{word:"mir",spokenAs:"mirr"}),[{word:"mir",spokenAs:"mirr"}]);
});
test("cache only invalidates pronunciation or settings which changed for the segment",()=>{
 const keys=[voiceCacheKey(0,"Mir.","Mir.",DEFAULT_VOICE),voiceCacheKey(1,"Udahni.","Udahni.",DEFAULT_VOICE)];
 assert.equal(keys[0],voiceCacheKey(0,"Mir.","Mir.",DEFAULT_VOICE));
 assert.notEqual(keys[1],voiceCacheKey(1,"Udahni.","U-dahni.",DEFAULT_VOICE));
 assert.notEqual(keys[0],voiceCacheKey(0,"Mir.","Mir.",{...DEFAULT_VOICE,model:"eleven_v4"}));
 assert.notEqual(keys[0],voiceCacheKey(1,"Mir.","Mir.",DEFAULT_VOICE));
});
test("sentence segmentation keeps exact silence and separate sentences",()=>{
 const parts=splitScript("Udahni. Polako izdahni. [PAUZA: 4s] Odmori.",true);
 assert.deepEqual(parts,[{type:"speech",text:"Udahni."},{type:"speech",text:"Polako izdahni."},{type:"silence",seconds:4},{type:"speech",text:"Odmori."}]);
});
