import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import Tesseract from 'tesseract.js';
import * as XLSX from 'xlsx';

const execFileAsync = promisify(execFile);

const TEMP_ROOT = path.join(os.tmpdir(), 'worddora_pdf_tmp');

export interface UploadedInputFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface ProcessedOutput {
  buffer: Buffer;
  outputFilename: string;
  mimeType: string;
  pageCount?: number;
  summary: string;
  extractedTextPreview?: string;
}

export class PdfProcessingError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'PdfProcessingError';
    this.statusCode = statusCode;
  }
}

export function sanitizeBaseName(filename: string, fallback = 'document'): string {
  const base = path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]+/g, '_');
  const trimmed = base.replace(/^_+|_+$/g, '').slice(0, 60);
  return trimmed || fallback;
}

export function hasPdfHeader(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  const head = buffer.subarray(0, 1024).toString('latin1');
  return head.includes('%PDF-');
}

export function hasZipHeader(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);
}

export function hasJpegHeader(buffer: Buffer): boolean {
  return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

export function hasPngHeader(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  );
}

async function createScopedTempDir(): Promise<string> {
  await fs.mkdir(TEMP_ROOT, { recursive: true });
  const dir = path.join(TEMP_ROOT, crypto.randomUUID());
  const resolved = path.resolve(dir);
  if (!resolved.startsWith(path.resolve(TEMP_ROOT) + path.sep)) {
    throw new PdfProcessingError('Invalid temporary workspace path.', 500);
  }
  await fs.mkdir(resolved, { recursive: true });
  return resolved;
}

async function removeTempDir(dir: string): Promise<void> {
  try {
    await fs.rm(dir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }
}

async function runGhostscript(args: string[], timeoutMs = 45000): Promise<void> {
  try {
    await execFileAsync('/usr/bin/gs', args, { timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('password') || msg.toLowerCase().includes('encrypted')) {
      throw new PdfProcessingError('Incorrect password or unsupported PDF encryption.', 400);
    }
    throw new PdfProcessingError('PDF engine could not process this file. Ensure it is not corrupted or password-locked.', 422);
  }
}

export async function inspectPdfBuffer(buffer: Buffer): Promise<{ pageCount: number; isEncrypted: boolean }> {
  if (!hasPdfHeader(buffer)) {
    throw new PdfProcessingError('File does not appear to be a valid PDF document.');
  }
  try {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: false });
    return { pageCount: doc.getPageCount(), isEncrypted: false };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('encrypt') || msg.includes('password')) {
      try {
        const encDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
        return { pageCount: encDoc.getPageCount(), isEncrypted: true };
      } catch {
        return { pageCount: 0, isEncrypted: true };
      }
    }
    throw new PdfProcessingError('Unable to parse PDF. The file may be corrupted or truncated.');
  }
}

async function loadEditablePdf(buffer: Buffer, maxPages: number): Promise<PDFDocument> {
  const info = await inspectPdfBuffer(buffer);
  if (info.isEncrypted) {
    throw new PdfProcessingError('This PDF is password-protected. Please unlock it first with the Unlock PDF tool.');
  }
  if (info.pageCount < 1) {
    throw new PdfProcessingError('This PDF contains zero pages.');
  }
  if (info.pageCount > maxPages) {
    throw new PdfProcessingError(`PDF exceeds the ${maxPages}-page limit (${info.pageCount} pages detected).`);
  }
  return PDFDocument.load(buffer);
}

export function parsePageSelection(spec: string, totalPages: number): number[] {
  const clean = spec.trim();
  if (!clean) {
    throw new PdfProcessingError('Please enter page numbers or ranges (for example: 1, 3-5).');
  }
  const indices: number[] = [];
  const parts = clean.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p < 1 || p > totalPages) {
        throw new PdfProcessingError(`Page ${p} is out of range (1–${totalPages}).`);
      }
      indices.push(p - 1);
    } else if (/^\d+\s*-\s*\d+$/.test(part)) {
      const [a, b] = part.split('-').map((n) => Number(n.trim()));
      if (a < 1 || b < 1 || a > totalPages || b > totalPages || a > b) {
        throw new PdfProcessingError(`Invalid page range "${part}" for a ${totalPages}-page PDF.`);
      }
      for (let p = a; p <= b; p++) {
        indices.push(p - 1);
      }
    } else {
      throw new PdfProcessingError(`Invalid page syntax "${part}". Use numbers and ranges like "1, 3-5".`);
    }
  }
  if (indices.length === 0) {
    throw new PdfProcessingError('No valid pages selected.');
  }
  return indices;
}

