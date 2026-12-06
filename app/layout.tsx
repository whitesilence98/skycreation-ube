import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono } from 'next/font/google';
import './globals.css';

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SimGirl Character Studio',
  description:
    'Precision 3D character creation cockpit driven by Skyrim SE RaceMenu / XPMSSE & BodySlide 0Necoco assets.',
};

export const viewport: Viewport = {
  themeColor: '#111318',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jetbrainsMono.variable} dark`}>
      <body className="bg-surface text-on-surface font-mono antialiased selection:bg-primary selection:text-on-primary">
        {children}
      </body>
    </html>
  );
}
