import type {Metadata} from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quiz da Prof.ª Sinthia dias | Aprender juntos é mais divertido",
  description: "Quiz ao vivo para transformar a revisão da aula em um jogo de aprendizagem.",
};

export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="pt-BR"><body className="min-h-screen font-sans antialiased">{children}</body></html>;
}
