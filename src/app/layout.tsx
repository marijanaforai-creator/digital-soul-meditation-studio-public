import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Digital Soul Studio — Kreativna platforma za stvaraoce",
  description: "Jedan kreativni prostor za tekst, glas i audio projekte. Upoznajte Digital Soul Studio i prijavite interesovanje za rani pristup."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sr">
      <body>{children}</body>
    </html>
  );
}
