import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  FileText,
  Calendar,
  BarChart2,
  User,
  Tag,
  TableIcon,
  ArrowBigUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { datasetsApi } from '@/api/datasets';
import { useUpvote } from '@/hooks/useUpvote';
import { CATEGORY_COLORS, formatFileSize } from '@/lib/dataset-utils';
import type { DatasetDetail } from '@/types/api.types';

const COLUMN_TYPE_STYLES: Record<string, string> = {
  number: 'bg-blue-50 text-blue-600',
  string: 'bg-gray-100 text-gray-500',
  boolean: 'bg-green-50 text-green-600',
};

function PreviewTable({ preview }: { preview: NonNullable<DatasetDetail['preview']> }) {
  const { headers, rows, columnTypes, nullCounts } = preview;

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border bg-muted/50">
            {headers.map((col) => (
              <th
                key={col}
                className="whitespace-nowrap px-3 py-2 text-left font-medium text-foreground"
              >
                <div className="flex flex-col gap-1">
                  <span>{col}</span>
                  <span
                    className={`inline-flex w-fit rounded px-1 py-0.5 text-[10px] font-normal ${COLUMN_TYPE_STYLES[columnTypes[col]] ?? COLUMN_TYPE_STYLES.string}`}
                  >
                    {columnTypes[col] ?? 'string'}
                  </span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors"
            >
              {headers.map((col) => {
                const val = row[col];
                return (
                  <td
                    key={col}
                    className="whitespace-nowrap px-3 py-2 text-foreground"
                  >
                    {val === null || val === undefined ? (
                      <span className="text-muted-foreground/50 italic">null</span>
                    ) : (
                      String(val)
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Null counts summary */}
      {Object.values(nullCounts).some((n) => n > 0) && (
        <div className="border-t border-border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">
            <span className="font-medium">Null counts — </span>
            {headers
              .filter((col) => nullCounts[col] > 0)
              .map((col) => `${col}: ${nullCounts[col]}`)
              .join(' · ')}
          </p>
        </div>
      )}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Skeleton className="mb-6 h-4 w-28" />
      <Skeleton className="mb-2 h-4 w-20" />
      <Skeleton className="mb-4 h-8 w-3/4" />
      <Skeleton className="mb-6 h-4 w-40" />
      <Skeleton className="mb-2 h-4 w-full" />
      <Skeleton className="mb-8 h-4 w-5/6" />
      <div className="mb-8 flex gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-28 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-48 w-full rounded-lg" />
    </div>
  );
}

export default function DatasetDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [dataset, setDataset] = useState<DatasetDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const { upvoted, count: upvoteCount, toggleUpvote, isPending: isUpvotePending } = useUpvote(
    dataset?.id ?? '',
    dataset?.upvoteCount ?? 0,
    dataset?.hasUpvoted ?? false,
  );

  useEffect(() => {
    if (!slug) return;
    setIsLoading(true);
    setNotFound(false);
    datasetsApi
      .get(slug)
      .then(setDataset)
      .catch(() => setNotFound(true))
      .finally(() => setIsLoading(false));
  }, [slug]);

  const handleDownload = async () => {
    if (!dataset) return;
    setIsDownloading(true);
    setDownloadError('');
    try {
      const { url, fileName } = await datasetsApi.download(dataset.id);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      setDownloadError('Download failed. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  if (isLoading) return <DetailSkeleton />;

  if (notFound || !dataset) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-foreground">Dataset not found</p>
        <p className="mt-1 text-sm text-muted-foreground">
          This dataset may have been removed or made private.
        </p>
        <Link to="/datasets">
          <Button variant="outline" size="sm" className="mt-4">
            Back to datasets
          </Button>
        </Link>
      </div>
    );
  }

  const createdDate = new Date(dataset.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      {/* Breadcrumb */}
      <Link
        to="/datasets"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="size-3.5" />
        Datasets
      </Link>

      {/* Header */}
      <div className="mb-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${CATEGORY_COLORS[dataset.category] ?? CATEGORY_COLORS.other}`}
          >
            {dataset.category}
          </span>
          <Badge variant="secondary" className="text-xs font-normal">
            {dataset.fileFormat.toUpperCase()}
          </Badge>
        </div>

        <div className="flex items-start justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {dataset.title}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              onClick={toggleUpvote}
              disabled={isUpvotePending}
              className={`gap-1.5 ${upvoted ? 'border-primary text-primary' : ''}`}
            >
              <ArrowBigUp
                className={`size-4 transition-colors ${upvoted ? 'fill-primary text-primary' : ''}`}
              />
              {upvoteCount.toLocaleString()}
            </Button>
            <Button
              onClick={handleDownload}
              disabled={isDownloading}
              className="gap-1.5"
            >
              <Download className="size-4" />
              {isDownloading ? 'Preparing…' : `Download ${dataset.fileFormat.toUpperCase()}`}
            </Button>
          </div>
        </div>

        {downloadError && (
          <p className="mt-2 text-xs text-destructive">{downloadError}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Link
            to={`/profile/${dataset.userId}`}
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <User className="size-3" />
            View author
          </Link>
          <span className="flex items-center gap-1">
            <Calendar className="size-3" />
            {createdDate}
          </span>
          <span className="flex items-center gap-1">
            <Download className="size-3" />
            {dataset.downloadCount.toLocaleString()} downloads
          </span>
        </div>
      </div>

      <Separator className="mb-6" />

      {/* Description */}
      <p className="mb-6 text-sm leading-relaxed text-foreground">{dataset.description}</p>

      {/* Stats */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { icon: FileText, label: 'File size', value: formatFileSize(dataset.fileSize) },
          {
            icon: BarChart2,
            label: 'Rows',
            value: dataset.rowCount !== null ? dataset.rowCount.toLocaleString() : '—',
          },
          {
            icon: TableIcon,
            label: 'Columns',
            value: dataset.columnCount !== null ? String(dataset.columnCount) : '—',
          },
          { icon: FileText, label: 'File name', value: dataset.fileName },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="rounded-lg border border-border bg-muted/30 px-3 py-3">
            <div className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon className="size-3" />
              {label}
            </div>
            <p className="truncate text-sm font-medium text-foreground">{value}</p>
          </div>
        ))}
      </div>

      {/* Tags */}
      {dataset.tags.length > 0 && (
        <div className="mb-8 flex flex-wrap items-center gap-2">
          <Tag className="size-3.5 text-muted-foreground" />
          {dataset.tags.map((tag) => (
            <Link key={tag} to={`/datasets?search=${encodeURIComponent(tag)}`}>
              <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer">
                {tag}
              </span>
            </Link>
          ))}
        </div>
      )}

      <Separator className="mb-6" />

      {/* Preview table */}
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-sm font-semibold text-foreground">Data preview</h2>
        {dataset.preview && (
          <span className="text-xs text-muted-foreground">
            {dataset.preview.rows.length} rows shown
          </span>
        )}
      </div>

      {dataset.preview ? (
        <PreviewTable preview={dataset.preview} />
      ) : (
        <div className="flex items-center justify-center rounded-lg border border-border bg-muted/20 py-12 text-sm text-muted-foreground">
          Preview not available for {dataset.fileFormat.toUpperCase()} files
        </div>
      )}
    </div>
  );
}
