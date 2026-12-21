"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {CalendarClock} from "lucide-react";
import {PLANNED_PACKAGES} from "@/lib/membership/catalog";
import {type TestSnapshot,type TestAction,type TestMutation,type PaidPlan} from "@/lib/membership/membership-test-core";
import s from "../meditation-studio/studio.module.css";
import a from "./admin.module.css";
const labels={start:"Aktivacija",spend:"Testna potrošnja",renew:"Obnova",end:"Završetak"};
const date=(value:string|null)=>value?new Date(value).toLocaleDateString("sr-RS",{timeZone:"UTC"}):"—";
export default function MembershipTest({userId}:{userId:string}){
  const [data,setData]=useState<TestSnapshot|null>(null),[busy,setBusy]=useState(true),[posting,setPosting]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState(""),[pending,setPending]=useState<TestMutation|null>(null);
  const lock=useRef(false),controller=useRef<AbortController|null>(null);
  const load=useCallback(async()=>{
    controller.current?.abort();
    const c=new AbortController();controller.current=c;setBusy(true);setError("");
    try{
      const res=await fetch("/api/studio-membership-test?"+new URLSearchParams({user:userId}),{cache:"no-store",signal:c.signal});
      const body=await res.json();if(!res.ok)throw new Error(body.error??"Simulacija nije dostupna.");
      if(!c.signal.aborted)setData(body);
    }catch(e){if(!c.signal.aborted){setData(null);setError(e instanceof Error?e.message:"Simulacija nije dostupna.");}}
    finally{if(!c.signal.aborted)setBusy(false);}
  },[userId]);
  useEffect(()=>{void load();return ()=>controller.current?.abort();},[load]);
  async function send(input:TestMutation){
    if(lock.current||busy)return;
    lock.current=true;setPosting(true);setPending(input);setError("");setNotice("");
    try{
      const res=await fetch("/api/studio-membership-test",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
      const body=await res.json();
      if(!res.ok){
        if([400,409,422].includes(res.status)){
          setPending(null);await load();setError(body.error??"Promena nije primenjena.");return;
        }
        throw new Error(body.error??"Zahtev nije potvrđen.");
      }
      if(typeof body.applied!=="boolean")throw new Error("Zahtev nije potvrđen.");
      setPending(null);setNotice(body.applied?"Simulirana promena je upisana.":"Isti zahtev je već upisan; krediti nisu duplirani.");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Ponovi isti zahtev.");}
    finally{lock.current=false;setPosting(false);}
  }
  function action(action:TestAction,plan:PaidPlan|null=null,amount:number|null=null){
    if(!data||busy||posting||pending)return;
    if(action==="end"&&!window.confirm("Završi samo ovu simulaciju i poništi preostale simulirane kredite?"))return;
    void send({userId,requestId:crypto.randomUUID(),expectedVersion:data.state.version,action,plan,amount});
  }
  const state=data?.state,active=state?.status==="active",disabled=busy||posting||!!pending;
  const quota=state?PLANNED_PACKAGES[state.plan].monthlyCredits:0;
  return <section className={s.card}>
    <div className={s.cardHead}><div className={s.icon}><CalendarClock size={20}/></div><div><h2>Simulacija članstva</h2><p>Odvojeni test aktivacije i mesečne obnove</p></div></div>
    <p className={s.small}>Ovo nije naplata. Simulirani krediti ne menjaju stanje korisničkog naloga, ne mogu se koristiti za AI i ne troše ElevenLabs ili OpenAI kredite.</p>
    {error&&<p role="alert" className={s.error}>{error}</p>}
    {notice&&<p role="status" className={a.success}>{notice}</p>}
    {busy&&<p role="status" className={s.status}>Učitavanje simulacije…</p>}
    {state&&<>
      <div className={a.account}>
        <div className={a.stats}><div><span>Simulirani paket</span><strong>{state.plan.toUpperCase()}</strong></div><div><span>Simulirani krediti</span><strong>{state.balance}</strong></div></div>
        <p className={s.small}>{state.status==="idle"?"Nema aktivne simulacije":state.status==="active"?"Aktivna simulacija":"Simulacija završena"} · {date(state.period_start)} – {date(state.period_end)} (UTC)</p>
      </div>
      {!active?<div className={s.row}><button className={s.primary} disabled={disabled} onClick={()=>action("start","basic")}>Aktiviraj BASIC · 300</button><button className={s.primary} disabled={disabled} onClick={()=>action("start","pro")}>Aktiviraj PRO · 900</button></div>:<>
        <p className={s.small}>Mesečna kvota: {quota}. Pri obnovi se prenosi do {quota} neiskorišćenih kredita; ukupno najviše {2*quota}.</p>
        <div className={s.row}><button disabled={disabled||state.balance<20} onClick={()=>action("spend",null,20)}>Potroši 20 simuliranih kredita</button><button className={s.primary} disabled={disabled} onClick={()=>action("renew")}>Simuliraj sledeći obračunski period</button><button disabled={disabled} onClick={()=>action("end")}>Završi simulaciju</button></div>
        <p className={s.small}>Obnova ovde ručno pomera testni datum za mesec dana, ne čeka stvarni obračun.</p>
      </>}
      <h3>Istorija simulacije</h3>
      <div className={s.savedList}>{data.events.length?data.events.map(event=><div className={s.savedItem} key={event.id}><div><strong>{labels[event.action]} · {event.plan.toUpperCase()} · {event.delta>0?"+":""}{event.delta}</strong><small>Stanje: {event.balance_after} · Preneto: {event.rollover} · Period {date(event.period_start)} – {date(event.period_end)}</small></div></div>):<p className={s.small}>Nema testnih promena.</p>}</div>
    </>}
    {pending&&<div className={s.inset}><p>Ponovi identičan zahtev ako odgovor nije potvrđen. Ne dodeljuje kredite dvaput.</p><button disabled={busy||posting} onClick={()=>void send(pending)}>Ponovi isti zahtev</button></div>}
    <div className={s.row}><button disabled={busy||posting} onClick={()=>void load()}>Osveži simulaciju</button></div>
  </section>;
}
