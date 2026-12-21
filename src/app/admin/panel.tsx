"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Users,RefreshCw,ChevronLeft,ChevronRight,ShieldCheck,CreditCard,History} from "lucide-react";
import {ADMIN_ADJUST_MAX,creditLabels,validateAdminMutation,type AdminSnapshot,type AdminMutation} from "@/lib/membership/admin-core";
import {PLANNED_PACKAGES,proposedPrice} from "@/lib/membership/catalog";
import s from "../meditation-studio/studio.module.css";
import a from "./admin.module.css";
import MembershipTest from "./membership-test";
import UsageReportPanel from "./usage-report";

const fmt=(n:number)=>n.toLocaleString("sr-RS");
const date=(v:string)=>new Date(v).toLocaleString("sr-RS");
const signed=(n:number)=>n>0?"+"+fmt(n):fmt(n);
export default function AdminPanel(){
  const [snapshot,setSnapshot]=useState<AdminSnapshot|null>(null);
  const [busy,setBusy]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [query,setQuery]=useState(""),[operation,setOperation]=useState("add"),[amount,setAmount]=useState("10"),[plan,setPlan]=useState("basic"),[reason,setReason]=useState("");
  const [pending,setPending]=useState<AdminMutation|null>(null);
  const [posting,setPosting]=useState(false);
  const active=useRef<AbortController|null>(null),postLock=useRef(false);
  const load=useCallback(async(page:number,user?:string)=>{
    active.current?.abort();const controller=new AbortController();active.current=controller;
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/studio-admin?"+new URLSearchParams({page:String(page),...(user?{user}:{})}),{cache:"no-store",signal:controller.signal});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error??"Pregled nije dostupan.");
      if(!controller.signal.aborted)setSnapshot(data);
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Pregled nije dostupan.");}
    finally{if(!controller.signal.aborted)setBusy(false);}
  },[]);
  useEffect(()=>{void load(1);return ()=>active.current?.abort();},[load]);
  const detail=snapshot?.detail;
  const controlsLocked=busy||posting||!!pending;
  const selectUser=(user:string)=>{setReason("");setNotice("");void load(snapshot?.page??1,user);};
  async function submit(input?:AdminMutation){
    if(postLock.current||busy||!detail||!snapshot?.migrationReady)return;
    const request=input??validateAdminMutation({userId:detail.user.id,requestId:crypto.randomUUID(),delta:operation==="plan"?0:operation==="subtract"?-Number(amount):Number(amount),plan:operation==="plan"?plan:null,reason});
    if(!request||(operation!=="plan"&&!input&&(!/^\d+$/.test(amount)||Number(amount)<1||Number(amount)>ADMIN_ADJUST_MAX))){setError("Unesi pozitivan ceo broj kredita i razlog od 3 do 200 znakova.");return;}
    if(!input&&!window.confirm("Potvrdi testnu promenu za "+detail.user.email+": "+(request.plan?request.plan.toUpperCase():signed(request.delta)+" kredita")+". Ova promena ne uključuje naplatu."))return;
    postLock.current=true;setPosting(true);setPending(request);setNotice("");setError("");
    try{
      const response=await fetch("/api/studio-admin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request)});
      const data=await response.json();
      if(!response.ok){
        if(response.status===422||response.status===400){setPending(null);setError(data.error??"Promena nije primenjena.");return;}
        throw new Error(data.error??"Promena nije potvrđena.");
      }
      if(typeof data.applied!=="boolean")throw new Error("Promena nije potvrđena.");
      setPending(null);setReason("");
      setNotice(data.applied?"Promena je upisana u bazu.":"Isti zahtev je već evidentiran; nije ponovljen.");
      await load(snapshot.page,request.userId);
    }catch(e){setError(e instanceof Error?e.message:"Promena nije potvrđena. Ponovi isti zahtev.");}
    finally{setPosting(false);postLock.current=false;}
  }
  return <>
    <div className={a.safety}><ShieldCheck size={19}/><div><strong>Vlasnički testni režim</strong><p>Promena paketa ili kredita ne aktivira naplatu niti AI generisanje za druge korisnike.</p></div></div>
    {snapshot&&!snapshot.migrationReady&&<p className={s.error}>Pregled je dostupan, ali korekcije čekaju instalaciju SQL datoteke <strong>studio-admin.sql</strong> u Supabase projektu.</p>}
    {error&&<p role="alert" className={s.error}>{error}</p>}
    {notice&&<p role="status" className={a.success}>{notice}</p>}
    <UsageReportPanel selectedId={detail?.user.id} selectedEmail={detail?.user.email}/>
    <div className={a.columns}>
      <section className={s.card}>
        <div className={s.cardHead}><div className={s.icon}><Users size={20}/></div><div><h2>Korisnički nalozi</h2><p>Do 25 naloga po strani</p></div></div>
        <label>Pretraži na ovoj strani<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="E-pošta ili ID korisnika" /></label>
        <div className={s.row}><button disabled={busy||posting} onClick={()=>load(snapshot?.page??1,detail?.user.id)}><RefreshCw size={15}/> Osveži</button></div>
        {busy&&<p role="status" className={s.status}>Učitavanje baze…</p>}
        <div className={a.users}>
          {snapshot?.users.filter(u=>(u.email+" "+u.id).toLowerCase().includes(query.toLowerCase().trim())).map(u=><button className={a.user} key={u.id} aria-pressed={detail?.user.id===u.id} disabled={controlsLocked} onClick={()=>selectUser(u.id)}><div><strong>{u.email}</strong><small>{u.plan.toUpperCase()} · {date(u.created_at)}</small></div><span>{fmt(u.balance)}</span></button>)}
          {snapshot&&!snapshot.users.filter(u=>(u.email+" "+u.id).toLowerCase().includes(query.toLowerCase().trim())).length&&<p className={s.small}>Nema naloga na ovoj strani.</p>}
        </div>
        <div className={s.row}><button disabled={controlsLocked||!snapshot||snapshot.page<=1} onClick={()=>{setQuery("");void load(snapshot!.page-1);}}><ChevronLeft size={16}/> Prethodna</button><span className={s.small}>Strana {snapshot?.page??1}</span><button disabled={controlsLocked||!snapshot?.hasNext} onClick={()=>{setQuery("");void load(snapshot!.page+1);}}>Sledeća <ChevronRight size={16}/></button></div>
      </section>
      <div className={a.right}>
        <section className={s.card}>
          <div className={s.cardHead}><div className={s.icon}><CreditCard size={20}/></div><div><h2>Upravljanje nalogom</h2><p>Izaberi korisnika iz liste</p></div></div>
          {!detail?<p className={s.small}>Izaberi nalog da vidiš stanje, paket i istoriju.</p>:<>
            <div className={a.account}><strong>{detail.user.email}</strong><small>{detail.user.id}</small><div className={a.stats}><div><span>Trenutni paket</span><strong>{detail.user.plan.toUpperCase()}</strong></div><div><span>Testni krediti</span><strong>{fmt(detail.user.balance)}</strong></div></div><p className={s.small}>Predlog članstva: {proposedPrice(detail.user.plan)} mesečno · {fmt(PLANNED_PACKAGES[detail.user.plan].monthlyCredits)} planiranih AI kredita. Promena testnog paketa ne dodeljuje tu kvotu automatski.</p></div>
            <form onSubmit={e=>{e.preventDefault();void submit();}}>
              <fieldset className={a.fields} disabled={controlsLocked||!snapshot?.migrationReady}>
                <label>Vrsta promene<select value={operation} onChange={e=>setOperation(e.target.value)}><option value="add">Dodaj kredite</option><option value="subtract">Oduzmi kredite</option><option value="plan">Dodeli testni paket</option></select></label>
                {operation==="plan"?<label>Testni paket<select value={plan} onChange={e=>setPlan(e.target.value)}><option value="free">FREE</option><option value="basic">BASIC</option><option value="pro">PRO</option></select></label>:<label>Broj kredita<input type="number" min={1} max={ADMIN_ADJUST_MAX} step={1} required value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
                <label>Razlog promene<textarea required minLength={3} maxLength={200} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Npr. test korisničkog naloga"/></label>
                <button className={s.primary} type="submit">Potvrdi promenu</button>
              </fieldset>
            </form>
            {pending&&<div className={s.inset}><p>Zahtev je sačuvan za bezbedno ponavljanje. Isti identifikator sprečava dvostruku korekciju.</p><button disabled={posting||busy} onClick={()=>submit(pending)}>{posting?"Upisivanje…":"Ponovi isti zahtev"}</button></div>}
          </>}
        </section>
        {detail&&<>
        <MembershipTest key={detail.user.id} userId={detail.user.id}/>
        <section className={s.card}><div className={s.cardHead}><div className={s.icon}><History size={20}/></div><div><h2>Istorija kredita</h2><p>Poslednjih 30 promena</p></div></div><div className={s.savedList}>{detail.ledger.length?detail.ledger.map(e=><div className={s.savedItem} key={e.id}><div><strong>{creditLabels[e.kind]??"Promena"} · {signed(e.delta)}</strong><small>{date(e.created_at)} · stanje: {fmt(e.balance_after)}</small></div></div>):<p className={s.small}>Nema promena kredita.</p>}</div></section>
        <section className={s.card}><h2>Administratorske promene</h2><div className={s.savedList}>{detail.audit.length?detail.audit.map(e=><div className={s.savedItem} key={e.id}><div><strong>{e.previous_plan.toUpperCase()} → {e.new_plan.toUpperCase()} · {signed(e.delta)}</strong><small>{fmt(e.previous_balance)} → {fmt(e.balance_after)} kredita · {date(e.created_at)}</small><p className={s.small}>{e.reason}</p></div></div>):<p className={s.small}>Još nema evidentiranih administratorskih promena.</p>}</div></section>
        </>}
      </div>
    </div>
  </>;
}
