export type ToolCategory =
  | 'Organize PDF'
  | 'Document Conversion'
  | 'Image Conversion'
  | 'Spreadsheet Conversion'
  | 'Presentation Conversion'
  | 'Optimize & Repair'
  | 'Security'
  | 'Edit & Annotate';

export interface ToolDefinition {
  slug: string;
  title: string;
  shortDescription: string;
  category: ToolCategory;
  iconName: string;
  sortOrder: number;
  enabled: boolean;
  popular: boolean;
  acceptedExtensions: string[];
  acceptedMimeTypes: string[];
  acceptAttr: string;
  multiple: boolean;
  minFiles: number;
  maxFiles: number;
  maxFileSizeMb: number;
  maxPages: number;
  limitationNote: string;
  outputLabel: string;
}

export interface AppSettings {
  maxFileSizeMb: number;
  maxPages: number;
  maxBatchFiles: number;
  rateLimitPerMin: number;
  maintenanceEnabled: boolean;
  maintenanceNotice: string;
}

export interface ProcessResultMeta {
  downloadToken: string;
  outputFilename: string;
  mimeType: string;
  outputSizeBytes: number;
  inputSizeBytes: number;
  pageCount?: number;
  expiresInSeconds: number;
  summary: string;
  extractedTextPreview?: string;
}

export interface FeedbackItem {
  id: string;
  rating: number;
  category: 'Suggestion' | 'Bug Report' | 'Conversion Problem' | 'General Feedback';
  message: string;
  status: 'Pending' | 'Reviewed' | 'Resolved';
  created_at: string;
  updated_at?: string;
}

export interface AdminOverviewData {
  registeredUsersCount: number | null;
  totalProcessedJobs: number;
  totalFailedJobs: number;
  activeTempJobs: number;
  supabaseConfigured: boolean;
  usageByTool: Array<{
    tool_slug: string;
    success_count: number;
    failure_count: number;
    last_used_at: string | null;
  }>;
}

export interface AdminAuditLog {
  id: string;
  admin_email: string;
  action: string;
  target: string;
  details: Record<string, unknown>;
  created_at: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  maxFileSizeMb: 15,
  maxPages: 50,
  maxBatchFiles: 10,
  rateLimitPerMin: 20,
  maintenanceEnabled: false,
  maintenanceNotice: '',
};

export const TOOL_CATEGORIES: ToolCategory[] = [
  'Organize PDF',
  'Document Conversion',
  'Image Conversion',
  'Spreadsheet Conversion',
  'Presentation Conversion',
  'Optimize & Repair',
  'Security',
  'Edit & Annotate',
];

