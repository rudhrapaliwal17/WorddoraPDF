import type { AppSettings } from '../types/pdf';

interface LegalPageProps {
  page: 'help' | 'privacy' | 'terms' | 'cookies';
  settings: AppSettings;
  onNavigate: (path: string) => void;
}

export function LegalPages({ page, settings, onNavigate }: LegalPageProps) {
  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)] py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto border border-slate-200 rounded-lg p-6 sm:p-10 bg-white space-y-6">
        {page === 'help' && (
          <>
            <div className="border-b border-slate-200 pb-4">
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F172A]">Help, Free-Tier Limits & Contact</h1>
              <p className="text-sm text-slate-600 mt-1">
                Operational limits, supported formats, and ways to reach the WordDora PDF maintainer.
              </p>
            </div>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              WordDora PDF runs on open-source document libraries within free-tier compute limits. To keep processing responsive for everyone, the following operational limits apply:
            </p>
            <div className="border border-slate-200 rounded-md divide-y divide-slate-200 text-sm">
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-700">Maximum file upload size</span>
                <span className="font-mono font-semibold text-[#0F172A]">{settings.maxFileSizeMb} MB per file</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-700">Maximum pages per document</span>
                <span className="font-mono font-semibold text-[#0F172A]">{settings.maxPages} pages</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-700">Maximum batch size</span>
                <span className="font-mono font-semibold text-[#0F172A]">{settings.maxBatchFiles} files</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-700">Rate limit</span>
                <span className="font-mono font-semibold text-[#0F172A]">{settings.rateLimitPerMin} jobs/minute</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-700">Temporary output retention</span>
                <span className="font-mono font-semibold text-[#0F172A]">Deleted on download or 5 minutes</span>
              </div>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Conversions between PDF, Word, Excel, and PowerPoint rely on open-source parsers. Complex multi-column layouts, embedded custom fonts, macros, and scanned documents may simplify formatting.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/feedback')}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[42px]"
              >
                Contact / Report an Issue
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="px-5 py-2.5 text-sm font-semibold text-[#0F172A] border border-slate-300 hover:bg-slate-50 rounded-md min-h-[42px]"
              >
                Browse Tools
              </button>
            </div>
          </>
        )}

        {page === 'privacy' && (
          <>
            <div className="border-b border-slate-200 pb-4">
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F172A]">Privacy Policy</h1>
              <p className="text-sm text-slate-600 mt-1">
                WordDora PDF follows a strict no-permanent-document-storage policy.
              </p>
            </div>
            <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
              <div>
                <h2 className="font-display font-bold text-base text-[#0F172A]">1. Temporary Document Handling</h2>
                <p className="mt-1">
                  Uploaded files are held only in memory or restricted temporary workspaces while your conversion executes. Output files are assigned a non-guessable short-lived download token and are deleted immediately after you download them—or automatically within 5 minutes if abandoned.
                </p>
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-[#0F172A]">2. Zero Content Logging</h2>
                <p className="mt-1">
                  We never log or store document contents, filenames, extracted text, page previews, or PDF passwords in our database or logs. Aggregate usage statistics store only numeric tool counters.
                </p>
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-[#0F172A]">3. Account & Feedback Data</h2>
                <p className="mt-1">
                  If you create an optional account via Supabase Auth, we store only your user ID, email, and creation timestamp for account management. Feedback submissions store only your rating, category, message, and review status.
                </p>
              </div>
            </div>
          </>
        )}

        {page === 'terms' && (
          <>
            <div className="border-b border-slate-200 pb-4">
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F172A]">Terms of Use</h1>
            </div>
            <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
              <p>
                By using WordDora PDF, you confirm that you own or have legal authorization to process, convert, modify, or unlock every file you upload.
              </p>
              <p>
                The Unlock PDF tool may only be used on documents for which you hold the authorized password. WordDora PDF does not provide password cracking or bypass services.
              </p>
              <p>
                Because this service operates on free-tier infrastructure and open-source conversion engines, always inspect downloaded outputs and keep backups of your original files.
              </p>
            </div>
          </>
        )}

        {page === 'cookies' && (
          <>
            <div className="border-b border-slate-200 pb-4">
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0F172A]">Cookie & Storage Notice</h1>
            </div>
            <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
              <p>
                WordDora PDF does not use third-party advertising trackers or behavioral analytics cookies.
              </p>
              <p>
                When you sign in to an optional user account, Supabase Auth stores essential authentication session tokens in browser storage solely to maintain your authenticated session. No custom server cookie-session secret is used.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
