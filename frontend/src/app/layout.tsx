import { AuthGate } from "../layouts/AuthGate";
import "./globals.css";

export const metadata = { title: "CopiumX | Account", icons: {icon: "/mark.svg"} };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><AuthGate>{children}</AuthGate></body></html>;
}
