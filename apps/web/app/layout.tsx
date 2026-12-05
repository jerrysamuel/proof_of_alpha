import type { Metadata } from 'next';
import './globals.css';
import { Header, BottomNav, DemoBanner, DisclaimerFooter } from '../components/chrome';

export const metadata: Metadata = { title: 'Proof of Alpha', description: 'Your calls. Your record. No deletes.' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet"/></head><body><DemoBanner /><div className="terminal-shell"><Header /><main className="terminal-content">{children}</main><DisclaimerFooter /><BottomNav /></div></body></html>;
}
