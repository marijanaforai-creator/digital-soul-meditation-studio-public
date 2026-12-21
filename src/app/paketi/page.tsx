import Link from "next/link";
import type { Metadata } from "next";
import { AudioWaveform, ArrowUpRight, Check, Clock3, Headphones, Mic2, Sparkles, Waves } from "lucide-react";
import { PLANNED_PACKAGES,proposedPrice,type PlanId } from "@/lib/membership/catalog";
import { PILOT_SCRIPT_COST,PILOT_VOICE_COST,PILOT_VOICE_LIMIT } from "@/lib/membership/pilot-core";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Paketi i članstvo — Digital Soul Studio",
  description: "Uporedi planirane FREE, BASIC i PRO pakete Digital Soul Studio. Registracija omogućava pristup radnom prostoru; paketi i naplata još nisu aktivirani."
};

const plans = [
  { id:"free", name:"FREE", title:"Upoznaj studio", description:"Za prve korake sa sopstvenim glasom i zvukom.", icon:Sparkles, features:["Lični nalog","Snimanje sopstvenog glasa","Lokalni generator muzike i uvoz podloge","Pauze, efekti i lokalna obrada","Lokalno čuvanje i WAV izvoz"] },
  { id:"basic", name:"BASIC", title:"Stvaraj redovno", description:"Za kreatore koji žele da pretvaraju ideje u audio sadržaj.", icon:Waves, features:["Sve iz FREE paketa","AI pisanje meditacija","AI naracija izabranim glasovima","Zajednički mesečni fond AI kredita"] },
  { id:"pro", name:"PRO", title:"Razvij svoj audio biznis", description:"Za autore koji redovno kreiraju više audio sadržaja.", icon:Headphones, features:["Sve iz BASIC paketa","Tri puta veći planirani fond kredita","AI tekst i naracija za više projekata"] }
] as const satisfies readonly {id:PlanId;name:string;title:string;description:string;icon:typeof Sparkles;features:readonly string[]}[];

const comparison = [
  ["Lični nalog i lokalna obrada", "Da", "Da", "Da"],
  ["Snimanje sopstvenog glasa", "Da", "Da", "Da"],
  ["Lokalno generisanje muzike", "Da", "Da", "Da"],
  ["Čuvanje projekata i WAV izvoz", "Da", "Da", "Da"],
  ["Planirani mesečni AI krediti", ...(["free","basic","pro"] as const).map(id=>String(PLANNED_PACKAGES[id].monthlyCredits))],
  ["AI pisanje meditacije", "—", "Planirano", "Planirano"],
  ["AI naracija odabranim glasovima", "—", "Planirano", "Planirano"],
  ["AI muzika preko spoljnog servisa", "—", "—", "Nije aktivirano"],
  ["Audio-knjige, podkasti i kloniranje glasa", "—", "—", "Budući razvoj"]
];

