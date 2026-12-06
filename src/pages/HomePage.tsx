import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  FileUp,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { ToolIcon } from '../components/ToolIcon';
import { TOOL_CATEGORIES, type AppSettings, type ToolDefinition } from '../types/pdf';

interface HomePageProps {
  tools: ToolDefinition[];
  settings: AppSettings;
  onNavigate: (path: string) => void;
  onLaunchToolWithFiles: (slug: string, files: File[]) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function HomePage({ tools, settings, onNavigate, onLaunchToolWithFiles }: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('All');
  const [privacyImgFailed, setPrivacyImgFailed] = useState(false);

  // Quick-start hero upload state
  const [quickFiles, setQuickFiles] = useState<File[]>([]);
  const [quickDrag, setQuickDrag] = useState(false);
  const [quickError, setQuickError] = useState('');
  const quickInputRef = useRef<HTMLInputElement>(null);

  const enabledTools = useMemo(() => tools.filter((t) => t.enabled), [tools]);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enabledTools.filter((t) => {
      const matchesCategory =
        activeFilter === 'All'
          ? true
          : activeFilter === 'Popular'
            ? t.popular
            : t.category === activeFilter;
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.shortDescription.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [enabledTools, activeFilter, searchQuery]);

  const matchingQuickTools = useMemo(() => {
    if (quickFiles.length === 0) return [];
    const ext = quickFiles[0].name.includes('.')
      ? `.${quickFiles[0].name.split('.').pop()?.toLowerCase()}`
      : '';
    const compatible = enabledTools.filter((t) => t.acceptedExtensions.includes(ext));
    const priorityOrder = [
      'compress-pdf',
      'split-pdf',
      'pdf-to-word',
      'pdf-to-jpg',
      'merge-pdf',
      'protect-pdf',
      'sign-pdf',
      'word-to-pdf',
      'excel-to-pdf',
      'powerpoint-to-pdf',
      'jpg-to-pdf',
    ];
    return compatible
      .sort((a, b) => {
        const ia = priorityOrder.indexOf(a.slug);
        const ib = priorityOrder.indexOf(b.slug);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.sortOrder - b.sortOrder;
      })
      .slice(0, 6);
  }, [quickFiles, enabledTools]);

  const handleQuickFileSelect = (incoming: FileList | File[]) => {
    setQuickError('');
    const list = Array.from(incoming);
    if (list.length === 0) return;

    const supportedExts = ['.pdf', '.docx', '.xlsx', '.xls', '.csv', '.pptx', '.jpg', '.jpeg', '.png'];
    const firstExt = list[0].name.includes('.') ? `.${list[0].name.split('.').pop()?.toLowerCase()}` : '';
    if (!supportedExts.includes(firstExt)) {
      setQuickError(`Unsupported format "${firstExt || 'unknown'}". Upload PDF, DOCX, XLSX, CSV, PPTX, JPG, or PNG.`);
      return;
    }

    const maxBytes = settings.maxFileSizeMb * 1024 * 1024;
    for (const f of list) {
      if (f.size === 0) {
        setQuickError(`"${f.name}" is empty (0 bytes).`);
        return;
      }
      if (f.size > maxBytes) {
        setQuickError(`"${f.name}" exceeds the ${settings.maxFileSizeMb} MB free-tier upload limit.`);
        return;
      }
    }

    setQuickFiles(list.slice(0, settings.maxBatchFiles));
  };

  const scrollToTools = () => {
    document.getElementById('all-tools')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div>
      {settings.maintenanceEnabled && settings.maintenanceNotice && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-sm text-amber-900 font-medium">
          Maintenance notice: {settings.maintenanceNotice}
        </div>
      )}

      {/* Hero Section with Prominent Quick-Start Upload Workspace */}
      <section className="bg-[#F8FAFC] border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold text-emerald-800 tracking-wide">
              Free-tier PDF tools · No permanent document storage
            </p>
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[2.95rem] leading-[1.12] tracking-tight text-[#0F172A]">
              All-in-One Online PDF Tools Built for Clarity
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Merge, split, compress, convert, protect, and sign documents with real open-source processing. Files stay in temporary memory and delete automatically after download.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToTools}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[44px]"
              >
                <span>Browse All Tools</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/tools/merge-pdf')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0F172A] bg-white border border-slate-300 hover:border-slate-400 rounded-md min-h-[44px]"
              >
                Merge PDFs
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 pt-1">
              <span className="font-mono">Max {settings.maxFileSizeMb} MB/file</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Up to {settings.maxPages} pages</span>
              <span aria-hidden="true">·</span>
              <span>Auto-deleted in 5 minutes</span>
            </div>
          </div>

          {/* Prominent PDF Upload Area */}
          <div className="lg:col-span-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display font-bold text-sm text-[#0F172A]">Quick Start Upload</h2>
                <span className="text-xs text-slate-500">PDF, DOCX, XLSX, PPTX, JPG</span>
              </div>

              <input
                ref={quickInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.xlsx,.xls,.csv,.pptx,.jpg,.jpeg,.png"
                onChange={(e) => {
                  if (e.target.files) handleQuickFileSelect(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {quickFiles.length === 0 ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setQuickDrag(true);
                  }}
                  onDragLeave={() => setQuickDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setQuickDrag(false);
                    handleQuickFileSelect(e.dataTransfer.files);
                  }}
                  className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                    quickDrag
                      ? 'border-emerald-700 bg-emerald-50/50'
                      : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
                  }`}
                >
                  <FileUp className="w-8 h-8 text-emerald-700 mx-auto mb-2.5" aria-hidden="true" />
                  <p className="font-display font-semibold text-sm text-[#0F172A]">
                    Drop a document here to choose an action
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Validated locally before processing · Max {settings.maxFileSizeMb} MB
                  </p>
                  <button
                    type="button"
                    onClick={() => quickInputRef.current?.click()}
                    className="mt-4 px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[42px]"
                  >
                    Select File
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="border border-slate-200 rounded-md bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">
                          {quickFiles.length === 1
                            ? quickFiles[0].name
                            : `${quickFiles.length} files selected`}
                        </p>
                        <p className="text-xs text-slate-500 font-mono">
                          {formatFileSize(quickFiles.reduce((s, f) => s + f.size, 0))}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Clear selected files"
                      onClick={() => {
                        setQuickFiles([]);
                        setQuickError('');
                      }}
                      className="p-1.5 text-slate-500 hover:text-[#0F172A] rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-600 mb-2">
                      Choose a tool to run with this file:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {matchingQuickTools.map((tool) => (
                        <button
                          key={tool.slug}
                          type="button"
                          onClick={() => onLaunchToolWithFiles(tool.slug, quickFiles)}
                          className="flex items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-[#0F172A] bg-white border border-slate-200 hover:border-emerald-700 hover:bg-emerald-50/40 rounded-md min-h-[40px]"
                        >
                          <ToolIcon name={tool.iconName} className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate">{tool.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {quickError && (
                <div className="mt-3 p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{quickError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* PDF Tools Directory */}
      <section id="all-tools" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-7">
          <div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0F172A] tracking-tight">
              PDF Tools
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-1">
              Select any tool to open its dedicated workspace, configure options, and download validated output.
            </p>
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tools..."
              aria-label="Search PDF tools"
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:border-emerald-700 min-h-[42px]"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-3 mb-7 border-b border-slate-200">
          {['All', 'Popular', ...TOOL_CATEGORIES].map((cat) => {
            const active = activeFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveFilter(cat)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap shrink-0 min-h-[40px] ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:text-[#0F172A] hover:bg-slate-100'
                }`}
              >
                {cat === 'All' ? `All Tools (${enabledTools.length})` : cat}
              </button>
            );
          })}
        </div>

        {filteredTools.length === 0 ? (
          <div className="border border-slate-200 rounded-lg p-10 text-center bg-slate-50/50">
            <p className="font-display font-semibold text-base text-[#0F172A]">No matching tools found</p>
            <p className="text-sm text-slate-600 mt-1">Clear your search query or select All Tools.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveFilter('All');
              }}
              className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredTools.map((tool) => (
              <button
                key={tool.slug}
                type="button"
                onClick={() => onNavigate(`/tools/${tool.slug}`)}
                className="group text-left bg-white border border-slate-200 hover:border-slate-400 hover:bg-slate-50/50 rounded-lg p-5 flex flex-col h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                <div className="flex items-center justify-between gap-3 mb-3.5">
                  <span className="w-9 h-9 rounded-md border border-slate-200 bg-slate-50 text-[#0F172A] group-hover:border-emerald-700 group-hover:bg-[#15803D] group-hover:text-white flex items-center justify-center shrink-0">
                    <ToolIcon name={tool.iconName} className="w-4 h-4" />
                  </span>
                  <span className="text-xs text-slate-500 font-mono">
                    Max {Math.min(tool.maxFileSizeMb, settings.maxFileSizeMb)} MB
                  </span>
                </div>

                <h3 className="font-display font-bold text-[15px] text-[#0F172A] group-hover:text-emerald-800">
                  {tool.title}
                </h3>
                <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed flex-1">
                  {tool.shortDescription}
                </p>

                <div className="pt-3 mt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 truncate pr-2">{tool.category}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 shrink-0">
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Dark Navy Privacy Architecture Section */}
      <section className="bg-[#0F172A] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold text-emerald-400 tracking-wide">
              Temporary file handling
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl leading-tight text-white">
              Privacy-First Processing Without Permanent File Storage
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Uploaded files and generated outputs remain strictly in temporary processing memory or isolated temp directories, and are removed automatically right after download or within 5 minutes.
            </p>
            <ul className="space-y-2.5 text-sm text-slate-200 pt-1">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Automatic deletion immediately after protected file download</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Zero document text, filenames, or passwords saved in logs or metrics</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>File type, size, and integrity checks in both browser and server</span>
              </li>
            </ul>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/privacy')}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[44px]"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/help')}
                className="px-5 py-2.5 text-sm font-semibold text-slate-200 border border-slate-700 hover:border-slate-500 rounded-md min-h-[44px]"
              >
                Help & Limits
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-lg border border-slate-800 bg-slate-900 overflow-hidden">
              {!privacyImgFailed ? (
                <img
                  src="/src/assets/images/privacy_processing_visual_1796503607781.jpg"
                  alt="Encrypted temporary PDF processing and automatic file expiration diagram"
                  referrerPolicy="no-referrer"
                  onError={() => setPrivacyImgFailed(true)}
                  className="w-full aspect-[4/3] object-cover block"
                />
              ) : (
                <div className="w-full aspect-[4/3] bg-slate-900 flex flex-col items-center justify-center p-8 text-center">
                  <ShieldCheck className="w-12 h-12 text-emerald-400 mb-3" />
                  <p className="font-display font-bold text-lg text-white">No Permanent Document Storage</p>
                  <p className="text-sm text-slate-400 mt-1">Temporary jobs auto-delete within 5 minutes.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Standards & Honest Limitations */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <div className="max-w-2xl mb-8">
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0F172A] tracking-tight">
            Built for Reliability and Transparency
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-1.5">
            Every active tool runs verified open-source processing with clear size, page, and formatting disclosures.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="border border-slate-200 rounded-lg p-6 bg-white">
            <ShieldCheck className="w-5 h-5 text-emerald-700 mb-3" aria-hidden="true" />
            <h3 className="font-display font-bold text-base text-[#0F172A]">01. Verified Output</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Each converted or edited file is validated before offering a download link. Locked or corrupt files return clear error details.
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-6 bg-white">
            <Trash2 className="w-5 h-5 text-emerald-700 mb-3" aria-hidden="true" />
            <h3 className="font-display font-bold text-base text-[#0F172A]">02. Ephemeral Storage</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Temporary inputs and outputs are purged right after download or short expiry, with zero permanent archive copies.
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-6 bg-white">
            <Lock className="w-5 h-5 text-emerald-700 mb-3" aria-hidden="true" />
            <h3 className="font-display font-bold text-base text-[#0F172A]">03. Clear Format Limits</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Complex multi-column layouts, embedded custom fonts, and scanned pages may simplify during document conversion.
            </p>
          </div>
        </div>
      </section>

      {/* Support & Feedback Strip */}
      <section className="bg-[#F8FAFC] border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#0F172A]">
              Need help or want to report a conversion issue?
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Submit feedback with a 1–5 rating or review our free-tier documentation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/help')}
              className="px-4 py-2.5 text-sm font-semibold text-[#0F172A] bg-white border border-slate-300 hover:border-slate-400 rounded-md min-h-[42px]"
            >
              Help & Contact
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/feedback')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[42px]"
            >
              Send Feedback
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
