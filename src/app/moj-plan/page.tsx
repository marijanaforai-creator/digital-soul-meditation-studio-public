import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft,AudioWaveform,CreditCard } from "lucide-react";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import {pilotAvailable,voicePilotAvailable,musicPilotAvailable} from "@/lib/membership/pilot-server";
import { getMembership } from "@/lib/membership/server";
import {PLANNED_PACKAGES,proposedPrice} from "@/lib/membership/catalog";
import s from "../meditation-studio/studio.module.css";

export const dynamic="force-dynamic";
export const metadata={title:"Moj plan i krediti — Digital Soul",robots:{index:false,follow:false}};
const labels:Record<string,string>={manual_test:"Testni krediti",ai_voice:"AI glas",ai_music:"AI muzika",ai_script:"AI pisanje",refund:"Povraćaj kredita",admin_adjust:"Ručna korekcija"};
export default async function MyPlan(){
  const user=await getAuthenticatedUser();
  if(!user)redirect("/prijava");
  const m=await getMembership(user.id);
  const script=pilotAvailable(user.id),voice=voicePilotAvailable(user.id),music=musicPilotAvailable(user.id),pilot=script||voice||music;
  return <main className={s.page}>
    <header className={s.header}><Link href="/radni-prostor"><ArrowLeft size={17}/> Radni prostor</Link><span><AudioWaveform size={22}/> Digital Soul Studio</span></header>
    <div className={s.wrap}>
      <div className={s.heading}><div className={s.overline}><CreditCard size={14}/> MOJ NALOG</div><h1>Moj plan i <em>krediti</em></h1><p>Pregled raspoloživih kredita i evidentiranih promena.</p></div>
      <div className={s.grid}><section className={s.card}><h2>Trenutni testni plan: {m.available?m.plan.toUpperCase():"—"}</h2>{m.available&&<div className={s.inset}><h3>Predlog članstva</h3><p>{proposedPrice(m.plan)} {m.plan==="free"?"· besplatan lokalni studio": "mesečno · "+PLANNED_PACKAGES[m.plan].monthlyCredits+" planiranih AI kredita"}</p><p>Ovo je informativna kvota, ne stanje kredita. Dodela mesečne kvote i naplata još nisu aktivirane.</p></div>}<p>Besplatna beta omogućava snimanje i lokalnu audio obradu bez kredita. {pilot?"Samo tvoj vlasnički nalog trenutno može testirati povezane AI alate.":"Naplata i AI generisanje za korisnike još nisu aktivirani."}</p><div className={s.row}><Link className={s.primary} href="/moj-studio">Otvori moj studio</Link><Link href="/paketi">Uporedi planirane pakete</Link></div></section>
      <section className={s.card}><h2>Raspoloživi krediti</h2><p style={{fontSize:"2rem",color:"var(--gold2)",fontWeight:600}}>{m.credits===null?"—":m.credits.toLocaleString("sr-RS")}</p><p>{m.available?(pilot?"Stanje iz baze. "+(script?"AI pisanje: 10. ":"")+(voice?"AI glas: 20. ":"")+(music?"AI muzika: 30/60/120 prema trajanju. ":"")+"Ovo su interni testni krediti; kupovina nije aktivirana.":"Stanje iz baze. Krediti se još ne mogu kupiti niti koristiti za AI."):"Evidencija još nije dostupna. Nepoznato stanje nije prikazano kao nula."}</p></section></div>
      <section className={s.card} style={{marginTop:24}}><h2>Istorija kredita</h2>{!m.available?<p>Evidencija čeka povezivanje.</p>:m.history.length===0?<p>Još nema promena.</p>:<div className={s.savedList}>{m.history.map(e=><div key={e.id} className={s.savedItem}><div><strong>{labels[e.kind]??"Promena kredita"} · {e.delta>0?"+":""}{e.delta}</strong><small>{new Date(e.created_at).toLocaleString("sr-RS")} · stanje: {e.balance_after}</small></div></div>)}</div>}</section>
    </div>
  </main>;
}
