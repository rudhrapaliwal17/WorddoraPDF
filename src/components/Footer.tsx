interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-[#0F172A] text-slate-300 border-t border-slate-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 pb-10 border-b border-slate-800">
          <div className="lg:col-span-2 space-y-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2.5 text-left"
            >
              <svg
                width="28"
                height="28"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect width="32" height="32" rx="6" fill="#15803D" />
                <path d="M9 10H18.5L23 14.5V22H9V10Z" stroke="#FFFFFF" strokeWidth="1.75" strokeLinejoin="round" />
                <path d="M18 10V15H23" stroke="#FFFFFF" strokeWidth="1.75" strokeLinejoin="round" />
                <path d="M12.5 18H19.5" stroke="#FFFFFF" strokeWidth="1.75" strokeLinecap="round" />
              </svg>
              <span className="font-display font-bold text-base text-white">WordDora PDF</span>
            </button>
            <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
              Online PDF tools built on open-source engines with temporary memory-scoped processing and automatic file deletion.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white tracking-wide mb-3">Convert</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('/tools/pdf-to-word')} className="hover:text-white">
                  PDF to Word
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tools/word-to-pdf')} className="hover:text-white">
                  Word to PDF
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tools/pdf-to-excel')} className="hover:text-white">
                  PDF to Excel
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tools/pdf-to-jpg')} className="hover:text-white">
                  PDF to JPG
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tools/jpg-to-pdf')} className="hover:text-white">
                  JPG to PDF
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white tracking-wide mb-3">Organize & Security</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('/tools/merge-pdf')} className="hover:text-white">
                  Merge PDF
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tools/split-pdf')} className="hover:text-white">
                  Split PDF
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tools/compress-pdf')} className="hover:text-white">
                  Compress PDF
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tools/protect-pdf')} className="hover:text-white">
                  Protect PDF
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/tools/sign-pdf')} className="hover:text-white">
                  Sign PDF
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white tracking-wide mb-3">Support & Legal</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('/help')} className="hover:text-white">
                  Help & Contact
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/feedback')} className="hover:text-white">
                  Feedback
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/privacy')} className="hover:text-white">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/terms')} className="hover:text-white">
                  Terms of Use
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/cookies')} className="hover:text-white">
                  Cookie & Storage Notice
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} WordDora PDF. Temporary files are deleted after download or 5-minute expiry.</p>
          <p>English Interface · Free-Tier Processing</p>
        </div>
      </div>
    </footer>
  );
}