async function extractPdfTextPages(buffer: Buffer): Promise<Array<{ pageNum: number; lines: string[]; rows: string[][] }>> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({
    data: uint8,
    useSystemFonts: true,
    verbosity: 0,
  });
  const doc = await loadingTask.promise;
  const results: Array<{ pageNum: number; lines: string[]; rows: string[][] }> = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const textContent = await page.getTextContent();
    type TextItem = { str: string; transform?: number[] };
    const items = (textContent.items as TextItem[]).filter((i) => typeof i.str === 'string' && i.str.trim().length > 0);

    const lineBuckets: Array<{ y: number; cells: Array<{ x: number; text: string }> }> = [];
    for (const item of items) {
      const x = item.transform?.[4] ?? 0;
      const y = Math.round((item.transform?.[5] ?? 0) / 3) * 3;
      let bucket = lineBuckets.find((b) => Math.abs(b.y - y) <= 4);
      if (!bucket) {
        bucket = { y, cells: [] };
        lineBuckets.push(bucket);
      }
      bucket.cells.push({ x, text: item.str });
    }

    lineBuckets.sort((a, b) => b.y - a.y);
    const lines: string[] = [];
    const rows: string[][] = [];

    for (const bucket of lineBuckets) {
      bucket.cells.sort((a, b) => a.x - b.x);
      const mergedLine = bucket.cells.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
      if (mergedLine) lines.push(mergedLine);

      // Group cells separated by significant X gap as separate spreadsheet columns
      const rowCells: string[] = [];
      let currentCell = '';
      let prevEndX = -9999;
      for (const c of bucket.cells) {
        if (prevEndX !== -9999 && c.x - prevEndX > 22) {
          rowCells.push(currentCell.trim());
          currentCell = c.text;
        } else {
          currentCell = currentCell ? `${currentCell} ${c.text}` : c.text;
        }
        prevEndX = c.x + c.text.length * 4.5;
      }
      if (currentCell.trim()) rowCells.push(currentCell.trim());
      if (rowCells.length > 0) rows.push(rowCells);
    }

    results.push({ pageNum: p, lines, rows });
  }

  await loadingTask.destroy();
  return results;
}

