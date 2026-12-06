import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ToolIcon } from '../components/ToolIcon';
import type { AppSettings, ProcessResultMeta, ToolDefinition } from '../types/pdf';

interface SelectedFileItem {
  id: string;
  file: File;
  pageCount?: number;
  isEncrypted?: boolean;
}

interface ToolPageProps {
  tool: ToolDefinition;
  allTools: ToolDefinition[];
  settings: AppSettings;
  initialFiles?: File[];
  onConsumeInitialFiles?: () => void;
  onNavigate: (path: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ToolPage({
  tool,
  allTools,
  settings,
  initialFiles,
  onConsumeInitialFiles,
  onNavigate,
}: ToolPageProps) {
  const [files, setFiles] = useState<SelectedFileItem[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [status, setStatus] = useState<'idle' | 'inspecting' | 'processing' | 'success' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<ProcessResultMeta | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  // Tool options
  const [splitMode, setSplitMode] = useState<'all' | 'range'>('all');
  const [pageRange, setPageRange] = useState('1');
  const [pageOrder, setPageOrder] = useState('');
  const [angle, setAngle] = useState('90');
  const [quality, setQuality] = useState('ebook');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authorizedUnlock, setAuthorizedUnlock] = useState(false);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState('0.25');
  const [wmFontSize, setWmFontSize] = useState('42');
  const [wmAngle, setWmAngle] = useState('-45');
  const [wmTiled, setWmTiled] = useState(false);
  const [pageNumPosition, setPageNumPosition] = useState('bottom-center');
  const [pageNumFormat, setPageNumFormat] = useState('simple');
  const [startNumber, setStartNumber] = useState('1');
  const [annotationText, setAnnotationText] = useState('');
  const [targetPage, setTargetPage] = useState('1');
  const [xPercent, setXPercent] = useState('12');
  const [yPercent, setYPercent] = useState('82');
  const [editFontSize, setEditFontSize] = useState('14');
  const [editColor, setEditColor] = useState('navy');
  const [sigMode, setSigMode] = useState<'draw' | 'type'>('draw');
  const [typedSignature, setTypedSignature] = useState('');
  const [sigPlacement, setSigPlacement] = useState('bottom-right');
  const [hasDrawnSig, setHasDrawnSig] = useState(false);
  const [jpgDpi, setJpgDpi] = useState('150');
  const [jpgToPdfSize, setJpgToPdfSize] = useState('fit');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  const effectiveMaxMb = Math.min(tool.maxFileSizeMb, settings.maxFileSizeMb);
  const effectiveMaxPages = Math.min(tool.maxPages, settings.maxPages);
  const effectiveMaxBatch = Math.min(tool.maxFiles, settings.maxBatchFiles);

  const validateAndInspectFiles = useCallback(
    async (incoming: FileList | File[], replaceExisting = false) => {
      setErrorMsg('');
      setResult(null);
      setDownloaded(false);

      const list = Array.from(incoming);
      if (list.length === 0) return;

      const nextItems: SelectedFileItem[] = !replaceExisting && tool.multiple ? [...files] : [];

      for (const f of list) {
        const ext = f.name.includes('.') ? `.${f.name.split('.').pop()?.toLowerCase()}` : '';
        if (!tool.acceptedExtensions.includes(ext)) {
          setErrorMsg(`"${f.name}" is not supported here. Accepted formats: ${tool.acceptedExtensions.join(', ')}.`);
          return;
        }
        if (f.size === 0) {
          setErrorMsg(`"${f.name}" is empty (0 bytes).`);
          return;
        }
        if (f.size > effectiveMaxMb * 1024 * 1024) {
          setErrorMsg(`"${f.name}" (${formatBytes(f.size)}) exceeds the ${effectiveMaxMb} MB limit.`);
          return;
        }
        if (nextItems.length >= effectiveMaxBatch) {
          setErrorMsg(`Maximum ${effectiveMaxBatch} file(s) allowed for ${tool.title}.`);
          break;
        }

        const item: SelectedFileItem = { id: `${f.name}-${Date.now()}-${Math.random()}`, file: f };

        if (ext === '.pdf') {
          setStatus('inspecting');
          try {
            const fd = new FormData();
            fd.append('file', f);
            const resp = await fetch('/api/pdf/inspect', { method: 'POST', body: fd });
            const info = await resp.json();
            if (!resp.ok) {
              setStatus('idle');
              setErrorMsg(info.error || `Could not inspect "${f.name}".`);
              return;
            }
            item.pageCount = info.pageCount;
            item.isEncrypted = info.isEncrypted;
            if (info.isEncrypted && tool.slug !== 'unlock-pdf') {
              setStatus('idle');
              setErrorMsg(`"${f.name}" is password-protected. Use Unlock PDF first before running ${tool.title}.`);
              return;
            }
            if (info.pageCount > effectiveMaxPages) {
              setStatus('idle');
              setErrorMsg(`"${f.name}" has ${info.pageCount} pages, exceeding the ${effectiveMaxPages}-page limit.`);
              return;
            }
          } catch {
            setStatus('idle');
            setErrorMsg(`Could not verify "${f.name}" integrity.`);
            return;
          }
        }

        nextItems.push(item);
      }

      setStatus('idle');
      setFiles(nextItems);

      if (nextItems[0]?.pageCount) {
        const count = nextItems[0].pageCount;
        setPageOrder(Array.from({ length: count }, (_, i) => i + 1).join(', '));
        setTargetPage(tool.slug === 'sign-pdf' ? String(count) : '1');
        if (tool.slug === 'split-pdf' || tool.slug === 'extract-pages') {
          setPageRange(count > 1 ? `1-${Math.min(2, count)}` : '1');
        } else if (tool.slug === 'delete-pages') {
          setPageRange(count > 1 ? String(count) : '');
        } else {
          setPageRange('');
        }
      }
    },
    [files, tool, effectiveMaxMb, effectiveMaxBatch, effectiveMaxPages]
  );

  // Reset tool workspace when switching slugs, then auto-load any pending files from Quick Start
  useEffect(() => {
    abortRef.current?.abort();
    setFiles([]);
    setStatus('idle');
    setProgress(0);
    setErrorMsg('');
    setResult(null);
    setDownloaded(false);
    setPassword('');
    setConfirmPassword('');
    setAuthorizedUnlock(false);

    if (initialFiles && initialFiles.length > 0) {
      const incoming = [...initialFiles];
      onConsumeInitialFiles?.();
      validateAndInspectFiles(incoming, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.slug]);

  const moveFile = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= files.length) return;
    const copy = [...files];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setFiles(copy);
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setResult(null);
    setErrorMsg('');
  };

  // Signature pad drawing handlers
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const drawMove = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawnSig(true);
  };

  const stopDrawing = () => {
    drawingRef.current = false;
  };

  const clearSignatureCanvas = () => {
    const canvas = sigCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnSig(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setResult(null);
    setDownloaded(false);

    if (!tool.enabled) {
      setErrorMsg(`${tool.title} is currently disabled by the administrator.`);
      return;
    }
    if (files.length < tool.minFiles) {
      setErrorMsg(`Please select at least ${tool.minFiles} file(s) first.`);
      return;
    }

    if (tool.slug === 'protect-pdf') {
      if (password.length < 4) {
        setErrorMsg('Password must be at least 4 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }
    if (tool.slug === 'unlock-pdf') {
      if (!authorizedUnlock) {
        setErrorMsg('Please check the authorization confirmation box.');
        return;
      }
      if (!password) {
        setErrorMsg('Please enter the PDF password.');
        return;
      }
    }

    const options: Record<string, string> = {};
    if (tool.slug === 'split-pdf') {
      options.splitMode = splitMode;
      options.pageRange = pageRange;
    } else if (tool.slug === 'extract-pages' || tool.slug === 'delete-pages') {
      options.pageRange = pageRange;
    } else if (tool.slug === 'reorder-pages') {
      options.pageOrder = pageOrder;
    } else if (tool.slug === 'rotate-pages') {
      options.angle = angle;
      options.pageRange = pageRange;
    } else if (tool.slug === 'compress-pdf') {
      options.quality = quality;
    } else if (tool.slug === 'protect-pdf') {
      options.password = password;
    } else if (tool.slug === 'unlock-pdf') {
      options.password = password;
      options.authorized = String(authorizedUnlock);
    } else if (tool.slug === 'add-watermark') {
      options.watermarkText = watermarkText;
      options.opacity = opacity;
      options.fontSize = wmFontSize;
      options.angle = wmAngle;
      options.tiled = String(wmTiled);
    } else if (tool.slug === 'add-page-numbers') {
      options.position = pageNumPosition;
      options.format = pageNumFormat;
      options.startNumber = startNumber;
    } else if (tool.slug === 'edit-pdf') {
      options.annotationText = annotationText;
      options.pageNumber = targetPage;
      options.xPercent = xPercent;
      options.yPercent = yPercent;
      options.fontSize = editFontSize;
      options.color = editColor;
    } else if (tool.slug === 'sign-pdf') {
      options.pageNumber = targetPage;
      options.placement = sigPlacement;
      if (sigMode === 'draw') {
        if (!hasDrawnSig || !sigCanvasRef.current) {
          setErrorMsg('Please draw your signature in the signature box.');
          return;
        }
        options.signatureDataUrl = sigCanvasRef.current.toDataURL('image/png');
      } else {
        if (!typedSignature.trim()) {
          setErrorMsg('Please type your signature.');
          return;
        }
        options.typedSignature = typedSignature.trim();
      }
    } else if (tool.slug === 'pdf-to-jpg') {
      options.dpi = jpgDpi;
    } else if (tool.slug === 'jpg-to-pdf') {
      options.pageSize = jpgToPdfSize;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    setStatus('processing');
    setProgress(18);
    const ticker = window.setInterval(() => {
      setProgress((p) => (p < 88 ? p + 7 : p));
    }, 350);

    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f.file));
      fd.append('options', JSON.stringify(options));

      const resp = await fetch(`/api/pdf/process/${tool.slug}`, {
        method: 'POST',
        body: fd,
        signal: controller.signal,
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Processing failed.');
      }

      setProgress(100);
      setStatus('success');
      setResult(data as ProcessResultMeta);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatus('idle');
        setProgress(0);
        setErrorMsg('Processing cancelled by user.');
      } else {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Unexpected error while processing file.');
      }
    } finally {
      window.clearInterval(ticker);
      abortRef.current = null;
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const link = document.createElement('a');
    link.href = `/api/pdf/download/${result.downloadToken}`;
    link.download = result.outputFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setDownloaded(true);
  };

  const relatedTools = allTools
    .filter((t) => t.enabled && t.category === tool.category && t.slug !== tool.slug)
    .slice(0, 4);

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-8rem)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0F172A] mb-6"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to all PDF tools</span>
        </button>

        {/* Workspace Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start gap-4 pb-6 border-b border-slate-200">
            <div className="w-11 h-11 rounded-md border border-slate-200 bg-slate-50 text-[#0F172A] flex items-center justify-center shrink-0">
              <ToolIcon name={tool.iconName} className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">
                {tool.category} · Output: {tool.outputLabel}
              </p>
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F172A] tracking-tight">
                {tool.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{tool.shortDescription}</p>
            </div>
          </div>

          {/* Format & Limits Bar */}
          <div className="p-4 rounded-md bg-[#F8FAFC] border border-slate-200 text-xs sm:text-sm text-slate-700 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-medium text-[#0F172A]">
              <span>Formats: {tool.acceptedExtensions.join(', ')}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Max size: {effectiveMaxMb} MB</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Max pages: {effectiveMaxPages}</span>
              {tool.multiple && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">Batch: up to {effectiveMaxBatch} files</span>
                </>
              )}
            </div>
            <p className="text-slate-600">{tool.limitationNote}</p>
          </div>

          {!tool.enabled && (
            <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-900">
              This tool is temporarily disabled by the administrator. Please check back later or pick another tool.
            </div>
          )}

          {/* Upload & Options Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                validateAndInspectFiles(e.dataTransfer.files);
              }}
              className={`rounded-lg border-2 border-dashed p-8 sm:p-10 text-center transition-colors ${
                dragActive
                  ? 'border-emerald-700 bg-emerald-50/50'
                  : 'border-slate-300 bg-[#F8FAFC] hover:border-slate-400'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={tool.acceptAttr}
                multiple={tool.multiple}
                onChange={(e) => {
                  if (e.target.files) validateAndInspectFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
              {status === 'inspecting' ? (
                <div className="py-4 flex flex-col items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="w-7 h-7 animate-spin text-emerald-700" aria-hidden="true" />
                  <span>Validating file integrity...</span>
                </div>
              ) : (
                <>
                  <FileUp className="w-9 h-9 text-emerald-700 mx-auto mb-3" aria-hidden="true" />
                  <p className="font-display font-bold text-base text-[#0F172A]">
                    {tool.multiple ? 'Select or drag & drop files here' : 'Select or drag & drop a file here'}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Validated in your browser and processed temporarily with auto-deletion.
                  </p>
                  <button
                    type="button"
                    disabled={!tool.enabled || status === 'processing'}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 rounded-md min-h-[44px]"
                  >
                    Choose {tool.multiple ? 'Files' : 'File'}
                  </button>
                </>
              )}
            </div>

            {/* File Queue */}
            {files.length > 0 && (
              <div className="border border-slate-200 rounded-md divide-y divide-slate-200 bg-white">
                {files.map((item, idx) => (
                  <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">{item.file.name}</p>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        {formatBytes(item.file.size)}
                        {typeof item.pageCount === 'number' && ` · ${item.pageCount} page(s)`}
                        {item.isEncrypted && ' · Password-protected'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {tool.multiple && files.length > 1 && (
                        <>
                          <button
                            type="button"
                            aria-label="Move up"
                            disabled={idx === 0}
                            onClick={() => moveFile(idx, -1)}
                            className="p-2 text-slate-500 hover:text-[#0F172A] disabled:opacity-30 rounded"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Move down"
                            disabled={idx === files.length - 1}
                            onClick={() => moveFile(idx, 1)}
                            className="p-2 text-slate-500 hover:text-[#0F172A] disabled:opacity-30 rounded"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        aria-label="Remove file"
                        onClick={() => removeFile(item.id)}
                        className="p-2 text-slate-500 hover:text-red-700 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Tool Settings */}
            {files.length > 0 && (
              <div className="border border-slate-200 rounded-md p-5 bg-[#F8FAFC] space-y-4">
                {tool.slug === 'split-pdf' && (
                  <div className="space-y-3">
                    <label className="block text-sm font-semibold text-[#0F172A]">Split Method</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSplitMode('all')}
                        className={`px-4 py-2.5 text-sm font-medium rounded-md border text-left ${
                          splitMode === 'all'
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        Split every page into separate PDFs (ZIP)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSplitMode('range')}
                        className={`px-4 py-2.5 text-sm font-medium rounded-md border text-left ${
                          splitMode === 'range'
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        Extract a custom page range
                      </button>
                    </div>
                    {splitMode === 'range' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Page range (e.g. 1-3, 5)
                        </label>
                        <input
                          type="text"
                          value={pageRange}
                          onChange={(e) => setPageRange(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                    )}
                  </div>
                )}

                {(tool.slug === 'extract-pages' || tool.slug === 'delete-pages') && (
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A] mb-1">
                      {tool.slug === 'extract-pages' ? 'Pages to extract' : 'Pages to delete'} (e.g. 1, 3-5)
                    </label>
                    <input
                      type="text"
                      value={pageRange}
                      onChange={(e) => setPageRange(e.target.value)}
                      placeholder="1, 3-5"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                )}

                {tool.slug === 'reorder-pages' && (
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A] mb-1">
                      New page order (comma-separated page numbers)
                    </label>
                    <input
                      type="text"
                      value={pageOrder}
                      onChange={(e) => setPageOrder(e.target.value)}
                      placeholder="3, 1, 2"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                )}

                {tool.slug === 'rotate-pages' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">Rotation angle</label>
                      <div className="flex gap-2">
                        {['90', '180', '270'].map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() => setAngle(deg)}
                            className={`flex-1 py-2 text-sm font-mono font-semibold rounded-md border ${
                              angle === deg
                                ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {deg}°
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                        Specific pages (optional, blank = all)
                      </label>
                      <input
                        type="text"
                        value={pageRange}
                        onChange={(e) => setPageRange(e.target.value)}
                        placeholder="All pages"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                      />
                    </div>
                  </div>
                )}

                {tool.slug === 'compress-pdf' && (
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A] mb-2">Compression profile</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { id: 'screen', label: 'Maximum', desc: 'Smallest file (72 DPI images)' },
                        { id: 'ebook', label: 'Balanced', desc: 'Recommended (150 DPI)' },
                        { id: 'printer', label: 'High Quality', desc: 'Print-ready (300 DPI)' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setQuality(opt.id)}
                          className={`p-3 rounded-md border text-left ${
                            quality === opt.id
                              ? 'border-emerald-700 bg-emerald-50'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          <p className="text-sm font-semibold text-[#0F172A]">{opt.label}</p>
                          <p className="text-xs text-slate-600 mt-0.5">{opt.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {tool.slug === 'protect-pdf' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Document password</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 4 characters"
                        className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Confirm password</label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                )}

                {tool.slug === 'unlock-pdf' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Current PDF password</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter authorized password"
                        className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={authorizedUnlock}
                        onChange={(e) => setAuthorizedUnlock(e.target.checked)}
                        className="mt-1 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                      />
                      <span>I confirm that I own or am authorized to unlock this password-protected PDF.</span>
                    </label>
                  </div>
                )}

                {tool.slug === 'add-watermark' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Watermark text</label>
                      <input
                        type="text"
                        value={watermarkText}
                        onChange={(e) => setWatermarkText(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">
                        Opacity ({Math.round(Number(opacity) * 100)}%)
                      </label>
                      <input
                        type="range"
                        min="0.1"
                        max="0.85"
                        step="0.05"
                        value={opacity}
                        onChange={(e) => setOpacity(e.target.value)}
                        className="w-full accent-emerald-700 mt-2"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Angle</label>
                      <select
                        value={wmAngle}
                        onChange={(e) => setWmAngle(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                      >
                        <option value="-45">Diagonal (-45°)</option>
                        <option value="45">Diagonal (+45°)</option>
                        <option value="0">Horizontal (0°)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Font size & layout</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          min="14"
                          max="84"
                          value={wmFontSize}
                          onChange={(e) => setWmFontSize(e.target.value)}
                          className="w-24 px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                        />
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={wmTiled}
                            onChange={(e) => setWmTiled(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          Tile across page
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {tool.slug === 'add-page-numbers' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Position</label>
                      <select
                        value={pageNumPosition}
                        onChange={(e) => setPageNumPosition(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                      >
                        <option value="bottom-center">Bottom center</option>
                        <option value="bottom-right">Bottom right</option>
                        <option value="bottom-left">Bottom left</option>
                        <option value="top-center">Top center</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Format</label>
                      <select
                        value={pageNumFormat}
                        onChange={(e) => setPageNumFormat(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                      >
                        <option value="simple">1, 2, 3...</option>
                        <option value="of-total">Page 1 of N</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Starting number</label>
                      <input
                        type="number"
                        min="1"
                        value={startNumber}
                        onChange={(e) => setStartNumber(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                      />
                    </div>
                  </div>
                )}

                {tool.slug === 'edit-pdf' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-[#0F172A] mb-1">Text to stamp onto PDF</label>
                      <textarea
                        rows={3}
                        value={annotationText}
                        onChange={(e) => setAnnotationText(e.target.value)}
                        placeholder="Enter note, title, or approval stamp..."
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Page #</label>
                        <input
                          type="number"
                          min="1"
                          max={files[0]?.pageCount || 50}
                          value={targetPage}
                          onChange={(e) => setTargetPage(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Left (%)</label>
                        <input
                          type="number"
                          min="5"
                          max="90"
                          value={xPercent}
                          onChange={(e) => setXPercent(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Height (%)</label>
                        <input
                          type="number"
                          min="5"
                          max="90"
                          value={yPercent}
                          onChange={(e) => setYPercent(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Size (pt)</label>
                        <input
                          type="number"
                          min="8"
                          max="48"
                          value={editFontSize}
                          onChange={(e) => setEditFontSize(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Color</label>
                        <select
                          value={editColor}
                          onChange={(e) => setEditColor(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                        >
                          <option value="navy">Dark Navy</option>
                          <option value="green">Green</option>
                          <option value="blue">Blue</option>
                          <option value="red">Red</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {tool.slug === 'sign-pdf' && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSigMode('draw')}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-md ${
                          sigMode === 'draw' ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-300 text-slate-700'
                        }`}
                      >
                        Draw Signature
                      </button>
                      <button
                        type="button"
                        onClick={() => setSigMode('type')}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-md ${
                          sigMode === 'type' ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-300 text-slate-700'
                        }`}
                      >
                        Type Signature
                      </button>
                    </div>

                    {sigMode === 'draw' ? (
                      <div>
                        <div className="flex items-center justify-between max-w-md mb-1.5">
                          <span className="text-xs font-medium text-slate-600">Draw inside the box below</span>
                          <button
                            type="button"
                            onClick={clearSignatureCanvas}
                            className="text-xs font-semibold text-slate-600 hover:text-[#0F172A]"
                          >
                            Clear pad
                          </button>
                        </div>
                        <canvas
                          ref={sigCanvasRef}
                          width={460}
                          height={140}
                          onMouseDown={startDrawing}
                          onMouseMove={drawMove}
                          onMouseUp={stopDrawing}
                          onMouseLeave={stopDrawing}
                          onTouchStart={startDrawing}
                          onTouchMove={drawMove}
                          onTouchEnd={stopDrawing}
                          className="w-full max-w-md h-36 bg-white border border-slate-300 rounded-md touch-none cursor-crosshair"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-sm font-semibold text-[#0F172A] mb-1">Full name signature</label>
                        <input
                          type="text"
                          value={typedSignature}
                          onChange={(e) => setTypedSignature(e.target.value)}
                          placeholder="Type your signature"
                          className="w-full max-w-md px-3 py-2.5 text-base italic font-serif bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Target page number</label>
                        <input
                          type="number"
                          min="1"
                          max={files[0]?.pageCount || 50}
                          value={targetPage}
                          onChange={(e) => setTargetPage(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Placement corner</label>
                        <select
                          value={sigPlacement}
                          onChange={(e) => setSigPlacement(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                        >
                          <option value="bottom-right">Bottom right</option>
                          <option value="bottom-left">Bottom left</option>
                          <option value="bottom-center">Bottom center</option>
                          <option value="top-right">Top right</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {tool.slug === 'pdf-to-jpg' && (
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">Render resolution (DPI)</label>
                    <div className="flex gap-2 max-w-sm">
                      {['72', '150', '200'].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setJpgDpi(d)}
                          className={`flex-1 py-2 text-sm font-mono font-semibold rounded-md border ${
                            jpgDpi === d
                              ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                              : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {d} DPI
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {tool.slug === 'jpg-to-pdf' && (
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">Output page sizing</label>
                    <div className="flex gap-2 max-w-md">
                      {[
                        { id: 'fit', label: 'Fit Image' },
                        { id: 'a4', label: 'A4' },
                        { id: 'letter', label: 'US Letter' },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setJpgToPdfSize(s.id)}
                          className={`flex-1 py-2 text-sm font-medium rounded-md border ${
                            jpgToPdfSize === s.id
                              ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                              : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={status === 'processing' || status === 'inspecting' || !tool.enabled}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 rounded-md min-h-[44px]"
                  >
                    {status === 'processing' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <span>Run {tool.title}</span>
                    )}
                  </button>

                  {status === 'processing' && (
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md min-h-[44px]"
                    >
                      <XCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Progress */}
            {status === 'processing' && (
              <div className="border border-slate-200 rounded-md p-4 bg-white space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                  <span>Running {tool.title} temporarily...</span>
                  <span className="font-mono">{progress}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-[#15803D]" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            {/* Error */}
            {errorMsg && (
              <div className="rounded-md border border-red-200 bg-red-50 p-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-2.5 text-sm text-red-900">
                  <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
                {files.length >= tool.minFiles && (
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-900 bg-white border border-red-200 rounded-md hover:bg-red-100 shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            {/* Success Output */}
            {status === 'success' && result && (
              <div className="rounded-md border border-emerald-200 bg-emerald-50/60 p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#0F172A]">Ready for Download</h2>
                    <p className="text-sm text-slate-700 mt-0.5">{result.summary}</p>
                    <p className="text-xs text-slate-500 font-mono mt-1.5">
                      {result.outputFilename} · {formatBytes(result.outputSizeBytes)}
                      {result.pageCount ? ` · ${result.pageCount} page(s)` : ''}
                    </p>
                  </div>
                </div>

                {result.extractedTextPreview && (
                  <div className="bg-white border border-slate-200 rounded-md p-3">
                    <p className="text-xs font-semibold text-slate-700 mb-1">OCR Extracted Text Preview</p>
                    <pre className="text-xs text-slate-600 whitespace-pre-wrap max-h-44 overflow-y-auto font-mono">
                      {result.extractedTextPreview}
                    </pre>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {!downloaded ? (
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md min-h-[44px]"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Download Output</span>
                    </button>
                  ) : (
                    <span className="text-sm font-medium text-emerald-800">
                      Downloaded. Temporary server copy has been deleted.
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setFiles([]);
                      setResult(null);
                      setStatus('idle');
                      setDownloaded(false);
                      setErrorMsg('');
                    }}
                    className="px-4 py-2.5 text-sm font-semibold text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md min-h-[44px]"
                  >
                    Process Another File
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Related Tools Strip */}
        {relatedTools.length > 0 && (
          <div className="mt-8">
            <h2 className="font-display font-bold text-sm text-[#0F172A] mb-3">
              More in {tool.category}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {relatedTools.map((rel) => (
                <button
                  key={rel.slug}
                  type="button"
                  onClick={() => onNavigate(`/tools/${rel.slug}`)}
                  className="text-left bg-white border border-slate-200 hover:border-slate-400 rounded-md p-3.5 flex items-center gap-3"
                >
                  <span className="w-8 h-8 rounded bg-slate-50 border border-slate-200 text-[#0F172A] flex items-center justify-center shrink-0">
                    <ToolIcon name={rel.iconName} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">{rel.title}</p>
                    <p className="text-xs text-slate-500 truncate">{rel.outputLabel}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
