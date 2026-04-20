import type { Metadata } from "next";
import "./globals.css";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import SessionProvider from "@/components/SessionProvider";
import Navigation from "@/components/Navigation";

export const metadata: Metadata = {
  title: "Semantic Model Builder",
  description: "Build and manage Power BI semantic models from the web",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getServerSession(authOptions);

  return (
    <html lang="en">
      <body>
        <SessionProvider session={session}>
          {session && <Navigation />}
          <main>{children}</main>
        </SessionProvider>
      </body>
    </html>
  );
}
