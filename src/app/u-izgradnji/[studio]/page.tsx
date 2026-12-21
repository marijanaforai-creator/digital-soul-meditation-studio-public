import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { AudioWaveform, ArrowLeft, Clock3, Sparkles } from "lucide-react";
import LeadForm from "./lead-form";
import styles from "./page.module.css";

const studios: Record<string,{title:string;description:string}> = {
  "audio-book": {title:"Audio Book Studio",description:"Pretvaranje knjiga, dokumenata i dužih tekstova u audio izdanja."},
  "text-to-voice": {title:"Text to Voice",description:"Pretvaranje teksta u prirodan govor uz izbor glasa i načina naracije."},
  music: {title:"Music Studio",description:"Kreiranje muzičkih ideja, podloga i zvučnih atmosfera."},
  meditation: {title:"Meditation Studio",description:"Kreiranje vođenih meditacija, opuštajućih naracija i ambijentalnog zvuka."},
  podcast: {title:"Podcast Studio",description:"Priprema podcast epizoda, naracije, razgovora i više glasova."},
  "voice-lab": {title:"Voice Lab",description:"Organizacija glasovnih profila, dozvola i saglasnosti za korišćenje glasa."}
};

export function generateStaticParams(){return Object.keys(studios).map(studio=>({studio}));}

export default async function StudioComingSoon({params}:{params:Promise<{studio:string}>}) {
  const {studio}=await params;
  if(studio==="music")redirect("/music-studio");
  const item=studios[studio];
  if(!item) notFound();
  return <main className={styles.page}>
    <header className={styles.header}><Link href="/za-kreatore" className={styles.brand}><span><AudioWaveform size={20}/></span><b>Digital Soul</b><small>CREATIVE STUDIO</small></Link><Link href="/za-kreatore" className={styles.back}><ArrowLeft size={15}/> Svi studiji</Link></header>
    <section className={styles.content}>
      <div className={styles.icon}><Sparkles size={25}/></div><div className={styles.eyebrow}><Clock3 size={13}/> STUDIO JE U IZGRADNJI</div>
      <h1>{item.title}</h1><p className={styles.description}>{item.description}</p>
      <div className={styles.notice}>Pažljivo pripremamo ovaj studio. Ostavite kontakt i obavestićemo vas kada bude dostupan rani pristup ili testiranje.</div>
      <LeadForm studio={item.title}/>
      <Link href="/za-kreatore" className={styles.backBottom}><ArrowLeft size={15}/> Nazad na pregled svih studija</Link>
    </section>
    <footer>© 2026 Digital Soul Studio · Stvaraj sa namerom.</footer>
  </main>;
}