export const TOOL_CATALOG: ToolDefinition[] = [
  {
    slug: 'merge-pdf',
    title: 'Merge PDF',
    shortDescription: 'Combine multiple PDF files into one ordered document in seconds.',
    category: 'Organize PDF',
    iconName: 'Layers',
    sortOrder: 1,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: true,
    minFiles: 2,
    maxFiles: 10,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Password-protected PDFs must be unlocked before merging. Interactive form scripts may flatten.',
    outputLabel: 'Merged PDF (.pdf)',
  },
  {
    slug: 'split-pdf',
    title: 'Split PDF',
    shortDescription: 'Separate a PDF into individual page files or custom page ranges.',
    category: 'Organize PDF',
    iconName: 'Scissors',
    sortOrder: 2,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Multi-file splits are packaged inside a standard ZIP archive for single-click download.',
    outputLabel: 'Split PDF / Archive (.zip or .pdf)',
  },
  {
    slug: 'compress-pdf',
    title: 'Compress PDF',
    shortDescription: 'Reduce PDF file size using Ghostscript optimization presets.',
    category: 'Optimize & Repair',
    iconName: 'Minimize2',
    sortOrder: 3,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Already-compressed PDFs or text-only files may show smaller percentage reductions.',
    outputLabel: 'Compressed PDF (.pdf)',
  },
  {
    slug: 'sign-pdf',
    title: 'Sign PDF',
    shortDescription: 'Draw or type a signature and place it directly onto any PDF page.',
    category: 'Edit & Annotate',
    iconName: 'PenTool',
    sortOrder: 4,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Applies a visual signature stamp to the PDF page (not a cryptographic PKCS#7 certificate).',
    outputLabel: 'Signed PDF (.pdf)',
  },
  {
    slug: 'pdf-to-word',
    title: 'PDF to Word',
    shortDescription: 'Extract readable paragraphs from PDF files into editable DOCX documents.',
    category: 'Document Conversion',
    iconName: 'FileText',
    sortOrder: 5,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 40,
    limitationNote: 'Best for text-based PDFs. Complex multi-column layouts, embedded fonts, and scanned pages without OCR may lose exact formatting.',
    outputLabel: 'Word Document (.docx)',
  },
  {
    slug: 'word-to-pdf',
    title: 'Word to PDF',
    shortDescription: 'Convert DOCX Word documents into clean, shareable PDF pages.',
    category: 'Document Conversion',
    iconName: 'FileCheck2',
    sortOrder: 6,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.docx'],
    acceptedMimeTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    acceptAttr: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Supports .docx files. Preserves text structure and headings; complex Word floating shapes, macros, and custom fonts may simplify.',
    outputLabel: 'PDF Document (.pdf)',
  },
  {
    slug: 'pdf-to-powerpoint',
    title: 'PDF to PowerPoint',
    shortDescription: 'Turn each PDF page into a crisp PowerPoint slide with extracted notes.',
    category: 'Presentation Conversion',
    iconName: 'Presentation',
    sortOrder: 7,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 25,
    limitationNote: 'Renders each page as a crisp slide image and attaches extracted text to speaker notes; individual vector elements are flattened.',
    outputLabel: 'PowerPoint Deck (.pptx)',
  },
  {
    slug: 'powerpoint-to-pdf',
    title: 'PowerPoint to PDF',
    shortDescription: 'Convert PPTX slide decks into portable PDF slide handouts.',
    category: 'Presentation Conversion',
    iconName: 'MonitorPlay',
    sortOrder: 8,
    enabled: true,
    popular: false,
    acceptedExtensions: ['.pptx'],
    acceptedMimeTypes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    acceptAttr: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Supports .pptx files. Extracts slide titles and body text onto clean landscape PDF slides; animations and SmartArt graphics are omitted.',
    outputLabel: 'PDF Slides (.pdf)',
  },
  {
    slug: 'pdf-to-excel',
    title: 'PDF to Excel',
    shortDescription: 'Extract tabular text and rows from PDF files into XLSX spreadsheets.',
    category: 'Spreadsheet Conversion',
    iconName: 'Table2',
    sortOrder: 9,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 30,
    limitationNote: 'Detects columns via text coordinates. Irregular layouts, merged cells, or scanned tables may require cleanup in Excel.',
    outputLabel: 'Excel Workbook (.xlsx)',
  },
  {
    slug: 'excel-to-pdf',
    title: 'Excel to PDF',
    shortDescription: 'Convert XLSX, XLS, or CSV spreadsheets into formatted PDF tables.',
    category: 'Spreadsheet Conversion',
    iconName: 'FileSpreadsheet',
    sortOrder: 10,
    enabled: true,
    popular: false,
    acceptedExtensions: ['.xlsx', '.xls', '.csv'],
    acceptedMimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
    ],
    acceptAttr: '.xlsx,.xls,.csv',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Renders spreadsheet cell values into structured PDF tables; charts, pivot visuals, and wide sheets wrap or truncate to fit page width.',
    outputLabel: 'PDF Table (.pdf)',
  },
  {
    slug: 'pdf-to-jpg',
    title: 'PDF to JPG',
    shortDescription: 'Render PDF pages into crisp JPEG images ready for sharing.',
    category: 'Image Conversion',
    iconName: 'Image',
    sortOrder: 11,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 25,
    limitationNote: 'Single-page PDFs download directly as a JPG; multi-page PDFs bundle into a ZIP archive.',
    outputLabel: 'JPEG Image / Archive (.jpg or .zip)',
  },
  {
    slug: 'jpg-to-pdf',
    title: 'JPG to PDF',
    shortDescription: 'Convert one or more JPG or PNG images into a cleanly sized PDF.',
    category: 'Image Conversion',
    iconName: 'FileImage',
    sortOrder: 12,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.jpg', '.jpeg', '.png'],
    acceptedMimeTypes: ['image/jpeg', 'image/png'],
    acceptAttr: '.jpg,.jpeg,.png,image/jpeg,image/png',
    multiple: true,
    minFiles: 1,
    maxFiles: 10,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Supports JPG and PNG images up to the batch limit. Choose A4, Letter, or exact image dimensions.',
    outputLabel: 'PDF Document (.pdf)',
  },
  {
    slug: 'rotate-pages',
    title: 'Rotate Pages',
    shortDescription: 'Rotate all or selected PDF pages by 90, 180, or 270 degrees.',
    category: 'Organize PDF',
    iconName: 'RotateCw',
    sortOrder: 13,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Rotation updates page orientation metadata cleanly without re-encoding images.',
    outputLabel: 'Rotated PDF (.pdf)',
  },
  {
    slug: 'reorder-pages',
    title: 'Reorder Pages',
    shortDescription: 'Rearrange the exact page sequence of any PDF document.',
    category: 'Organize PDF',
    iconName: 'ArrowUpDown',
    sortOrder: 14,
    enabled: true,
    popular: false,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Specify any valid sequence of existing page numbers (e.g. 3, 1, 2).',
    outputLabel: 'Reordered PDF (.pdf)',
  },
  {
    slug: 'extract-pages',
    title: 'Extract Pages',
    shortDescription: 'Pull specific pages or page ranges out into a clean new PDF.',
    category: 'Organize PDF',
    iconName: 'FileOutput',
    sortOrder: 15,
    enabled: true,
    popular: false,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Original PDF remains untouched; only your selected pages are copied into the output.',
    outputLabel: 'Extracted PDF (.pdf)',
  },
  {
    slug: 'delete-pages',
    title: 'Delete Pages',
    shortDescription: 'Remove unwanted pages from a PDF by page number or range.',
    category: 'Organize PDF',
    iconName: 'Trash2',
    sortOrder: 16,
    enabled: true,
    popular: false,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'At least one page must remain in the resulting PDF.',
    outputLabel: 'Updated PDF (.pdf)',
  },
  {
    slug: 'add-watermark',
    title: 'Add Watermark',
    shortDescription: 'Stamp custom text watermarks across pages with opacity and angle control.',
    category: 'Edit & Annotate',
    iconName: 'Stamp',
    sortOrder: 17,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Watermarks are rendered cleanly into each page overlay.',
    outputLabel: 'Watermarked PDF (.pdf)',
  },
  {
    slug: 'add-page-numbers',
    title: 'Add Page Numbers',
    shortDescription: 'Insert customizable page numbering in headers or footers.',
    category: 'Edit & Annotate',
    iconName: 'Hash',
    sortOrder: 18,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Supports bottom or top alignment with custom starting numbers.',
    outputLabel: 'Numbered PDF (.pdf)',
  },
  {
    slug: 'edit-pdf',
    title: 'Edit PDF',
    shortDescription: 'Add text notes, labels, and callouts onto specific PDF pages.',
    category: 'Edit & Annotate',
    iconName: 'FileEdit',
    sortOrder: 19,
    enabled: true,
    popular: false,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Adds new text overlays onto existing PDF pages; direct reflow of existing embedded paragraph text is not supported.',
    outputLabel: 'Edited PDF (.pdf)',
  },
  {
    slug: 'protect-pdf',
    title: 'Protect PDF',
    shortDescription: 'Encrypt your PDF with a strong user password before sharing.',
    category: 'Security',
    iconName: 'Lock',
    sortOrder: 20,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Uses 128-bit PDF encryption. Store your password safely — we never retain passwords or files.',
    outputLabel: 'Encrypted PDF (.pdf)',
  },
  {
    slug: 'unlock-pdf',
    title: 'Unlock PDF',
    shortDescription: 'Remove password protection when you are authorized and supply the password.',
    category: 'Security',
    iconName: 'Unlock',
    sortOrder: 21,
    enabled: true,
    popular: true,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Authorized unlock only: requires the valid current document password. Password cracking is not supported.',
    outputLabel: 'Unlocked PDF (.pdf)',
  },
  {
    slug: 'repair-pdf',
    title: 'Repair PDF',
    shortDescription: 'Rebuild damaged cross-reference tables and recover readable PDF pages.',
    category: 'Optimize & Repair',
    iconName: 'Wrench',
    sortOrder: 22,
    enabled: true,
    popular: false,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 15,
    maxPages: 50,
    limitationNote: 'Reconstructs PDF structure via Ghostscript. Severely truncated or encrypted files may not be recoverable.',
    outputLabel: 'Repaired PDF (.pdf)',
  },
  {
    slug: 'ocr-pdf',
    title: 'OCR PDF',
    shortDescription: 'Recognize English text in scanned PDF pages and generate a searchable PDF.',
    category: 'Optimize & Repair',
    iconName: 'ScanText',
    sortOrder: 23,
    enabled: false,
    popular: false,
    acceptedExtensions: ['.pdf'],
    acceptedMimeTypes: ['application/pdf'],
    acceptAttr: '.pdf,application/pdf',
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    maxFileSizeMb: 10,
    maxPages: 10,
    limitationNote: 'Temporarily disabled: native Tesseract / OCRmyPDF engine is not available in this free runtime.',
    outputLabel: 'Searchable PDF (.pdf)',
  },
];
