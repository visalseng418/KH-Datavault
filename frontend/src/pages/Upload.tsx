import { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CloudUpload, File, X, Plus, ChevronDown, Eye, EyeOff, XCircle, RefreshCw, Clock } from 'lucide-react';
import { TagDrawer } from '@/components/ui/TagDrawer';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { datasetsApi } from '@/api/datasets';
import { formatFileSize } from '@/lib/dataset-utils';
import { darkToast } from '@/components/ui/dark-toast';
import { DATASET_CATEGORIES, FILE_FORMATS } from '@shared/types/dataset.types';

const ALLOWED_EXTENSIONS = FILE_FORMATS;
type AllowedExt = (typeof ALLOWED_EXTENSIONS)[number];

const CATEGORIES = DATASET_CATEGORIES;

const VISIBILITY_OPTIONS = [
  { value: 'private' as const, Icon: EyeOff, label: 'Private', description: 'Only visible to you' },
  { value: 'public'  as const, Icon: Eye,    label: 'Public',  description: 'Visible to everyone and listed in browse' },
];

function fileExt(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function filenameToTitle(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const LABEL_COL = 'w-36 shrink-0 text-sm font-semibold text-foreground';
const ROW = 'flex items-start gap-4 border-b border-[#e5e7eb] px-6 py-5';

function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec >= 1024 * 1024) return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
  if (bytesPerSec >= 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${Math.round(bytesPerSec)} B/s`;
}

function formatTimeRemaining(seconds: number): string {
  if (seconds >= 60) {
    const m = Math.round(seconds / 60);
    return `${m} minute${m === 1 ? '' : 's'} remaining`;
  }
  return `${seconds} second${seconds === 1 ? '' : 's'} remaining`;
}

export default function Upload() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { document.title = 'Upload Dataset | KH DataHub'; }, []);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [showTagDrawer, setShowTagDrawer] = useState(false);
  const [isPublic, setIsPublic] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadSpeed, setUploadSpeed] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastProgressRef = useRef<{ loaded: number; time: number } | null>(null);

  // Auto-expand textarea
  const autoResize = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };

  // Reset textarea height when description is cleared programmatically
  useEffect(() => {
    if (!description && descriptionRef.current) {
      descriptionRef.current.style.height = 'auto';
    }
  }, [description]);

  const validateAndSetFile = useCallback((f: File) => {
    const ext = fileExt(f.name);
    if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
      setFileError(`Unsupported type ".${ext}". Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`);
      return;
    }
    setFileError('');
    setFile(f);
    setTitle((prev) => prev || filenameToTitle(f.name));
  }, []);

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) validateAndSetFile(dropped);
  };
  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) validateAndSetFile(selected);
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!file) errors.file = 'A dataset file is required.';
    if (title.trim().length < 3) errors.title = 'Title must be at least 3 characters.';
    if (description.trim().length < 10) errors.description = 'Description must be at least 10 characters.';
    if (!category) errors.category = 'Please select a category.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate() || !file) return;

    const form = new FormData();
    form.append('file', file);
    form.append('title', title.trim());
    form.append('description', description.trim());
    form.append('category', category);
    form.append('tags', JSON.stringify(tags));
    form.append('isPublic', String(isPublic));

    setIsUploading(true);
    setProgress(0);
    setUploadSpeed(0);
    setTimeRemaining(null);
    lastProgressRef.current = null;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const trackProgress = (pct: number) => {
      setProgress(pct);
      if (pct >= 100) {
        setIsProcessing(true);
        return;
      }
      const now = Date.now();
      const loaded = (pct / 100) * file.size;
      if (lastProgressRef.current) {
        const dt = (now - lastProgressRef.current.time) / 1000;
        const dl = loaded - lastProgressRef.current.loaded;
        if (dt > 0.1 && dl > 0) {
          const speed = dl / dt;
          setUploadSpeed(speed);
          setTimeRemaining(Math.max(0, Math.round((file.size - loaded) / speed)));
        }
      }
      lastProgressRef.current = { loaded, time: now };
    };

    try {
      const dataset = await datasetsApi.upload(form, trackProgress, controller.signal);
      darkToast('Upload Completed');
      navigate(`/datasets/${dataset.slug}`);
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'CanceledError' || (err as { name?: string })?.name === 'AbortError') {
        setIsUploading(false);
        setIsProcessing(false);
        setProgress(0);
        setUploadSpeed(0);
        setTimeRemaining(null);
        return;
      }
      console.error('Dataset upload failed:', err);
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Upload failed. Please try again.';
      setSubmitError(msg);
      setIsUploading(false);
      setIsProcessing(false);
      setProgress(0);
    }
  };

  const handleReset = () => {
    setFile(null);
    setFileError('');
    setTitle('');
    setDescription('');
    setCategory('');
    setTags([]);
    setIsPublic(false);
    setFieldErrors({});
    setSubmitError('');
    setProgress(0);
    setUploadSpeed(0);
    setTimeRemaining(null);
    setIsProcessing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCancelUpload = () => {
    abortControllerRef.current?.abort();
  };

  const ext = file ? (fileExt(file.name) as AllowedExt) : null;
  const selectedVisibility = VISIBILITY_OPTIONS.find((o) => o.value === (isPublic ? 'public' : 'private'))!;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Upload Dataset</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Share a dataset with the KH DataHub community.
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        {/* Drop zone */}
        <div className="mb-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? 'border-foreground bg-[#f3f4f6]'
                : 'border-[#d1d5db] bg-[#f9fafb] hover:border-[#9ca3af]'
            }`}
          >
            {file ? (
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#e5e7eb]">
                  <File className="size-5 text-foreground" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-medium text-foreground">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatFileSize(file.size)}{ext ? ` · ${ext.toUpperCase()}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setFile(null); setTitle(''); }}
                  className="ml-4 text-muted-foreground hover:text-foreground"
                  aria-label="Remove file"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <>
                <CloudUpload className="mb-4 size-9 text-foreground" />
                <p className="text-sm text-foreground">
                  Drop your file here or{' '}
                  <span className="font-bold underline underline-offset-2">browse</span>
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Supported formats: {ALLOWED_EXTENSIONS.join(', ')} • Max 500 MB
                </p>
              </>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',')}
            onChange={handleFileInput}
            className="hidden"
          />
          {(fileError || fieldErrors.file) && (
            <p className="mt-1.5 text-xs text-destructive">{fileError || fieldErrors.file}</p>
          )}
        </div>

        {/* Form card */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white">

          {/* Title */}
          <div className={ROW}>
            <label htmlFor="title" className={`${LABEL_COL} pt-0.5`}>Title</label>
            <div className="min-w-0 flex-1">
              <input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Cambodia GDP Growth 2000–2024"
                maxLength={255}
                className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-[#9ca3af]"
              />
              {fieldErrors.title && (
                <p className="mt-1 text-xs text-destructive">{fieldErrors.title}</p>
              )}
            </div>
          </div>

          {/* Description */}
          <div className={ROW}>
            <label htmlFor="description" className={`${LABEL_COL} pt-0.5`}>Description</label>
            <div className="min-w-0 flex-1">
              <textarea
                id="description"
                ref={descriptionRef}
                value={description}
                onChange={(e) => { setDescription(e.target.value); autoResize(e.target); }}
                placeholder="Describe the dataset — source, time range, what's included..."
                className="w-full resize-none overflow-hidden bg-transparent text-sm text-foreground outline-none placeholder:text-[#9ca3af]"
                style={{ minHeight: '100px' }}
                rows={1}
              />
              {fieldErrors.description && (
                <p className="mt-1 text-xs text-destructive">{fieldErrors.description}</p>
              )}
            </div>
          </div>

          {/* Category — DropdownMenu */}
          <div className={ROW}>
            <label className={`${LABEL_COL} pt-0.5`}>Category</label>
            <div className="min-w-0 flex-1">
              <DropdownMenu>
                <DropdownMenuTrigger className="flex w-full items-center justify-between bg-transparent outline-none">
                  <span className={`text-sm ${category ? 'text-foreground' : 'text-[#9ca3af]'}`}>
                    {category ? category.charAt(0).toUpperCase() + category.slice(1) : 'Select a category'}
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {CATEGORIES.map((c) => (
                    <DropdownMenuItem
                      key={c}
                      className={category === c ? 'bg-accent' : ''}
                      onClick={() => setCategory(c)}
                    >
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              {fieldErrors.category && (
                <p className="mt-1 text-xs text-destructive">{fieldErrors.category}</p>
              )}
            </div>
          </div>

          {/* Tags */}
          <div className={ROW}>
            <div className={LABEL_COL}>
              <p className="text-sm font-semibold text-foreground">Tags</p>
              <p className="text-xs text-muted-foreground">optional · {tags.length}/5</p>
            </div>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-[#e5e7eb] px-2.5 py-0.5 text-xs text-foreground transition-colors hover:border-[#0f172a]"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                    className="flex items-center text-muted-foreground hover:text-foreground"
                    aria-label={`Remove ${tag}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={() => setShowTagDrawer(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#f3f4f6] px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-[#e5e7eb]"
              >
                <Plus className="size-3" />
                {tags.length === 0 ? 'Add Tags' : 'Edit Tags'}
              </button>
            </div>
          </div>

          {/* Visibility — DropdownMenu, compact, label on left */}
          <div className="flex items-center gap-4 px-6 py-5">
            <div className={LABEL_COL}>
              <p className="text-sm font-semibold text-foreground">Visibility</p>
              <p className="text-xs text-muted-foreground">Who can see this dataset</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] px-3 py-2 text-sm outline-none hover:bg-[#f9fafb]">
                <selectedVisibility.Icon className="size-4 shrink-0 text-foreground" />
                <span className="font-medium text-foreground">{selectedVisibility.label}</span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent side="bottom" align="start" className="min-w-[220px]">
                {VISIBILITY_OPTIONS.map(({ value, Icon, label, description }) => (
                  <DropdownMenuItem
                    key={value}
                    className={`items-start ${(isPublic ? 'public' : 'private') === value ? 'bg-accent' : ''}`}
                    onClick={() => setIsPublic(value === 'public')}
                  >
                    <Icon className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="font-semibold">{label}</p>
                      <p className="text-xs text-muted-foreground">{description}</p>
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {submitError && !isUploading && (
          <p className="mt-3 text-sm text-destructive">{submitError}</p>
        )}

        {isUploading && file ? (
          <div className="mt-4 rounded-2xl border border-[#e5e7eb] bg-[#f9fafb] p-5">
            {/* File info */}
            <div className="mb-4 flex items-center gap-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#e2e8f0]">
                <File className="size-6 text-[#0f172a]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#0f172a]">{file.name}</p>
                <p className="text-xs text-[#64748b]">{formatFileSize(file.size)}</p>
              </div>
              <span className="shrink-0 text-lg font-bold text-[#0f172a]">
                {isProcessing ? '100%' : `${progress}%`}
              </span>
            </div>

            {/* Progress bar */}
            <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-[#e5e7eb]">
              {isProcessing ? (
                <div className="h-full w-full animate-pulse rounded-full bg-[#0f172a]" />
              ) : (
                <div
                  className="h-full rounded-full bg-[#0f172a] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              )}
            </div>

            {/* Speed + ETA  /  Processing message */}
            <div className="mb-4 flex items-center justify-between text-xs text-[#64748b]">
              {isProcessing ? (
                <span className="flex items-center gap-1.5">
                  <RefreshCw className="size-3.5 animate-spin" />
                  Processing on server…
                </span>
              ) : (
                <>
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="size-3.5" />
                    {uploadSpeed > 0 ? formatSpeed(uploadSpeed) : '—'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    {timeRemaining !== null ? formatTimeRemaining(timeRemaining) : '—'}
                  </span>
                </>
              )}
            </div>

            <hr className="mb-4 border-[#e5e7eb]" />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCancelUpload}
                className="flex items-center gap-2 rounded-full border border-[#e5e7eb] px-4 py-2 text-sm font-medium text-[#0f172a] transition-colors hover:border-[#0f172a]"
              >
                <XCircle className="size-4" />
                Cancel Upload
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleReset}
              className="text-sm font-semibold text-foreground hover:text-foreground/70"
            >
              Reset
            </button>
            <button
              type="submit"
              className="rounded-full bg-foreground px-5 py-2 text-sm font-semibold text-background transition-colors hover:bg-foreground/85"
            >
              Create
            </button>
          </div>
        )}
      </form>

      <TagDrawer
        open={showTagDrawer}
        onClose={() => setShowTagDrawer(false)}
        value={tags}
        onChange={setTags}
      />
    </div>
  );
}
