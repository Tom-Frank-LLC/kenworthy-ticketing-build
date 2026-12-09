import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Printer } from 'lucide-react';

/**
 * A printable sign: "Today's Program", a large QR code, and the address
 * written out for anyone whose camera will not scan.
 *
 * Built like WillCallSheet and StickerSheet: it portals to <body> because its
 * print rule hides every other top-level element, and it hard-codes its
 * colours because it is a sheet of paper, not app chrome. The code points at
 * the fixed /program address, so one printing serves every show.
 */
export function ProgramQrSign({ url, onDone }: { url: string; onDone: () => void }) {
  const shown = url.replace(/^https?:\/\//, '');

  return createPortal(
    <div className="print-root program-sign">
      <style>{`
        .print-root.program-sign {
          position: fixed;
          inset: 0;
          z-index: 60;
          overflow: auto;
          background: #ffffff;
          color: #000000;
          padding: 1.25rem;
          font-family: Helvetica, Arial, sans-serif;
        }
        @media print {
          body > *:not(.print-root) { display: none !important; }
          .print-root.program-sign { position: static; overflow: visible; padding: 0; z-index: auto; }
          .program-sign__controls { display: none !important; }
          @page { margin: 0.6in; }
        }
        .program-sign__page {
          display: flex; flex-direction: column; align-items: center; text-align: center;
          gap: 1.25rem; padding-top: 1.5rem;
        }
        .program-sign h1 { font-size: 3rem; font-weight: 800; margin: 0; letter-spacing: -0.01em; }
        .program-sign__lead { font-size: 1.5rem; margin: 0; }
        .program-sign__qr { width: 22rem; height: 22rem; max-width: 80vw; max-height: 80vw; }
        .program-sign__url { font-size: 1.4rem; font-weight: 700; margin: 0; }
        .program-sign__foot { font-size: 1rem; color: #333; margin: 0; }
        .program-sign-btn {
          display: inline-flex; align-items: center; gap: 0.375rem;
          border-radius: 6px; padding: 0.5rem 0.9rem;
          font: 600 0.875rem/1 Helvetica, Arial, sans-serif;
          cursor: pointer; border: 1px solid transparent;
        }
        .program-sign-btn--primary { background: #26211d; color: #ffffff; }
        .program-sign-btn--primary:hover { background: #3a332d; }
        .program-sign-btn--secondary { background: #ffffff; color: #26211d; border-color: #c9c2ba; }
        .program-sign-btn--secondary:hover { background: #f2efea; }
        .program-sign-btn:focus-visible { outline: 2px solid #7c4dcc; outline-offset: 2px; }
      `}</style>

      <div className="program-sign__controls" style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
        <button type="button" className="program-sign-btn program-sign-btn--primary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print sign
        </button>
        <button type="button" className="program-sign-btn program-sign-btn--secondary" onClick={onDone}>
          Done
        </button>
      </div>

      <div className="program-sign__page">
        <h1>Today&rsquo;s Program</h1>
        <p className="program-sign__lead">Point your phone&rsquo;s camera at the code to read it.</p>
        <QRCodeSVG value={url} level="M" marginSize={2} className="program-sign__qr" title={`QR code for ${shown}`} />
        <p className="program-sign__url">{shown}</p>
        <p className="program-sign__foot">Kenworthy Performing Arts Centre</p>
      </div>
    </div>,
    document.body,
  );
}
