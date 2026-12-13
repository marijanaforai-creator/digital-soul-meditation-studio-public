"use client";
import { FormEvent, useState } from "react";
import styles from "./page.module.css";

export default function LeadForm({studio}:{studio:string}) {
  const [status,setStatus]=useState<"idle"|"sending"|"success"|"error">("idle");
  const [message,setMessage]=useState("");
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setStatus("sending");setMessage("");
    const formElement=event.currentTarget;
    const form=new FormData(formElement);
    const payload={name:String(form.get("name")||""),email:String(form.get("email")||""),studio,message:String(form.get("message")||"")};
    try{
      const response=await fetch("/api/leads",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"Prijava trenutno nije poslata.");
      setStatus("success");formElement.reset();
    }catch(error){setStatus("error");setMessage(error instanceof Error?error.message:"Došlo je do greške. Pokušajte ponovo.");}
  }
  return <form className={styles.form} onSubmit={submit}>
    <h2>Prijavi interesovanje</h2><p>Popuni kratku formu. Podatke koristimo samo da bismo odgovorili na tvoje interesovanje za ovaj studio.</p>
    <label>Ime i prezime<input name="name" required minLength={2} maxLength={100} placeholder="Kako da te oslovimo"/></label>
    <label>Email adresa<input name="email" type="email" required maxLength={254} placeholder="ime@email.com"/></label>
    <label>Šta želiš da kreiraš? <span>(opciono)</span><textarea name="message" rows={3} maxLength={1200} placeholder="Ukratko opiši svoju ideju"/></label>
    <button disabled={status==="sending"}>{status==="sending"?"Slanje prijave…":"Pošalji prijavu"}</button>
    {status==="success"&&<div className={styles.success} role="status">Hvala na interesovanju! Prijava je uspešno sačuvana.</div>}
    {status==="error"&&<div className={styles.error} role="alert">{message}</div>}
    <small>Slanjem forme saglašavaš se da te kontaktiramo povodom ovog studija.</small>
  </form>;
}
