"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {ChartNoAxesColumnIncreasing,RefreshCw} from "lucide-react";
import {PLANNED_PACKAGES} from "@/lib/membership/catalog";
import {PILOT_SCRIPT_COST,PILOT_VOICE_COST,pilotMusicCost} from "@/lib/membership/pilot-core";
import {estimateUsage,estimatePackage,parseRate,normalizeUsageReport,type UsageReport} from "@/lib/membership/usage-core";
import s from "../meditation-studio/studio.module.css";
import a from "./admin.module.css";
const money=(n:number|null)=>n===null?"—":n.toLocaleString("sr-RS",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:6});
const num=(n:number)=>n.toLocaleString("sr-RS",{maximumFractionDigits:2});
const date=(v:string)=>new Date(v).toLocaleString("sr-RS",{timeZone:"Europe/Belgrade"});
export default function UsageReportPanel({selectedId,selectedEmail}:{selectedId?:string;selectedEmail?:string}){
  const [days,setDays]=useState("30"),[scope,setScope]=useState("all");
  const [report,setReport]=useState<UsageReport|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState("");
  const [script,setScript]=useState(""),[voice,setVoice]=useState(""),[music,setMusic]=useState("");
  const controller=useRef<AbortController|null>(null);
  const user=scope==="selected"?selectedId:undefined;
  const load=useCallback(async()=>{
    controller.current?.abort();const c=new AbortController();controller.current=c;setBusy(true);setReport(null);setError("");
    try{
      const res=await fetch("/api/studio-usage?"+new URLSearchParams({days,...(user?{user}:{})}),{cache:"no-store",signal:c.signal});
      const data=await res.json();if(!res.ok)throw new Error(data.error??"Pregled nije dostupan.");
      const validated=normalizeUsageReport(data);if(!validated)throw new Error("Neispravan izveštaj.");
      if(!c.signal.aborted)setReport(validated);
    }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"Pregled nije dostupan.");}
    finally{if(!c.signal.aborted)setBusy(false);}
  },[days,user]);
  useEffect(()=>{void load();return ()=>controller.current?.abort();},[load]);
  useEffect(()=>{if(!selectedId)setScope("all");},[selectedId]);
  const rates={script:parseRate(script),voice:parseRate(voice),music:parseRate(music)};
  const costs={script:PILOT_SCRIPT_COST,voice:PILOT_VOICE_COST,musicPerMinute:pilotMusicCost(60)!};
  const estimate=report?estimateUsage(report,rates):null;
  const rows=report&&estimate?[
    {name:"AI tekst",provider:"OpenAI",...report.script,unit:num(report.script.requests)+" zahteva",cost:estimate.script},
    {name:"AI glas",provider:"ElevenLabs",...report.voice,unit:num(report.voice.requests)+" zahteva",cost:estimate.voice},
    {name:"AI muzika",provider:"ElevenLabs",...report.music,unit:num(report.music.known_seconds/60)+" min traženog trajanja",cost:estimate.music}
  ]:[];
  const totalCredits=report?report.script.credits+report.voice.credits+report.music.credits:0;
  const totalRequests=report?report.script.requests+report.voice.requests+report.music.requests:0;
  return <section className={s.card+" "+a.usage}>
    <div className={s.cardHead}><div className={s.icon}><ChartNoAxesColumnIncreasing size={20}/></div><div><h2>Potrošnja i procena AI troškova</h2><p>Vlasnički pregled · samo zahtevi evidentirani u istoriji kredita</p></div></div>
    <div className={a.usageFilters}>
      <label>Period<select value={days} onChange={e=>setDays(e.target.value)}><option value="7">Poslednjih 7 dana</option><option value="30">Poslednjih 30 dana</option><option value="90">Poslednjih 90 dana</option></select></label>
      <label>Korisnički nalozi<select value={user?"selected":"all"} onChange={e=>setScope(e.target.value)}><option value="all">Svi korisnici</option>{selectedId&&<option value="selected">{selectedEmail??"Izabrani nalog"}</option>}</select></label>
      <button disabled={busy} onClick={()=>void load()}><RefreshCw size={15}/> Osveži pregled</button>
    </div>
    {busy&&<p role="status" className={s.status}>Učitavanje istorije...</p>}
    {error&&<p role="alert" className={s.error}>{error}</p>}
    {report&&<>
      <p className={s.small}>{date(report.from)} – {date(report.until)}</p>
      <div className={a.usageStats}>
        <div><span>Evidentirani AI zahtevi</span><strong>{num(totalRequests)}</strong></div>
        <div><span>Rezervisani krediti aplikacije</span><strong>{num(totalCredits)}</strong></div>
        <div><span>Nalozi sa AI zahtevima</span><strong>{num(report.active_accounts)}</strong></div>
        <div><span>Procena AI troškova</span><strong>{money(estimate?.total??null)}</strong></div>
      </div>
      <div className={a.usageTable}><table><thead><tr><th>Funkcija</th><th>Zahtevi</th><th>Rezervisani krediti</th><th>Jedinica procene</th><th>Procena (€)</th></tr></thead><tbody>{rows.map(r=><tr key={r.name}><td><strong>{r.name}</strong><small>{r.provider}</small></td><td>{num(r.requests)}</td><td>{num(r.credits)}</td><td>{r.unit}</td><td>{money(r.cost)}</td></tr>)}</tbody></table></div>
      {report.music.unknown_requests>0&&<p className={s.error}>Nekim zahtevima za muziku nije poznato trajanje; njihov trošak nije moguće proceniti.</p>}
      <p className={s.small}>Rezervacija se knjiži pre AI poziva; neuspešni ili neizvesni zahtevi mogu biti uključeni. Simulacija članstva, ručne korekcije i povraćaji nisu AI zahtevi. Privatni studiji bez korisničkog knjiženja nisu uključeni.</p>
    </>}
    <div className={s.inset}>
      <h3>Unesi svoje cene za procenu</h3>
      <p className={s.small}>Unesi prosečne troškove u evrima prema svom računu i potrošnji kod provajdera. Prazno polje znači da cena nije poznata. Vrednosti se ne čuvaju, ne menjaju pakete i ne uključuju plaćanje.</p>
      <div className={a.rateGrid}>
        {([{label:"OpenAI · po zahtevu za tekst (€)",value:script,set:setScript},{label:"ElevenLabs · po zahtevu za glas (€)",value:voice,set:setVoice},{label:"ElevenLabs · po minutu muzike (€)",value:music,set:setMusic}]).map(r=><label key={r.label}>{r.label}<input inputMode="decimal" type="text" maxLength={12} value={r.value} placeholder="Unesi cenu" aria-invalid={!!r.value&&parseRate(r.value)===null} onChange={e=>r.set(e.target.value)}/>{!!r.value&&parseRate(r.value)===null&&<small>Unesi iznos između 0 i 1.000, do 6 decimala.</small>}</label>)}
      </div>
      <h3>Procena pokrića paketa</h3>
      <div className={a.packageGrid}>{(["basic","pro"] as const).map(plan=>{
        const p=PLANNED_PACKAGES[plan],e=estimatePackage(p.monthlyCredits,p.priceCents/100,rates,costs);
        return <div className={a.account} key={plan}><strong>{plan.toUpperCase()} · {money(p.priceCents/100)} / mesec</strong>
          <dl><dt>Mesečna kvota</dt><dd>{num(p.monthlyCredits)}</dd><dt>AI trošak pune kvote po najskupljoj unetoj proceni</dt><dd>{money(e?.ai??null)}</dd><dt>Preostalo od cene pre ostalih troškova</dt><dd className={e&&e.remaining<0?a.negative:""}>{money(e?.remaining??null)}</dd><dt>AI trošak maksimalnog stanja sa prenosom</dt><dd>{money(e?.carryExposure??null)}</dd></dl></div>;
      })}</div>
      <p className={s.small}>Model koristi unesene prosečne troškove i trenutne testne cene kredita ({costs.script} tekst, {costs.voice} glas, {costs.musicPerMinute} minut muzike). Ovo nije faktura, stvarni prihod, garancija maksimalnog troška niti neto dobit. Ne uključuje pretplate, hosting, porez, naknade za plaćanje i druge troškove.</p>
    </div>
  </section>;
}
