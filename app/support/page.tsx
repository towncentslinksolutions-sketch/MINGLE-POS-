"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Headset, MessageCircle, Phone, Mail, Building2, ShieldCheck, ExternalLink } from "lucide-react";

type BusinessSupport = { name: string; phone: string; email: string; whatsapp: string };
const MAIN = {
  whatsapp: "+254703808556",
  email: "muchuinicholas2021@gmail.com",
  calls: ["+254703808556", "+254757215070"]
};
const cleanPhone = (value: string) => value.replace(/[^\d+]/g, "");
const card: React.CSSProperties = { background: "#fff", border: "1px solid #e7ebf2", borderRadius: 14, padding: 20 };
const action: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, borderRadius: 9, padding: "10px 13px", background: "#f1f5fb", color: "#172033", textDecoration: "none", fontSize: 13, fontWeight: 650, margin: "8px 8px 0 0" };

export default function SupportPage() {
  const [business, setBusiness] = useState<BusinessSupport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/support/contacts", { cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load business support contacts.");
        if (active) setBusiness(data.business || null);
      })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Unable to load support contacts."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <main style={{ minHeight: "100vh", background: "#f5f7fb", color: "#182230", padding: "24px 16px", fontFamily: "Inter, Arial, sans-serif" }}>
    <div style={{ maxWidth: 820, margin: "0 auto" }}>
      <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#635bdb", textDecoration: "none", fontSize: 13, marginBottom: 22 }}>
        <ArrowLeft size={17} /> Back to dashboard
      </Link>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
        <div style={{ width: 46, height: 46, borderRadius: 13, background: "#e9edff", color: "#5148c9", display: "grid", placeItems: "center" }}><Headset size={24} /></div>
        <div><h1 style={{ fontSize: 27, margin: 0 }}>Support & Help Centre</h1><p style={{ color: "#778294", margin: "5px 0 0", fontSize: 14 }}>Get technical assistance for your business and MINGLE POS.</p></div>
      </div>

      <section style={{ ...card, marginTop: 22 }}>
        <h2 style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 18, margin: "0 0 8px" }}><Building2 size={19} /> Business technical support</h2>
        <p style={{ color: "#687589", fontSize: 13, lineHeight: 1.6, marginTop: 0 }}>Contact your own business support team for help with store operations, employees, stock, sales and business-specific settings. These details are managed by your business owner in Business Settings.</p>
        {loading ? <p style={{ color: "#687589", fontSize: 13 }}>Loading your business support contacts…</p> : error ? <p role="alert" style={{ color: "#a52d2d", fontSize: 13 }}>{error}</p> : business && (business.phone || business.email || business.whatsapp) ? <>
          <strong>{business.name}</strong><div>
            {business.phone && <a style={action} href={`tel:${cleanPhone(business.phone)}`}><Phone size={16} /> Call {business.phone}</a>}
            {business.email && <a style={action} href={`mailto:${business.email}`}><Mail size={16} /> Email support</a>}
            {business.whatsapp && <a style={action} target="_blank" rel="noreferrer" href={`https://wa.me/${cleanPhone(business.whatsapp).replace(/^\+/, "")}`}><MessageCircle size={16} /> WhatsApp support</a>}
          </div>
        </> : <p style={{ color: "#687589", fontSize: 13, marginBottom: 0 }}>Your business owner has not added support contacts yet. Ask the owner to update the Customer support contacts section in Business Settings.</p>}
      </section>

      <section style={{ ...card, marginTop: 16, borderColor: "#dbe3ff" }}>
        <h2 style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 18, margin: "0 0 8px" }}><ShieldCheck size={20} color="#5148c9" /> MINGLE POS Main Support</h2>
        <p style={{ color: "#687589", fontSize: 13, lineHeight: 1.6, marginTop: 0 }}>Contact the MINGLE POS platform owner directly for platform errors, account access, business approval, payment integration and other MINGLE POS technical issues.</p>
        <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
          <div><strong style={{ fontSize: 13 }}>WhatsApp</strong><div><a style={action} href="https://wa.me/254703808556" target="_blank" rel="noreferrer"><MessageCircle size={16} /> +254703808556 <ExternalLink size={13} /></a></div></div>
          <div><strong style={{ fontSize: 13 }}>Email</strong><div><a style={action} href="mailto:muchuinicholas2021@gmail.com"><Mail size={16} /> muchuinicholas2021@gmail.com</a></div></div>
          <div><strong style={{ fontSize: 13 }}>Call</strong><div>{MAIN.calls.map(number => <a key={number} style={action} href={`tel:${number}`}><Phone size={16} /> {number}</a>)}</div></div>
        </div>
      </section>
      <p style={{ color: "#8993a3", fontSize: 12, textAlign: "center", marginTop: 20 }}>MINGLE POS · Support & Help Centre</p>
    </div>
  </main>;
}