function wrapLinesForPdf(text: string, maxChars: number): string[] {
  const words = text.replace(/\r/g, '').split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (!w) continue;
    if ((line + ' ' + w).trim().length > maxChars) {
      if (line) lines.push(line);
      if (w.length > maxChars) {
        for (let i = 0; i < w.length; i += maxChars) {
          lines.push(w.slice(i, i + maxChars));
        }
        line = '';
      } else {
        line = w;
      }
    } else {
      line = line ? `${line} ${w}` : w;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function toLatinSafe(text: string): string {
  // Standard PDF Helvetica encoding supports WinAnsi; strip unsupported control/emoji characters cleanly
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

export async function processPdfJob(
  slug: string,
  files: UploadedInputFile[],
  options: Record<string, string>,
  limits: { maxPages: number; maxBatchFiles: number }
): Promise<ProcessedOutput> {
  if (!files || files.length === 0) {
    throw new PdfProcessingError('No input file was uploaded.');
  }

  const primary = files[0];
  const baseName = sanitizeBaseName(primary.originalname);

  switch (slug) {
    case 'merge-pdf': {
      if (files.length < 2) {
        throw new PdfProcessingError('Please upload at least 2 PDF files to merge.');
      }
      if (files.length > limits.maxBatchFiles) {
        throw new PdfProcessingError(`Maximum ${limits.maxBatchFiles} files allowed per batch.`);
      }
      const merged = await PDFDocument.create();
      let totalPages = 0;
      for (const f of files) {
        const src = await loadEditablePdf(f.buffer, limits.maxPages);
        totalPages += src.getPageCount();
        if (totalPages > limits.maxPages * 2) {
          throw new PdfProcessingError(`Combined page count (${totalPages}) exceeds processing safety limit.`);
        }
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const bytes = Buffer.from(await merged.save());
      return {
        buffer: bytes,
        outputFilename: `${baseName}_merged.pdf`,
        mimeType: 'application/pdf',
        pageCount: merged.getPageCount(),
        summary: `Merged ${files.length} PDF files into ${merged.getPageCount()} pages.`,
      };
    }

    case 'split-pdf': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const total = src.getPageCount();
      const mode = options.splitMode || 'all';

      if (mode === 'range') {
        const rangeStr = options.pageRange || '1';
        const indices = parsePageSelection(rangeStr, total);
        const outDoc = await PDFDocument.create();
        const copied = await outDoc.copyPages(src, indices);
        copied.forEach((p) => outDoc.addPage(p));
        const bytes = Buffer.from(await outDoc.save());
        return {
          buffer: bytes,
          outputFilename: `${baseName}_split.pdf`,
          mimeType: 'application/pdf',
          pageCount: outDoc.getPageCount(),
          summary: `Extracted ${outDoc.getPageCount()} page(s) into a split PDF.`,
        };
      }

      const zip = new JSZip();
      for (let i = 0; i < total; i++) {
        const single = await PDFDocument.create();
        const [page] = await single.copyPages(src, [i]);
        single.addPage(page);
        const bytes = await single.save();
        zip.file(`${baseName}_page_${String(i + 1).padStart(3, '0')}.pdf`, bytes);
      }
      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      return {
        buffer: zipBuffer,
        outputFilename: `${baseName}_split_pages.zip`,
        mimeType: 'application/zip',
        pageCount: total,
        summary: `Split ${total} pages into ${total} individual PDFs inside a ZIP archive.`,
      };
    }

    case 'extract-pages': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const indices = parsePageSelection(options.pageRange || '1', src.getPageCount());
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, indices);
      copied.forEach((p) => out.addPage(p));
      return {
        buffer: Buffer.from(await out.save()),
        outputFilename: `${baseName}_extracted.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Extracted ${out.getPageCount()} page(s) from ${src.getPageCount()}-page document.`,
      };
    }

    case 'delete-pages': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const total = src.getPageCount();
      const toDelete = new Set(parsePageSelection(options.pageRange || '', total));
      const keepIndices = src.getPageIndices().filter((idx) => !toDelete.has(idx));
      if (keepIndices.length === 0) {
        throw new PdfProcessingError('Cannot delete every page. At least 1 page must remain.');
      }
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, keepIndices);
      copied.forEach((p) => out.addPage(p));
      return {
        buffer: Buffer.from(await out.save()),
        outputFilename: `${baseName}_trimmed.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Removed ${toDelete.size} page(s); ${out.getPageCount()} page(s) remaining.`,
      };
    }

    case 'reorder-pages': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const total = src.getPageCount();
      const orderStr = (options.pageOrder || '').trim();
      const indices = parsePageSelection(orderStr, total);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, indices);
      copied.forEach((p) => out.addPage(p));
      return {
        buffer: Buffer.from(await out.save()),
        outputFilename: `${baseName}_reordered.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Reordered document into ${out.getPageCount()} pages.`,
      };
    }

    case 'rotate-pages': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const total = src.getPageCount();
      const angleNum = Number(options.angle || '90');
      if (![90, 180, 270].includes(angleNum)) {
        throw new PdfProcessingError('Rotation angle must be 90, 180, or 270 degrees.');
      }
      const targetSpec = (options.pageRange || '').trim();
      const targetIndices = targetSpec ? new Set(parsePageSelection(targetSpec, total)) : new Set(src.getPageIndices());
      const pages = src.getPages();
      pages.forEach((page, idx) => {
        if (targetIndices.has(idx)) {
          const current = page.getRotation().angle;
          page.setRotation(degrees((current + angleNum) % 360));
        }
      });
      return {
        buffer: Buffer.from(await src.save()),
        outputFilename: `${baseName}_rotated.pdf`,
        mimeType: 'application/pdf',
        pageCount: total,
        summary: `Rotated ${targetIndices.size} page(s) by ${angleNum}°.`,
      };
    }

    case 'add-watermark': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const text = toLatinSafe((options.watermarkText || 'CONFIDENTIAL').trim().slice(0, 80));
      if (!text) throw new PdfProcessingError('Watermark text cannot be empty.');
      const opacity = Math.min(1, Math.max(0.08, Number(options.opacity || '0.25')));
      const fontSize = Math.min(96, Math.max(12, Number(options.fontSize || '42')));
      const angle = Number(options.angle ?? '-45');
      const tiled = options.tiled === 'true';

      const font = await src.embedFont(StandardFonts.HelveticaBold);
      for (const page of src.getPages()) {
        const { width, height } = page.getSize();
        const textWidth = font.widthOfTextAtSize(text, fontSize);
        if (tiled) {
          for (let y = 80; y < height; y += 180) {
            for (let x = 40; x < width; x += Math.max(200, textWidth + 70)) {
              page.drawText(text, {
                x,
                y,
                size: fontSize * 0.65,
                font,
                color: rgb(0.35, 0.4, 0.48),
                opacity,
                rotate: degrees(angle),
              });
            }
          }
        } else {
          page.drawText(text, {
            x: Math.max(24, (width - textWidth * 0.7) / 2),
            y: height / 2,
            size: fontSize,
            font,
            color: rgb(0.35, 0.4, 0.48),
            opacity,
            rotate: degrees(angle),
          });
        }
      }
      return {
        buffer: Buffer.from(await src.save()),
        outputFilename: `${baseName}_watermarked.pdf`,
        mimeType: 'application/pdf',
        pageCount: src.getPageCount(),
        summary: `Applied "${text}" watermark across ${src.getPageCount()} page(s).`,
      };
    }

    case 'add-page-numbers': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const total = src.getPageCount();
      const startNum = Math.max(1, Number(options.startNumber || '1'));
      const position = options.position || 'bottom-center';
      const format = options.format || 'simple'; // 'simple' | 'of-total'
      const font = await src.embedFont(StandardFonts.Helvetica);
      const fontSize = 11;

      src.getPages().forEach((page, idx) => {
        const { width, height } = page.getSize();
        const num = idx + startNum;
        const label = format === 'of-total' ? `Page ${num} of ${total + startNum - 1}` : `${num}`;
        const labelW = font.widthOfTextAtSize(label, fontSize);
        const y = position.startsWith('top') ? height - 28 : 22;
        let x = (width - labelW) / 2;
        if (position.endsWith('left')) x = 36;
        if (position.endsWith('right')) x = width - labelW - 36;

        page.drawText(label, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(0.2, 0.25, 0.33),
        });
      });

      return {
        buffer: Buffer.from(await src.save()),
        outputFilename: `${baseName}_numbered.pdf`,
        mimeType: 'application/pdf',
        pageCount: total,
        summary: `Added page numbers to ${total} page(s).`,
      };
    }

    case 'edit-pdf': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const text = toLatinSafe((options.annotationText || '').trim().slice(0, 500));
      if (!text) throw new PdfProcessingError('Please enter text to add to the PDF.');
      const total = src.getPageCount();
      const targetPage = Math.min(total, Math.max(1, Number(options.pageNumber || '1')));
      const xPct = Math.min(90, Math.max(5, Number(options.xPercent || '10')));
      const yPct = Math.min(90, Math.max(5, Number(options.yPercent || '85')));
      const fontSize = Math.min(48, Math.max(8, Number(options.fontSize || '14')));
      const colorHex = options.color || 'navy';

      const colorMap: Record<string, ReturnType<typeof rgb>> = {
        navy: rgb(0.06, 0.09, 0.16),
        green: rgb(0.08, 0.5, 0.24),
        red: rgb(0.75, 0.14, 0.14),
        blue: rgb(0.11, 0.31, 0.85),
      };

      const font = await src.embedFont(StandardFonts.HelveticaBold);
      const page = src.getPage(targetPage - 1);
      const { width, height } = page.getSize();
      const lines = wrapLinesForPdf(text, 70);
      const startX = (xPct / 100) * width;
      let startY = (yPct / 100) * height;

      for (const line of lines) {
        page.drawText(line, {
          x: startX,
          y: startY,
          size: fontSize,
          font,
          color: colorMap[colorHex] || colorMap.navy,
        });
        startY -= fontSize * 1.35;
      }

      return {
        buffer: Buffer.from(await src.save()),
        outputFilename: `${baseName}_edited.pdf`,
        mimeType: 'application/pdf',
        pageCount: total,
        summary: `Added text annotation onto page ${targetPage}.`,
      };
    }

    case 'sign-pdf': {
      const src = await loadEditablePdf(primary.buffer, limits.maxPages);
      const total = src.getPageCount();
      const targetPage = Math.min(total, Math.max(1, Number(options.pageNumber || String(total))));
      const placement = options.placement || 'bottom-right';
      const page = src.getPage(targetPage - 1);
      const { width, height } = page.getSize();

      const signatureDataUrl = options.signatureDataUrl || '';
      const typedSignature = toLatinSafe((options.typedSignature || '').trim().slice(0, 80));

      let boxX = width - 210;
      let boxY = 48;
      if (placement === 'bottom-left') {
        boxX = 48;
        boxY = 48;
      } else if (placement === 'bottom-center') {
        boxX = (width - 170) / 2;
        boxY = 48;
      } else if (placement === 'top-right') {
        boxX = width - 210;
        boxY = height - 110;
      }

      if (signatureDataUrl.startsWith('data:image/png;base64,')) {
        const b64 = signatureDataUrl.replace(/^data:image\/png;base64,/, '');
        const pngBytes = Buffer.from(b64, 'base64');
        const sigImg = await src.embedPng(pngBytes);
        const scaled = sigImg.scaleToFit(170, 64);
        page.drawImage(sigImg, {
          x: boxX,
          y: boxY,
          width: scaled.width,
          height: scaled.height,
        });
      } else if (typedSignature) {
        const italicFont = await src.embedFont(StandardFonts.TimesRomanBoldItalic);
        page.drawText(typedSignature, {
          x: boxX,
          y: boxY + 14,
          size: 22,
          font: italicFont,
          color: rgb(0.06, 0.14, 0.35),
        });
      } else {
        throw new PdfProcessingError('Please draw a signature or type your name to sign.');
      }

      return {
        buffer: Buffer.from(await src.save()),
        outputFilename: `${baseName}_signed.pdf`,
        mimeType: 'application/pdf',
        pageCount: total,
        summary: `Placed signature on page ${targetPage} of ${total}.`,
      };
    }

    case 'jpg-to-pdf': {
      if (files.length > limits.maxBatchFiles) {
        throw new PdfProcessingError(`Maximum ${limits.maxBatchFiles} images allowed per batch.`);
      }
      const pageSizeOpt = options.pageSize || 'fit'; // 'fit' | 'a4' | 'letter'
      const out = await PDFDocument.create();

      for (const f of files) {
        let embedded;
        if (hasJpegHeader(f.buffer)) {
          embedded = await out.embedJpg(f.buffer);
        } else if (hasPngHeader(f.buffer)) {
          embedded = await out.embedPng(f.buffer);
        } else {
          throw new PdfProcessingError(`"${f.originalname}" is not a valid JPG or PNG image.`);
        }

        const dims = embedded.scale(1);
        let pageW = dims.width;
        let pageH = dims.height;
        if (pageSizeOpt === 'a4') {
          pageW = dims.width > dims.height ? 841.89 : 595.28;
          pageH = dims.width > dims.height ? 595.28 : 841.89;
        } else if (pageSizeOpt === 'letter') {
          pageW = dims.width > dims.height ? 792 : 612;
          pageH = dims.width > dims.height ? 612 : 792;
        }

        const page = out.addPage([pageW, pageH]);
        const fit = embedded.scaleToFit(pageW - (pageSizeOpt === 'fit' ? 0 : 40), pageH - (pageSizeOpt === 'fit' ? 0 : 40));
        page.drawImage(embedded, {
          x: (pageW - fit.width) / 2,
          y: (pageH - fit.height) / 2,
          width: fit.width,
          height: fit.height,
        });
      }

      return {
        buffer: Buffer.from(await out.save()),
        outputFilename: `${baseName}_images.pdf`,
        mimeType: 'application/pdf',
        pageCount: out.getPageCount(),
        summary: `Converted ${files.length} image(s) into a ${out.getPageCount()}-page PDF.`,
      };
    }

    case 'pdf-to-jpg': {
      const info = await inspectPdfBuffer(primary.buffer);
      if (info.isEncrypted) {
        throw new PdfProcessingError('This PDF is password-protected. Please unlock it first.');
      }
      if (info.pageCount > Math.min(25, limits.maxPages)) {
        throw new PdfProcessingError('PDF to JPG is limited to 25 pages per job on the free tier.');
      }
      const dpi = ['72', '150', '200'].includes(options.dpi || '') ? options.dpi : '150';
      const tmp = await createScopedTempDir();
      try {
        const inputPath = path.join(tmp, 'input.pdf');
        const outPattern = path.join(tmp, 'page-%03d.jpg');
        await fs.writeFile(inputPath, primary.buffer);
        await runGhostscript([
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=jpeg',
          `-r${dpi}`,
          '-dJPEGQ=85',
          `-sOutputFile=${outPattern}`,
          inputPath,
        ]);

        const entries = (await fs.readdir(tmp)).filter((f) => f.endsWith('.jpg')).sort();
        if (entries.length === 0) {
          throw new PdfProcessingError('No page images were generated from this PDF.', 422);
        }

        if (entries.length === 1) {
          const jpgBuf = await fs.readFile(path.join(tmp, entries[0]));
          return {
            buffer: jpgBuf,
            outputFilename: `${baseName}_page_1.jpg`,
            mimeType: 'image/jpeg',
            pageCount: 1,
            summary: `Rendered 1 page at ${dpi} DPI to JPEG.`,
          };
        }

        const zip = new JSZip();
        for (const entry of entries) {
          zip.file(`${baseName}_${entry}`, await fs.readFile(path.join(tmp, entry)));
        }
        const zipBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
        return {
          buffer: zipBuf,
          outputFilename: `${baseName}_jpg_pages.zip`,
          mimeType: 'application/zip',
          pageCount: entries.length,
          summary: `Rendered ${entries.length} pages at ${dpi} DPI into a ZIP archive.`,
        };
      } finally {
        await removeTempDir(tmp);
      }
    }

    case 'compress-pdf': {
      const info = await inspectPdfBuffer(primary.buffer);
      if (info.isEncrypted) {
        throw new PdfProcessingError('This PDF is password-protected. Please unlock it before compressing.');
      }
      if (info.pageCount > limits.maxPages) {
        throw new PdfProcessingError(`PDF exceeds the ${limits.maxPages}-page limit.`);
      }
      const presetMap: Record<string, string> = {
        screen: '/screen',
        ebook: '/ebook',
        printer: '/printer',
      };
      const preset = presetMap[options.quality || 'ebook'] || '/ebook';
      const tmp = await createScopedTempDir();
      try {
        const inPath = path.join(tmp, 'in.pdf');
        const outPath = path.join(tmp, 'out.pdf');
        await fs.writeFile(inPath, primary.buffer);
        await runGhostscript([
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=pdfwrite',
          '-dCompatibilityLevel=1.4',
          `-dPDFSETTINGS=${preset}`,
          `-sOutputFile=${outPath}`,
          inPath,
        ]);
        const compressed = await fs.readFile(outPath);
        await inspectPdfBuffer(compressed);
        const savedPct = Math.round(((primary.buffer.length - compressed.length) / primary.buffer.length) * 100);
        const note =
          savedPct > 0
            ? `Reduced file size by ${savedPct}% (${(primary.buffer.length / 1024).toFixed(1)} KB → ${(compressed.length / 1024).toFixed(1)} KB).`
            : `Processed with ${preset.slice(1)} profile (${(compressed.length / 1024).toFixed(1)} KB). File was already compact.`;
        return {
          buffer: compressed,
          outputFilename: `${baseName}_compressed.pdf`,
          mimeType: 'application/pdf',
          pageCount: info.pageCount,
          summary: note,
        };
      } finally {
        await removeTempDir(tmp);
      }
    }

    case 'repair-pdf': {
      if (!hasPdfHeader(primary.buffer)) {
        throw new PdfProcessingError('File does not contain a valid PDF header.');
      }
      const tmp = await createScopedTempDir();
      try {
        const inPath = path.join(tmp, 'broken.pdf');
        const outPath = path.join(tmp, 'repaired.pdf');
        await fs.writeFile(inPath, primary.buffer);
        await runGhostscript([
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=pdfwrite',
          `-sOutputFile=${outPath}`,
          inPath,
        ]);
        const repaired = await fs.readFile(outPath);
        const check = await inspectPdfBuffer(repaired);
        return {
          buffer: repaired,
          outputFilename: `${baseName}_repaired.pdf`,
          mimeType: 'application/pdf',
          pageCount: check.pageCount,
          summary: `Rebuilt PDF cross-references and verified ${check.pageCount} readable page(s).`,
        };
      } finally {
        await removeTempDir(tmp);
      }
    }

    case 'protect-pdf': {
      const info = await inspectPdfBuffer(primary.buffer);
      if (info.isEncrypted) {
        throw new PdfProcessingError('This PDF is already password-protected.');
      }
      const password = (options.password || '').trim();
      if (password.length < 4 || password.length > 64) {
        throw new PdfProcessingError('Please choose a password between 4 and 64 characters.');
      }
      const tmp = await createScopedTempDir();
      try {
        const inPath = path.join(tmp, 'in.pdf');
        const outPath = path.join(tmp, 'protected.pdf');
        await fs.writeFile(inPath, primary.buffer);
        await runGhostscript([
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=pdfwrite',
          '-dCompatibilityLevel=1.4',
          `-sOwnerPassword=${password}_owner`,
          `-sUserPassword=${password}`,
          '-dEncryptionR=3',
          '-dKeyLength=128',
          `-sOutputFile=${outPath}`,
          inPath,
        ]);
        const protectedBuf = await fs.readFile(outPath);
        return {
          buffer: protectedBuf,
          outputFilename: `${baseName}_protected.pdf`,
          mimeType: 'application/pdf',
          pageCount: info.pageCount,
          summary: `Encrypted ${info.pageCount}-page PDF with 128-bit password protection.`,
        };
      } finally {
        await removeTempDir(tmp);
      }
    }

    case 'unlock-pdf': {
      if (options.authorized !== 'true') {
        throw new PdfProcessingError('Please confirm that you are authorized to unlock this document.');
      }
      const password = options.password || '';
      if (!password) {
        throw new PdfProcessingError('Please enter the current PDF password.');
      }
      if (!hasPdfHeader(primary.buffer)) {
        throw new PdfProcessingError('Invalid PDF file.');
      }
      const tmp = await createScopedTempDir();
      try {
        const inPath = path.join(tmp, 'locked.pdf');
        const outPath = path.join(tmp, 'unlocked.pdf');
        await fs.writeFile(inPath, primary.buffer);
        await runGhostscript([
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=pdfwrite',
          `-sPDFPassword=${password}`,
          `-sOutputFile=${outPath}`,
          inPath,
        ]);
        const unlockedBuf = await fs.readFile(outPath);
        const check = await inspectPdfBuffer(unlockedBuf);
        if (check.isEncrypted) {
          throw new PdfProcessingError('Could not remove encryption with the supplied password.');
        }
        return {
          buffer: unlockedBuf,
          outputFilename: `${baseName}_unlocked.pdf`,
          mimeType: 'application/pdf',
          pageCount: check.pageCount,
          summary: `Unlocked PDF (${check.pageCount} pages verified).`,
        };
      } finally {
        await removeTempDir(tmp);
      }
    }

    case 'pdf-to-word': {
      const info = await inspectPdfBuffer(primary.buffer);
      if (info.isEncrypted) throw new PdfProcessingError('Please unlock this PDF before converting.');
      if (info.pageCount > 40) throw new PdfProcessingError('PDF to Word is limited to 40 pages on the free tier.');

      const pages = await extractPdfTextPages(primary.buffer);
      const children: Paragraph[] = [];
      for (const page of pages) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            children: [new TextRun({ text: `Page ${page.pageNum}`, bold: true })],
          })
        );
        if (page.lines.length === 0) {
          children.push(new Paragraph({ text: '[No selectable text detected on this page — scanned pages require OCR.]' }));
        } else {
          for (const line of page.lines) {
            children.push(new Paragraph({ text: line }));
          }
        }
      }
      const wordDoc = new Document({
        sections: [{ children }],
      });
      const docxBuffer = await Packer.toBuffer(wordDoc);
      return {
        buffer: docxBuffer,
        outputFilename: `${baseName}.docx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        pageCount: pages.length,
        summary: `Extracted text from ${pages.length} PDF page(s) into a Word (.docx) document.`,
      };
    }

    case 'word-to-pdf': {
      if (!hasZipHeader(primary.buffer)) {
        throw new PdfProcessingError('Please upload a valid .docx Word document.');
      }
      const extracted = await mammoth.extractRawText({ buffer: primary.buffer });
      const rawText = extracted.value || '';
      if (!rawText.trim()) {
        throw new PdfProcessingError('No readable text content found inside this DOCX file.');
      }

      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
      const pageW = 595.28;
      const pageH = 841.89;
      const margin = 54;
      const lineHeight = 16;

      let page = pdf.addPage([pageW, pageH]);
      let y = pageH - margin;

      const paragraphs = rawText.split(/\n+/);
      for (let idx = 0; idx < paragraphs.length; idx++) {
        const para = toLatinSafe(paragraphs[idx].trim());
        if (!para) {
          y -= 8;
          continue;
        }
        const isHeading = idx === 0 || (para.length < 65 && !para.endsWith('.'));
        const activeFont = isHeading ? boldFont : font;
        const size = isHeading ? 13 : 11;
        const wrapped = wrapLinesForPdf(para, isHeading ? 68 : 82);

        for (const line of wrapped) {
          if (y < margin + lineHeight) {
            page = pdf.addPage([pageW, pageH]);
            y = pageH - margin;
          }
          page.drawText(line, { x: margin, y, size, font: activeFont, color: rgb(0.08, 0.12, 0.2) });
          y -= lineHeight;
        }
        y -= 6;
      }

      if (pdf.getPageCount() > limits.maxPages) {
        throw new PdfProcessingError(`Generated PDF exceeds the ${limits.maxPages}-page limit.`);
      }

      return {
        buffer: Buffer.from(await pdf.save()),
        outputFilename: `${baseName}.pdf`,
        mimeType: 'application/pdf',
        pageCount: pdf.getPageCount(),
        summary: `Converted DOCX document into a ${pdf.getPageCount()}-page PDF.`,
      };
    }

    case 'pdf-to-excel': {
      const info = await inspectPdfBuffer(primary.buffer);
      if (info.isEncrypted) throw new PdfProcessingError('Please unlock this PDF before converting.');
      if (info.pageCount > 30) throw new PdfProcessingError('PDF to Excel is limited to 30 pages on the free tier.');

      const pages = await extractPdfTextPages(primary.buffer);
      const wb = XLSX.utils.book_new();
      for (const page of pages) {
        const sheetRows = page.rows.length > 0 ? page.rows : [['No selectable table text found on this page']];
        const ws = XLSX.utils.aoa_to_sheet(sheetRows);
        XLSX.utils.book_append_sheet(wb, ws, `Page_${page.pageNum}`);
      }
      const xlsxBuf = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
      return {
        buffer: xlsxBuf,
        outputFilename: `${baseName}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        pageCount: pages.length,
        summary: `Extracted ${pages.length} worksheet(s) into an Excel (.xlsx) workbook.`,
      };
    }

    case 'excel-to-pdf': {
      let wb: XLSX.WorkBook;
      try {
        wb = XLSX.read(primary.buffer, { type: 'buffer' });
      } catch {
        throw new PdfProcessingError('Unable to read spreadsheet file. Please upload a valid XLSX, XLS, or CSV file.');
      }
      if (!wb.SheetNames.length) {
        throw new PdfProcessingError('Spreadsheet contains no worksheets.');
      }

      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
      const pageW = 841.89; // A4 landscape for better table width
      const pageH = 595.28;
      const margin = 40;

      for (const sheetName of wb.SheetNames.slice(0, 10)) {
        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '' }) as Array<Array<string | number | boolean>>;
        let page = pdf.addPage([pageW, pageH]);
        let y = pageH - margin;

        page.drawText(toLatinSafe(`Sheet: ${sheetName}`), {
          x: margin,
          y,
          size: 13,
          font: boldFont,
          color: rgb(0.06, 0.1, 0.2),
        });
        y -= 24;

        const maxCols = Math.min(8, Math.max(1, ...rows.map((r) => r.length)));
        const colW = (pageW - margin * 2) / maxCols;

        for (let rIdx = 0; rIdx < rows.slice(0, 500).length; rIdx++) {
          if (y < margin + 18) {
            page = pdf.addPage([pageW, pageH]);
            y = pageH - margin;
          }
          const row = rows[rIdx];
          for (let c = 0; c < maxCols; c++) {
            const cellText = toLatinSafe(String(row[c] ?? '')).slice(0, 26);
            page.drawText(cellText, {
              x: margin + c * colW + 2,
              y,
              size: 9.5,
              font: rIdx === 0 ? boldFont : font,
              color: rgb(0.12, 0.16, 0.24),
            });
          }
          page.drawLine({
            start: { x: margin, y: y - 4 },
            end: { x: pageW - margin, y: y - 4 },
            thickness: 0.4,
            color: rgb(0.85, 0.88, 0.92),
          });
          y -= 18;
        }
      }

      return {
        buffer: Buffer.from(await pdf.save()),
        outputFilename: `${baseName}.pdf`,
        mimeType: 'application/pdf',
        pageCount: pdf.getPageCount(),
        summary: `Converted ${wb.SheetNames.length} worksheet(s) into a ${pdf.getPageCount()}-page landscape PDF.`,
      };
    }

    case 'pdf-to-powerpoint': {
      const info = await inspectPdfBuffer(primary.buffer);
      if (info.isEncrypted) throw new PdfProcessingError('Please unlock this PDF before converting.');
      if (info.pageCount > 25) throw new PdfProcessingError('PDF to PowerPoint is limited to 25 pages on the free tier.');

      const textPages = await extractPdfTextPages(primary.buffer);
      const tmp = await createScopedTempDir();
      try {
        const inPath = path.join(tmp, 'in.pdf');
        const outPattern = path.join(tmp, 'slide-%03d.png');
        await fs.writeFile(inPath, primary.buffer);
        await runGhostscript([
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=png16m',
          '-r120',
          `-sOutputFile=${outPattern}`,
          inPath,
        ]);

        const slideImgs = (await fs.readdir(tmp)).filter((f) => f.endsWith('.png')).sort();
        const pptx = new PptxGenJS();
        pptx.layout = 'LAYOUT_WIDE';

        for (let i = 0; i < slideImgs.length; i++) {
          const imgBuf = await fs.readFile(path.join(tmp, slideImgs[i]));
          const slide = pptx.addSlide();
          slide.addImage({
            data: `data:image/png;base64,${imgBuf.toString('base64')}`,
            x: 0,
            y: 0,
            w: '100%',
            h: '100%',
            sizing: { type: 'contain', w: 13.33, h: 7.5 },
          });
          const notes = textPages[i]?.lines.join('\n');
          if (notes) slide.addNotes(notes);
        }

        const pptxOut = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
        return {
          buffer: Buffer.from(pptxOut),
          outputFilename: `${baseName}.pptx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          pageCount: slideImgs.length,
          summary: `Converted ${slideImgs.length} PDF page(s) into PowerPoint slides.`,
        };
      } finally {
        await removeTempDir(tmp);
      }
    }

    case 'powerpoint-to-pdf': {
      if (!hasZipHeader(primary.buffer)) {
        throw new PdfProcessingError('Please upload a valid .pptx PowerPoint file.');
      }
      const zip = await JSZip.loadAsync(primary.buffer);
      const slideKeys = Object.keys(zip.files)
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
        .sort((a, b) => {
          const na = Number(a.match(/\d+/)?.[0] || 0);
          const nb = Number(b.match(/\d+/)?.[0] || 0);
          return na - nb;
        });

      if (slideKeys.length === 0) {
        throw new PdfProcessingError('No slides found inside this PowerPoint file.');
      }

      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
      const pageW = 792;
      const pageH = 540;

      for (let i = 0; i < slideKeys.length; i++) {
        const xml = await zip.files[slideKeys[i]].async('string');
        const matches = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) =>
          m[1]
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .trim()
        );
        const texts = matches.filter(Boolean);

        const page = pdf.addPage([pageW, pageH]);
        page.drawText(`Slide ${i + 1}`, {
          x: 44,
          y: pageH - 42,
          size: 11,
          font,
          color: rgb(0.45, 0.5, 0.58),
        });

        let y = pageH - 80;
        if (texts.length === 0) {
          page.drawText('[Visual-only slide — no text blocks detected]', {
            x: 44,
            y,
            size: 13,
            font,
            color: rgb(0.4, 0.45, 0.55),
          });
        } else {
          texts.forEach((txt, idx) => {
            const safe = toLatinSafe(txt);
            const isTitle = idx === 0;
            const lines = wrapLinesForPdf(safe, isTitle ? 54 : 84);
            for (const line of lines) {
              if (y < 44) break;
              page.drawText(line, {
                x: 44,
                y,
                size: isTitle ? 20 : 13,
                font: isTitle ? boldFont : font,
                color: isTitle ? rgb(0.06, 0.1, 0.2) : rgb(0.18, 0.24, 0.32),
              });
              y -= isTitle ? 28 : 20;
            }
            y -= 8;
          });
        }
      }

      return {
        buffer: Buffer.from(await pdf.save()),
        outputFilename: `${baseName}_slides.pdf`,
        mimeType: 'application/pdf',
        pageCount: pdf.getPageCount(),
        summary: `Converted ${slideKeys.length} PowerPoint slide(s) into a PDF.`,
      };
    }

    case 'ocr-pdf': {
      const info = await inspectPdfBuffer(primary.buffer);
      if (info.isEncrypted) throw new PdfProcessingError('Please unlock this PDF before running OCR.');
      if (info.pageCount > 10) throw new PdfProcessingError('OCR PDF is limited to 10 pages per job on free compute.');

      const tmp = await createScopedTempDir();
      try {
        const inPath = path.join(tmp, 'scan.pdf');
        const outPattern = path.join(tmp, 'ocr-%03d.png');
        await fs.writeFile(inPath, primary.buffer);
        await runGhostscript([
          '-dNOPAUSE',
          '-dBATCH',
          '-dSAFER',
          '-sDEVICE=png16m',
          '-r150',
          `-sOutputFile=${outPattern}`,
          inPath,
        ]);

        const pngs = (await fs.readdir(tmp)).filter((f) => f.endsWith('.png')).sort();
        if (pngs.length === 0) throw new PdfProcessingError('Could not render pages for OCR.', 422);

        const outPdf = await PDFDocument.create();
        const font = await outPdf.embedFont(StandardFonts.Helvetica);
        const extractedPages: string[] = [];

        const worker = await Tesseract.createWorker('eng', 1, { cachePath: os.tmpdir() });
        try {
          for (let i = 0; i < pngs.length; i++) {
            const imgBuf = await fs.readFile(path.join(tmp, pngs[i]));
            const { data } = await worker.recognize(imgBuf);
            const pageText = toLatinSafe((data.text || '').trim());
            extractedPages.push(`--- Page ${i + 1} ---\n${pageText || '[No text recognized]'}`);

            const embeddedPng = await outPdf.embedPng(imgBuf);
            const dims = embeddedPng.scale(72 / 150);
            const page = outPdf.addPage([dims.width, dims.height]);

            // Draw invisible OCR text layer behind the scanned image so text is searchable/selectable
            const lines = pageText.split('\n').filter(Boolean).slice(0, 60);
            let ty = dims.height - 28;
            for (const line of lines) {
              page.drawText(line.slice(0, 120), {
                x: 24,
                y: Math.max(12, ty),
                size: 10,
                font,
                color: rgb(0, 0, 0),
                opacity: 0.01,
              });
              ty -= 13;
            }
            page.drawImage(embeddedPng, { x: 0, y: 0, width: dims.width, height: dims.height });
          }
        } finally {
          await worker.terminate();
        }

        const preview = extractedPages.join('\n\n').slice(0, 4000);
        return {
          buffer: Buffer.from(await outPdf.save()),
          outputFilename: `${baseName}_ocr.pdf`,
          mimeType: 'application/pdf',
          pageCount: outPdf.getPageCount(),
          summary: `Completed English OCR across ${outPdf.getPageCount()} page(s) and built a searchable PDF.`,
          extractedTextPreview: preview,
        };
      } catch (err) {
        if (err instanceof PdfProcessingError) throw err;
        throw new PdfProcessingError(
          'OCR engine could not initialize language data in this environment. Try again or use a text-based PDF.',
          503
        );
      } finally {
        await removeTempDir(tmp);
      }
    }

    default:
      throw new PdfProcessingError(`Unknown PDF tool "${slug}".`, 404);
  }
}
