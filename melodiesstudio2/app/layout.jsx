// Le studio lui-même est la page public/studio.html ; ce gabarit ne sert qu'aux pages d'erreur de Next.
export const metadata = { title: "Melodies Studio" };
export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body style={{ background: "#0d0e10", color: "#f1ede4", fontFamily: "system-ui, sans-serif" }}>{children}</body>
    </html>
  );
}
