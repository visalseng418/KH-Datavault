import { useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, File, X, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { datasetsApi } from '@/api/datasets';
import { formatFileSize } from '@/lib/dataset-utils';

const ALLOWED_EXTENSIONS = ['csv', 'json', 'xlsx', 'parquet', 'zip'] as const;
type AllowedExt = (typeof ALLOWED_EXTENSIONS)[number];

const CATEGORIES = [
  'economics', 'health', 'education', 'environment',
  'population', 'infrastructure', 'agriculture', 'other',
] as const;

const FORMAT_BADGE: Record<AllowedExt, string> = {
  csv: 'bg-green-50 text-green-700 border-green-200',
  json: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  xlsx: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  parquet: 'bg-purple-50 text-purple-700 border-purple-200',
  zip: 'bg-gray-50 text-gray-700 border-gray-200',
};

function fileExt(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function filenameToTitle(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function Upload() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const validateAndSetFile = useCallback((f: File) => {
    const ext = fileExt(f.name);
    if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
      setFileError(`Unsupported type ".${ext}". Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`);
      return;
    }
    setFileError('');
    setFile(f);
    // Auto-fill title from filename if the field is still empty
    setTitle((prev) => prev || filenameToTitle(f.name));
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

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

  const addTag = () => {
    const tag = tagInput.trim().toLowerCase();
    if (tag && !tags.includes(tag) && tags.length < 10) {
      setTags((prev) => [...prev, tag]);
    }
    setTagInput('');
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag();
    } else if (e.key === 'Backspace' && tagInput === '' && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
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

    try {
      const dataset = await datasetsApi.upload(form, setProgress);
      navigate(`/datasets/${dataset.slug}`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Upload failed. Please try again.';
      setSubmitError(msg);
      setIsUploading(false);
      setProgress(0);
    }
  };

  const ext = file ? (fileExt(file.name) as AllowedExt) : null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Upload dataset</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Share a dataset with the KH DataHub community.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Drop zone */}
        <div>
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              isDragging
                ? 'border-primary bg-primary/5'
                : file
                  ? 'border-border bg-muted/30'
                  : 'border-border hover:border-muted-foreground/50 hover:bg-muted/20'
            }`}
          >
            {file ? (
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <File className="size-5 text-muted-foreground" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-medium text-foreground">{file.name}</p>
                  <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                </div>
                {ext && (
                  <span
                    className={`ml-2 inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${FORMAT_BADGE[ext]}`}
                  >
                    {ext.toUpperCase()}
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setFile(null); setTitle(''); }}
                  className="ml-auto text-muted-foreground hover:text-foreground"
                  aria-label="Remove file"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <>
                <UploadCloud className="mb-3 size-8 text-muted-foreground" />
                <p className="text-sm font-medium text-foreground">
                  Drop your file here or{' '}
                  <span className="text-primary underline underline-offset-2">browse</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Supported formats: {ALLOWED_EXTENSIONS.join(', ')} · Max 100 MB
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

        {/* Title */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="title">
            Title
          </label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Cambodia GDP Growth 2000–2024"
            maxLength={255}
          />
          {fieldErrors.title && (
            <p className="text-xs text-destructive">{fieldErrors.title}</p>
          )}
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="description">
            Description
          </label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the dataset — source, time range, what's included…"
            rows={4}
            className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 resize-none"
          />
          {fieldErrors.description && (
            <p className="text-xs text-destructive">{fieldErrors.description}</p>
          )}
        </div>

        {/* Category */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="category">
            Category
          </label>
          <select
            id="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 text-foreground"
          >
            <option value="">Select a category</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c} className="capitalize">
                {c.charAt(0).toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
          {fieldErrors.category && (
            <p className="text-xs text-destructive">{fieldErrors.category}</p>
          )}
        </div>

        {/* Tags */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="tags">
            Tags{' '}
            <span className="font-normal text-muted-foreground">
              (optional · {tags.length}/10)
            </span>
          </label>
          <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-input px-2.5 py-1.5 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
            {tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="gap-1 pr-1 text-xs font-normal">
                {tag}
                <button
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label={`Remove tag ${tag}`}
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
            {tags.length < 10 && (
              <input
                id="tags"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                onBlur={addTag}
                placeholder={tags.length === 0 ? 'Add tags (press Enter)…' : ''}
                className="min-w-24 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Press <kbd className="rounded border border-border px-1 font-mono text-[10px]">Enter</kbd> or{' '}
            <kbd className="rounded border border-border px-1 font-mono text-[10px]">,</kbd> to add a tag.
            Backspace removes the last tag.
          </p>
        </div>

        {/* Visibility */}
        <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
          <div>
            <p className="text-sm font-medium text-foreground">Public dataset</p>
            <p className="text-xs text-muted-foreground">
              Visible to everyone and listed in browse
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isPublic}
            onClick={() => setIsPublic((v) => !v)}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isPublic ? 'bg-primary' : 'bg-muted'}`}
          >
            <span
              className={`pointer-events-none inline-block size-4 rounded-full bg-white shadow-sm ring-0 transition-transform ${isPublic ? 'translate-x-4' : 'translate-x-0'}`}
            />
          </button>
        </div>

        {/* Progress bar */}
        {isUploading && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Uploading…</span>
              <span>{progress}%</span>
            </div>
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Submit error */}
        {submitError && (
          <p className="text-sm text-destructive">{submitError}</p>
        )}

        {/* Submit */}
        <Button
          type="submit"
          disabled={isUploading}
          className="w-full gap-2"
        >
          <Plus className="size-4" />
          {isUploading ? 'Uploading…' : 'Upload dataset'}
        </Button>
      </form>
    </div>
  );
}
