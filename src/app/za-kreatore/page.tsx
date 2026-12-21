import Link from "next/link";
import { AudioLines, BookOpen, Mic2, Music2, Waves, Podcast, ArrowUpRight, Sparkles, AudioWaveform, ShieldCheck, Clock3 } from "lucide-react";
import styles from "./page.module.css";

const studios = [
  { slug: "audio-book", title: "Audio Book Studio", description: "Pretvori dokumente i knjige u audio izdanje.", icon: BookOpen },
  { slug: "text-to-voice", title: "Text to Voice", description: "Pretvori tekst u prirodan, izražajan govor.", icon: AudioLines },
  { slug: "music", title: "Music Studio", description: "Kreiraj i kombinuj ambijentalne zvuke bez AI kredita.", icon: Music2 },
  { slug: "meditation", title: "Meditation Studio", description: "Kreiraj vođene meditacije i ambijentalni zvuk.", icon: Waves },
  { slug: "podcast", title: "Podcast Studio", description: "Pripremi epizode, naraciju i više glasova.", icon: Podcast },
  { slug: "voice-lab", title: "Voice Lab", description: "Organizuj glasovne profile, saglasnosti i dozvole.", icon: Mic2 }
];

export default function CreatorsPage() {
  return <main className={styles.page}>
    <header className={styles.header}>
      <Link href="/za-kreatore" className={styles.brand}><span className={styles.brandIcon}><AudioWaveform size={21}/></span><span><b>Digital Soul</b><small>CREATIVE STUDIO</small></span></Link>
      <nav><a href="#studios">Studiji</a><a href="#how">Kako funkcioniše</a><Link className={styles.navPlans} href="/paketi">Paketi</Link><Link className={styles.navCta} href="/prijava">Prijavi se <ArrowUpRight size={15}/></Link></nav>
    </header>
    <section className={styles.hero}>
      <div className={styles.heroCopy}>
        <div className={styles.eyebrow}><Sparkles size={13}/> KREATIVNA PLATFORMA ZA STVARAOCE</div>
        <h1>Od prve ideje do <em>gotovog zvuka</em></h1>
        <p>Jedan kreativni prostor za tekst, glas i audio projekte. Digital Soul Studio razvijamo za autore, edukatore, trenere, terapeute i sve koji žele da svoje ideje pretvore u sadržaj.</p>
        <div className={styles.actions}><Link className={styles.primary} href="/registracija">Otvori nalog <ArrowUpRight size={16}/></Link><a className={styles.secondary} href="#studios">Istraži studije</a></div>
        <div className={styles.trust}><span><ShieldCheck size={15}/> Razvoj uz pažnju na prava i saglasnosti</span><span><Clock3 size={15}/> Funkcije se uvode postepeno</span></div>
      </div>
      <div className={styles.preview} aria-label="Ilustrativni prikaz Digital Soul Studio interfejsa">
        <div className={styles.previewTop}><div className={styles.previewBrand}><span><AudioWaveform size={15}/></span> Digital Soul <small>STUDIO</small></div><div className={styles.previewDots}><i/><i/><i/></div></div>
        <div className={styles.previewBody}>
          <aside className={styles.previewSide}><b>RADNI PROSTOR</b><span className={styles.selected}>▦　Pregled</span><span>▣　Moji projekti</span><span>▤　Plan i krediti</span><span>⚙　Podešavanja</span></aside>
          <div className={styles.previewMain}><div className={styles.previewEyebrow}>TVOJ KREATIVNI PROSTOR</div><div className={styles.previewTitle}>Ideje dobijaju <em>glas</em></div><p>Tekst, glas i zvuk postaju kreativni projekti.</p><div className={styles.wave}><AudioWaveform size={48} strokeWidth={1.1}/></div><div className={styles.previewTiles}><span>Audio Book</span><span>Text to Voice</span><span>Music Studio</span><span>Meditation</span><span>Podcast</span><span>Voice Lab</span></div></div>
        </div>
        <div className={styles.previewCaption}>PREGLED KONCEPTA DIGITAL SOUL STUDIO</div>
      </div>
    </section>
    <section className={styles.section} id="studios"><div className={styles.sectionIntro}><div className={styles.eyebrow}>JEDAN PROSTOR · VIŠE MOGUĆNOSTI</div><h2>Izaberi svoj kreativni studio</h2><p>Svaki studio ima svoju namenu. Meditation Studio i Music Studio dostupni su za besplatno testiranje lokalnih alata. Ostali studiji su u pripremi.</p></div>
      <div className={styles.grid}>{studios.map(({slug,title,description,icon:Icon})=><Link href={slug==="meditation"?"/moj-studio":slug==="music"?"/music-studio":`/u-izgradnji/${slug}`} className={styles.card} key={slug}><span className={styles.cardIcon}><Icon size={21}/></span><span className={styles.status}>{slug==="meditation"||slug==="music"?"BESPLATNA BETA":"U IZGRADNJI"}</span><h3>{title}</h3><p>{description}</p><span className={styles.cardFoot}>{slug==="meditation"||slug==="music"?"Otvori studio":"Pogledaj detalje"} <ArrowUpRight size={16}/></span></Link>)}</div>
    </section>
    <section className={styles.planPreview}><div><div className={styles.eyebrow}>PAKETI I ČLANSTVO</div><h2>Pronađi svoj nivo stvaranja</h2><p>Upoznaj planirane FREE, BASIC i PRO pakete. Cene i konačni limiti biće objavljeni nakon testiranja.</p></div><Link href="/paketi" className={styles.secondary}>Pogledaj pakete <ArrowUpRight size={16}/></Link></section>
    <section className={styles.how} id="how"><div><div className={styles.eyebrow}>JASNO I POSTEPENO</div><h2>Platforma raste zajedno sa zajednicom</h2></div><div className={styles.steps}><article><b>01</b><h3>Upoznaj studije</h3><p>Izaberi alat koji odgovara tvojoj ideji i pogledaj šta pripremamo.</p></article><article><b>02</b><h3>Pošalji interesovanje</h3><p>Reci nam šta želiš da kreiraš i ostavi kontakt za obaveštenje.</p></article><article><b>03</b><h3>Prati razvoj</h3><p>Javićemo se kada bude dostupna prilika za testiranje ili rani pristup.</p></article></div></section>
    <section className={styles.contact} id="contact"><div><div className={styles.eyebrow}>BUDI MEĐU PRVIMA</div><h2>Prijavi interesovanje za Digital Soul Studio</h2><p>Izaberi studio koji te zanima. Na stranici studija nalazi se kratka forma za prijavu.</p></div><a className={styles.primary} href="/u-izgradnji/meditation">Pošalji prijavu <ArrowUpRight size={16}/></a></section>
    <footer className={styles.footer}><Link href="/za-kreatore" className={styles.brand}><span className={styles.brandIcon}><AudioWaveform size={18}/></span><span><b>Digital Soul</b><small>CREATIVE STUDIO</small></span></Link><span>© 2026 Digital Soul Studio · Stvaraj sa namerom.</span></footer>
  </main>;
}
