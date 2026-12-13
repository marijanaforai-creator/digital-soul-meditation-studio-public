import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Digital Soul AI Studio",
  description: "Kreativni studio za glas, zvuk, meditacije i audio sadržaj."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sr">
      <body>{children}</body>
    </html>
  );
}
