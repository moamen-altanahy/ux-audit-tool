import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'UX Audit Tool: accessibility and UX reports with evidence',
  description:
    'Submit a URL and get a scored accessibility and UX audit: contrast, alt text, labels, heading order, tap targets, form errors and keyboard traps, each with the evidence and the fix.',
  robots: { index: true, follow: true }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <div className="wrap">
            <Link className="brand" href="/">
              <span className="brand-mark" aria-hidden="true">
                UX
              </span>
              <span>UX Audit Tool</span>
            </Link>
            <nav className="site-nav" aria-label="Main">
              <Link href="/">New audit</Link>
              <Link href="/runs">Runs</Link>
              <Link href="/case-study">Case study</Link>
              <Link href="/docs">API</Link>
              <Link href="/status">Status</Link>
            </nav>
          </div>
        </header>
        <main id="main">
          <div className="wrap">{children}</div>
        </main>
        <footer className="site-footer">
          <div className="wrap">
            <span>UX Audit Tool, built by Moamen Altanahy.</span>
            <span aria-hidden="true">·</span>
            <Link href="/docs">API reference</Link>
            <Link href="/status">Health</Link>
            <Link href="/case-study">Community Harvest case study</Link>
            <a href="https://github.com/moamen-altanahy/ux-audit-tool">Source</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
