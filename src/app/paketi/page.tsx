import Link from "next/link";
import type { Metadata } from "next";
import { AudioWaveform, ArrowUpRight, Check, Clock3, Headphones, Mic2, Sparkles, Waves } from "lucide-react";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Paketi i članstvo — Digital Soul Studio",
  description: "Uporedi planirane FREE, BASIC i PRO pakete Digital Soul Studio. Registracija omogućava pristup radnom prostoru; paketi i naplata još nisu aktivirani."
};

const plans = [
  { name: "FREE", title: "Upoznaj studio", description: "Za prve korake sa sopstvenim glasom i zvukom.", price: "Besplatan pristup", period: "besplatna beta", icon: Sparkles, features: ["Lični nalog", "Snimanje sopstvenog glasa", "Uvoz muzike i lokalna obrada", "Čuvanje na uređaju i WAV izvoz"] },
  { name: "BASIC", title: "Stvaraj redovno", description: "Za kreatore koji žele da pretvaraju ideje u audio sadržaj.", price: "Cena uskoro", period: "mesečni paket u pripremi", icon: Waves, features: ["Funkcije iz FREE paketa", "Veći broj kredita", "Text to Voice", "Kreiranje meditacija", "Čuvanje i preuzimanje audio projekata"] },
  { name: "PRO", title: "Razvij svoj audio biznis", description: "Za autore i kreatore sa zahtevnijim projektima.", price: "Cena uskoro", period: "mesečni paket u pripremi", icon: Headphones, features: ["Funkcije iz BASIC paketa", "Veći obim generisanja", "Audio-knjige i podkasti", "Napredni muzički i glasovni alati", "Kloniranje sopstvenog glasa uz saglasnost"] }
];

const comparison = [
  ["Lični korisnički nalog", "Da", "Da", "Da"],
  ["AI glasovi i probna naracija", "U pripremi", "Da", "Da"],
  ["Krediti", "Nisu aktivirani", "Mesečni", "Veći mesečni paket"],
  ["Meditation Studio · lokalna obrada", "Da", "Da", "Da"],
  ["Lokalno čuvanje audio projekata", "Da", "Da", "Da"],
  ["Audio-knjige i podkasti", "—", "—", "Da"],
  ["Dodatni muzički alati", "—", "—", "Da"],
  ["Kloniranje sopstvenog glasa uz saglasnost", "—", "—", "Da"]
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
        <div className={styles.notice}><Clock3 size={17}/><span>FREE lokalni studio je otvoren za testiranje. Plaćeni paketi su u pripremi. Konačne cene, količine kredita i dostupne funkcije biće potvrđene pre aktivacije paketa i naplate.</span></div>
      </section>
      <section className={styles.cards} aria-label="Planirani paketi članstva">
        {plans.map(({name,title,description,price,period,icon:Icon,features})=><article className={`${styles.card} ${name === "BASIC" ? styles.basic : ""}`} key={name}>
          <div className={styles.cardTop}><span className={styles.planIcon}><Icon size={24} strokeWidth={1.6}/></span><span className={styles.planName}>{name}</span></div>
          <h2>{title}</h2><p className={styles.description}>{description}</p>
          <div className={styles.price}><strong>{price}</strong><small>{period}</small></div>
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
        <div><div className={styles.infoIcon}><AudioWaveform size={24}/></div><h2>Kako će raditi krediti</h2><p>Krediti će se koristiti pri generisanju glasa i zvuka. Pre aktivacije paketa, korisnik će moći da vidi cenu, raspoložive kredite i ograničenja svog plana.</p></div>
      </section>
      <div className={styles.bottom}><div><h2>Upoznaj kreativne studije</h2><p>Pogledaj koje alate pripremamo dok razvijamo članstvo i funkcije generisanja.</p></div><Link href="/za-kreatore#studios" className={styles.button}>Pogledaj studije <ArrowUpRight size={17}/></Link></div>
      <footer className={styles.footer}>© 2026 Digital Soul Studio</footer>
    </div>
  </main>;
}
