import Link from "next/link";
import { AudioWaveform, ArrowLeft, ArrowRight, LockKeyhole } from "lucide-react";
import { signIn, signUp } from "./actions";
import { getSupabaseConfig } from "@/lib/supabase/config";
import styles from "./auth.module.css";

const messages: Record<string, string> = {
  potvrda: "Proveri svoj mejl. Ako je registracija prihvaćena, stići će ti veza za potvrdu naloga. Otvori je u istom pregledaču.",
  odjavljena: "Odjavljena si sa naloga.",
  podaci: "Proveri unete podatke. Za registraciju je potrebna lozinka od najmanje 10 znakova i njena potvrda.",
  neuspesna: "Zahtev nije završen. Proveri podatke, potvrdu mejla i pokušaj kasnije.",
  podesavanje: "Prijavljivanje još nije podešeno.",
  link: "Veza za potvrdu naloga nije važeća ili je istekla. Proveri mejl i pokušaj ponovo.",
  vlasnik: "Ovaj privatni studio dostupan je samo vlasniku aplikacije."
};

export default function SignInForm({ signup, message }: { signup: boolean; message?: string }) {
  const configured = Boolean(getSupabaseConfig());
  const notice = typeof message === "string" && Object.prototype.hasOwnProperty.call(messages, message) ? messages[message] : undefined;
  return <main className={styles.page}>
    <header className={styles.header}><Link href="/za-kreatore" className={styles.brand}><span><AudioWaveform size={23}/></span><span><strong>Digital Soul</strong><small>CREATIVE STUDIO</small></span></Link><Link className={styles.back} href="/paketi"><ArrowLeft size={15}/> Pogledaj pakete</Link></header>
    <section className={styles.content}>
      <div className={styles.intro}><div className={styles.visual}><AudioWaveform size={78} strokeWidth={1}/></div><h1>Ideje dobijaju <em>glas</em></h1><p>Kreativni radni prostor za tvoje meditacije, naracije i audio projekte.</p><p className={styles.note}><LockKeyhole size={17}/> Tvoj nalog je ličan. Generisanje i paketi će biti aktivirani nakon testiranja.</p></div>
      <div className={styles.panel}>
        <nav className={styles.tabs} aria-label="Pristup nalogu"><Link className={!signup ? styles.active : ""} aria-current={!signup ? "page" : undefined} href="/prijava">Prijava</Link><Link className={signup ? styles.active : ""} aria-current={signup ? "page" : undefined} href="/registracija">Registracija</Link></nav>
        <h2>{signup ? "Otvori svoj nalog" : "Dobro došla nazad"}</h2>
        <p>{signup ? "Napravi korisnički nalog. Kupovina paketa još nije dostupna." : "Prijavi se za pristup svom radnom prostoru."}</p>
        {notice && <div role={message === "potvrda" || message === "odjavljena" ? "status" : "alert"} className={styles.message}>{notice}</div>}
        {!configured && <p className={styles.message}>Čekamo završetak povezivanja Supabase servisa.</p>}
        <form action={signup ? signUp : signIn} className={styles.form}>
          <label htmlFor="auth-email">Email adresa</label><input name="email" id="auth-email" type="email" autoComplete="email" required maxLength={254} placeholder="ime@primer.com" disabled={!configured}/>
          <label htmlFor="auth-password">Lozinka</label><input name="password" id="auth-password" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={signup ? 10 : undefined} maxLength={256} placeholder={signup ? "Najmanje 10 znakova" : "Unesi lozinku"} disabled={!configured}/>
          {signup && <><label htmlFor="auth-confirm">Potvrdi lozinku</label><input name="confirmPassword" id="auth-confirm" type="password" autoComplete="new-password" required minLength={10} maxLength={256} disabled={!configured}/></>}
          <button type="submit" disabled={!configured}>{signup ? "Kreiraj nalog" : "Prijavi se"}<ArrowRight size={17}/></button>
        </form>
        <p className={styles.footerText}>{signup ? "Već imaš nalog?" : "Nemaš nalog?"} <Link href={signup ? "/prijava" : "/registracija"}>{signup ? "Prijavi se" : "Registruj se"}</Link></p>
      </div>
    </section>
  </main>;
}
