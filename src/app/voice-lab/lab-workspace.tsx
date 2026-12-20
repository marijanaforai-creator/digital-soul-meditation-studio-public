"use client";

import {useState} from "react";
import MeditationEditor from "../meditation-studio/meditation-editor";
import VoiceEditor from "./voice-editor";
import styles from "../meditation-studio/studio.module.css";

export default function LabWorkspace({ready,owner}:{ready:{script:boolean;voice:boolean;music:boolean};owner:string}){
  const [mode,setMode]=useState<"studio"|"voice">("studio");
  const [recording,setRecording]=useState(false);
  return <>
    <div className={styles.tabs} aria-label="Privatni alati">
      <button type="button" aria-pressed={mode==="studio"} onClick={()=>setMode("studio")}>Kompletan studio</button>
      <button type="button" aria-pressed={mode==="voice"} disabled={recording} onClick={()=>setMode("voice")}>Brzi glas · MP3</button>
    </div>
    <div hidden={mode!=="studio"}><MeditationEditor ready={ready} owner={owner} onRecordingLockChange={setRecording}/></div>
    <div hidden={mode!=="voice"} className={styles.quickVoice}>
      <p className={styles.tabsNote}>Za kratak samostalan MP3 snimak. Kompletan studio omogućava duži tekst, muziku, pauze, korekcije i WAV izvoz.</p>
      <VoiceEditor ready={ready.voice}/>
    </div>
  </>;
}
