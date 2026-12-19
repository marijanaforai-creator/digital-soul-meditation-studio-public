"use client";

import { useState } from "react";
import {
  AudioLines, BookOpen, Mic2, Music2, Waves, Podcast, AudioWaveform,
  LayoutDashboard, FolderKanban, CreditCard, Settings, Search, Bell,
  Plus, ArrowUpRight, Sparkles, Headphones, Menu, X
} from "lucide-react";

const studios = [
  { title: "Audio Book Studio", description: "Pretvori dokumente i knjige u audio izdanje.", icon: BookOpen, tag: "Uskoro dostupno" },
  { title: "Text to Voice", description: "Pretvori tekst u prirodan govor.", icon: AudioLines, tag: "Uskoro dostupno" },
  { title: "Music Studio", description: "Razvij muzičke ideje i zvučne atmosfere.", icon: Music2, tag: "Uskoro dostupno" },
  { title: "Meditation Studio", description: "Kreiraj vođene meditacije i ambijentalni zvuk.", icon: Waves, tag: "Uskoro dostupno" },
  { title: "Podcast Studio", description: "Pripremi epizode, naraciju i više glasova.", icon: Podcast, tag: "Uskoro dostupno" },
  { title: "Voice Lab", description: "Pripremi i generiši naraciju svojim glasom u privatnoj probnoj verziji.", icon: Mic2, tag: "Privatna proba" }
];

const navigation = [
  { label: "Pregled", icon: LayoutDashboard, active: true },
  { label: "Moji projekti", icon: FolderKanban },
  { label: "Paketi i krediti", icon: CreditCard, href: "/paketi" },
  { label: "Podešavanja", icon: Settings }
];

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <main className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><AudioWaveform size={23} /></div>
          <div><strong>Digital Soul</strong><span>AI STUDIO</span></div>
          <button className="mobile-close" onClick={() => setMenuOpen(false)} aria-label="Zatvori meni"><X /></button>
        </div>
        <div className="workspace-label">RADNI PROSTOR</div>
        <nav className="side-nav">
          {navigation.map((item) => {
            const Icon = item.icon;
            return <a className={item.active ? "nav-item active" : "nav-item"} href={item.href ?? "#"} key={item.label} onClick={(e) => { if (!item.href) e.preventDefault(); }}><Icon size={18} /><span>{item.label}</span>{item.active && <span className="active-dot" />}</a>;
          })}
          <a className="nav-item" href="/voice-lab"><Mic2 size={18}/><span>Voice Lab</span></a>
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><Sparkles size={18} /><strong>Tvoja kreativna ideja počinje ovde</strong><span>Jedan prostor za sve tvoje audio projekte.</span></div>
          <div className="profile"><div className="avatar">DS</div><div><strong>Digital Soul</strong><span>Workspace</span></div><Settings size={17} /></div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" onClick={() => setMenuOpen(false)} aria-label="Zatvori meni" />}
      <section className="main-panel">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Otvori meni"><Menu /></button>
          <div className="breadcrumb">Digital Soul <span>/</span> Pregled</div>
          <div className="top-actions"><a href="/za-kreatore" style={{ color: "var(--gold)", fontSize: 11, textDecoration: "none", marginRight: 8 }}>Za kreatore</a><button className="icon-button" aria-label="Pretraga"><Search size={18} /></button><button className="icon-button notification" aria-label="Obaveštenja"><Bell size={18} /></button><div className="top-avatar">DS</div></div>
        </header>

        <div className="content">
          <section className="welcome">
            <div className="welcome-copy"><div className="eyebrow"><span /> TVOJ KREATIVNI PROSTOR</div><h1>Ideje dobijaju <em>glas</em></h1><p>Dobrodošli u Digital Soul Studio — mesto gde tekst, glas i zvuk postaju gotovi kreativni projekti.</p><button className="primary-button" onClick={() => document.getElementById("studios")?.scrollIntoView({ behavior: "smooth" })}><Plus size={17} /> Započni novi projekat</button></div>
            <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="hero-disc"><AudioWaveform size={66} strokeWidth={1.1} /></div><span className="spark spark-a">✦</span><span className="spark spark-b">✧</span><span className="hero-caption">CREATE · INSPIRE · SHARE</span></div>
          </section>

          <section className="stats">
            <div className="stat-card"><span>MOJI PROJEKTI</span><strong>—</strong><small>Prostor za tvoje kreacije</small></div>
            <div className="stat-card"><span>VREME KREIRANJA</span><strong>—</strong><small>Tvoj kreativni pregled</small></div>
            <div className="stat-card"><span>DOSTUPNI KREDITI</span><strong>—</strong><small>Biće prikazani nakon prijave</small></div>
          </section>

          <section className="studio-section" id="studios">
            <div className="section-heading"><div><div className="eyebrow">ISTRAŽI MOGUĆNOSTI</div><h2>Tvoji kreativni studiji</h2><p>Izaberi prostor u kome želiš da stvaraš.</p></div><button className="text-button">Svi alati <ArrowUpRight size={16} /></button></div>
            <div className="studio-grid">{studios.map((studio) => { const Icon = studio.icon; return <article className="studio-card" key={studio.title}><div className="studio-icon"><Icon size={21} /></div><span className="studio-tag">{studio.tag}</span><h3>{studio.title}</h3><p>{studio.description}</p>{studio.title === "Voice Lab" ? <a href="/voice-lab" className="card-foot" style={{color:"var(--gold2)",textDecoration:"none"}}><span>Otvori privatni studio</span><ArrowUpRight size={17}/></a> : <div className="card-foot"><span>U pripremi</span><ArrowUpRight size={17} /></div>}</article>; })}</div>
          </section>

          <section className="bottom-note"><div className="note-icon"><Headphones size={20} /></div><div><strong>Jedna platforma. Mnogo kreativnih mogućnosti.</strong><p>Ovo je početna verzija radnog prostora. Funkcije će se uključivati postepeno, nakon povezivanja servisa i testiranja.</p></div></section>
          <footer>© 2026 Digital Soul Studio <span>Stvaraj sa namerom.</span></footer>
        </div>
      </section>
    </main>
  );
}
