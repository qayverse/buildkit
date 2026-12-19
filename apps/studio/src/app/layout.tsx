import "./globals.css";
import { AccountPreferences } from "./account-preferences";
export const metadata = {
  title: "BuildKit Studio",
  description: "Create and test interactive tools for your business.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AccountPreferences />
        {children}
      </body>
    </html>
  );
}
