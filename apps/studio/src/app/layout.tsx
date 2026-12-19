import "./globals.css";
import { Inter } from "next/font/google";
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});
import { AccountPreferences } from "./account-preferences";
export const metadata = {
  applicationName: "BuildKit",
  title: "BuildKit Studio",
  twitter: { card: "summary_large_image" },
  description: "Create and test interactive tools for your business.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <AccountPreferences />
        {children}
      </body>
    </html>
  );
}
