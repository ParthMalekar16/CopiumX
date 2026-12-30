import { Suspense } from "react";
import { AuthGate, AuthLoading } from "../layouts/AuthGate";
import "./globals.css";

export const metadata = { title: "CopiumX | Account", icons: {icon: "/mark.svg"} };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>
    <Suspense fallback={<AuthLoading />}>
      <AuthGate>{children}</AuthGate>
    </Suspense>
  </body></html>;
}
