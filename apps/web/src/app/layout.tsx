import type { Metadata, Viewport } from 'next';
import '@fontsource/fraunces/500.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/fraunces/700.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import './globals.css';
import { AppProviders } from '@/components/providers/AppProviders';
import { FloatingWhatsAppButton } from '@/components/whatsapp/FloatingWhatsAppButton';

export const metadata: Metadata = {
  title: 'BANGYA — Ghar Jaisa Khana, Har Roz | Home Kitchen Subscriptions',
  description:
    'Discover verified home kitchens within 1 KM. Affordable 15-day & monthly self-pickup meal subscriptions with zero delivery fees and OTP/QR pickup verification.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#c2410c',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans bg-canvas text-ink min-h-screen flex flex-col">
        <AppProviders>
          {children}
          <FloatingWhatsAppButton />
        </AppProviders>
      </body>
    </html>
  );
}