export default function PlansPage() {
  return <main className={styles.page}>
    <header className={styles.header}>
      <Link href="/za-kreatore" className={styles.brand}><span className={styles.brandMark}><AudioWaveform size={22}/></span><span><strong>Digital Soul</strong><small>CREATIVE STUDIO</small></span></Link>
      <nav aria-label="Glavni meni"><Link href="/za-kreatore#studios">Studiji</Link><Link href="/paketi" className={styles.current} aria-current="page">Paketi</Link><Link href="/prijava" className={styles.workspaceLink}>Prijavi se <ArrowUpRight size={15}/></Link></nav>
    </header>
    <div className={styles.content}>
      <section className={styles.intro}>
        <div className={styles.eyebrow}>PAKETI I ČLANSTVO</div>
        <h1>Prostor za tvoje ideje, <em>na tvom nivou</em></h1>
        <p>Od prve naracije do kompletnog audio projekta. Uporedi planirane mogućnosti i pronađi paket koji odgovara tvom načinu rada.</p>
        <div className={styles.notice}><Clock3 size={17}/><span>FREE lokalni studio je otvoren za testiranje. Cene i kvote BASIC i PRO su predlog za buduće članstvo. Naplata, automatska dodela kredita i javno AI generisanje još nisu aktivirani.</span></div>
      </section>
      <section className={styles.cards} aria-label="Planirani paketi članstva">
        {plans.map(({id,name,title,description,icon:Icon,features})=><article className={`${styles.card} ${name === "BASIC" ? styles.basic : ""}`} key={name}>
          <div className={styles.cardTop}><span className={styles.planIcon}><Icon size={24} strokeWidth={1.6}/></span><span className={styles.planName}>{name}</span></div>
          <h2>{title}</h2><p className={styles.description}>{description}</p>
          <div className={styles.price}><strong>{proposedPrice(id)}</strong><small>{id==="free"?"Besplatna beta":"Predlog mesečne cene"}</small><p className={styles.quota}><strong>{PLANNED_PACKAGES[id].monthlyCredits}</strong> {id==="free"?"uključenih AI kredita":"planiranih AI kredita mesečno"}</p></div>
          <div className={styles.featureHeading}>{name==="FREE"?"Dostupno u beti":"Planirane mogućnosti"}</div>
          <ul>{features.map(feature => <li key={feature}><Check size={16}/><span>{feature}</span></li>)}</ul>
          {name==="FREE"?<Link className={styles.button} href="/moj-studio">Otvori besplatan studio <ArrowUpRight size={16}/></Link>:<div className={styles.availability}><Clock3 size={14}/> Još nije dostupno za aktivaciju</div>}
        </article>)}
      </section>
      <section className={styles.comparison}>
        <div className={styles.eyebrow}>POREĐENJE PAKETA</div>
        <h2>Šta planiramo za svaki nivo</h2>
        <p>Prikaz je informativan; funkcije i limiti nisu konačni.</p>
        <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Tabela planiranih funkcija, može se pomerati vodoravno">
          <table>
            <thead><tr><th scope="col">Funkcija</th><th scope="col">FREE</th><th scope="col">BASIC</th><th scope="col">PRO</th></tr></thead>
            <tbody>{comparison.map(([feature,...values])=><tr key={feature}><th scope="row">{feature}</th>{values.map((value,index)=><td key={index} className={value === "—" ? styles.unavailable : ""}>{value === "Da" ? <span className={styles.yes}><Check size={16}/> <span>Da</span></span> : value}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </section>
      <section className={styles.info}>
        <div><div className={styles.infoIcon}><Mic2 size={24}/></div><h2>Svaki glas ima vlasnika</h2><p>Planiramo izbor dozvoljenih AI glasova i kasnije kloniranje sopstvenog glasa uz potvrdu prava i saglasnost. Privatni glas osnivačice nije deo korisničkih paketa.</p></div>
        <div><div className={styles.infoIcon}><AudioWaveform size={24}/></div><h2>Kako će raditi krediti</h2><p>AI tekst: {PILOT_SCRIPT_COST} kredita po zahtevu. AI glas: {PILOT_VOICE_COST} kredita za do {PILOT_VOICE_LIMIT.toLocaleString("sr-RS")} znakova po zahtevu. Lokalno snimanje, muzika i obrada ne troše AI kredite.</p></div>
      </section>
      <section className={styles.examples}>
        <h2>Koliko AI zahteva pokriva jedan paket?</h2>
        <p>Planirani fond je zajednički. Ovo su odvojeni primeri ako kredite koristiš samo za jednu funkciju.</p>
        <div className={styles.tableWrap}>
          <table><thead><tr><th scope="col">Plan</th><th scope="col">AI tekst</th><th scope="col">AI glas (do {PILOT_VOICE_LIMIT.toLocaleString("sr-RS")} znakova)</th></tr></thead><tbody>
          {(["basic","pro"] as const).map(id=><tr key={id}><th scope="row">{id.toUpperCase()}</th><td>{Math.floor(PLANNED_PACKAGES[id].monthlyCredits/PILOT_SCRIPT_COST)} zahteva</td><td>{Math.floor(PLANNED_PACKAGES[id].monthlyCredits/PILOT_VOICE_COST)} zahteva</td></tr>)}
          </tbody></table>
        </div>
        <p className={styles.future}>AI podloga preko ElevenLabs-a, kloniranje glasa, audio-knjige i podkasti nisu deo aktivne ponude. Konačni uslovi članstva, prenosa kredita i funkcije biće potvrđeni pre prodaje.</p>
      </section>
      <div className={styles.bottom}><div><h2>Upoznaj kreativne studije</h2><p>Pogledaj koje alate pripremamo dok razvijamo članstvo i funkcije generisanja.</p></div><Link href="/za-kreatore#studios" className={styles.button}>Pogledaj studije <ArrowUpRight size={17}/></Link></div>
      <footer className={styles.footer}>© 2026 Digital Soul Studio</footer>
    </div>
  </main>;
}
