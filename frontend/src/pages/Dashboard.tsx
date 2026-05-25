import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Download,
  FileText,
  Globe,
  Lock,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Upload,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { usersApi } from '@/api/users';
import { datasetsApi } from '@/api/datasets';
import { useAuthStore } from '@/store/auth.store';
import { formatFileSize } from '@/lib/dataset-utils';
import type { DashboardData, Dataset } from '@/types/api.types';

const LIMIT = 20;

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className="size-4 text-muted-foreground" />
      </div>
      <p className="mt-2 text-2xl font-semibold text-foreground tabular-nums">
        {value.toLocaleString()}
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Skeleton className="h-7 w-36 mb-8" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 mb-8">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-px w-full mb-8" />
      <div className="space-y-px rounded-lg overflow-hidden border border-border">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-[60px] rounded-none" />
        ))}
      </div>
    </div>
  );
}

interface DatasetRowProps {
  dataset: Dataset;
  isConfirming: boolean;
  isDeleting: boolean;
  onDeleteClick: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}

function DatasetRow({
  dataset,
  isConfirming,
  isDeleting,
  onDeleteClick,
  onConfirmDelete,
  onCancelDelete,
}: DatasetRowProps) {
  const date = new Date(dataset.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="flex items-center gap-4 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/datasets/${dataset.slug}`}
            className="text-sm font-medium text-foreground hover:underline underline-offset-4 truncate max-w-xs"
          >
            {dataset.title}
          </Link>
          <Badge variant={dataset.isPublic ? 'secondary' : 'outline'} className="text-xs shrink-0">
            {dataset.isPublic ? 'Public' : 'Private'}
          </Badge>
          <Badge variant="outline" className="font-mono text-xs shrink-0">
            {dataset.fileFormat.toUpperCase()}
          </Badge>
        </div>
        <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
          <span>{date}</span>
          <span>{formatFileSize(dataset.fileSize)}</span>
          <span>{dataset.downloadCount.toLocaleString()} downloads</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {isConfirming ? (
          <>
            <span className="text-xs font-medium text-destructive">Delete?</span>
            <Button
              variant="destructive"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={isDeleting}
              onClick={onConfirmDelete}
            >
              {isDeleting ? '…' : 'Yes'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={isDeleting}
              onClick={onCancelDelete}
            >
              No
            </Button>
          </>
        ) : (
          <>
            <Link to={`/datasets/${dataset.slug}`}>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
              >
                <ExternalLink className="size-3.5" />
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
              onClick={onDeleteClick}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page') ?? '1'));

  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    usersApi
      .myDatasets(page, LIMIT)
      .then(setData)
      .finally(() => setIsLoading(false));
  }, [page]);

  const goToPage = (p: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('page', String(p));
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (datasetId: string) => {
    setIsDeleting(true);
    try {
      await datasetsApi.remove(datasetId);
      const fresh = await usersApi.myDatasets(page, LIMIT);
      setData(fresh);
      setDeletingId(null);
      if (fresh.datasets.data.length === 0 && page > 1) {
        goToPage(page - 1);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) return <DashboardSkeleton />;
  if (!data || !user) return null;

  const {
    stats,
    datasets: { data: rows, totalPages },
  } = data;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-xl font-semibold text-foreground">Dashboard</h1>

      {/* Stats */}
      <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Total Datasets" value={stats.total} icon={FileText} />
        <StatCard label="Total Downloads" value={stats.totalDownloads} icon={Download} />
        <StatCard label="Public" value={stats.publicCount} icon={Globe} />
        <StatCard label="Private" value={stats.privateCount} icon={Lock} />
      </div>

      <Separator className="mb-8" />

      {/* Datasets */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Your Datasets</h2>
          <p className="text-xs text-muted-foreground">
            {stats.total} dataset{stats.total !== 1 ? 's' : ''}
          </p>
        </div>
        <Link to="/upload">
          <Button size="sm" className="gap-1.5">
            <Upload className="size-3.5" />
            Upload
          </Button>
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          No datasets yet.{' '}
          <Link to="/upload" className="text-foreground underline underline-offset-4">
            Upload your first dataset
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border">
          {rows.map((dataset) => (
            <DatasetRow
              key={dataset.id}
              dataset={dataset}
              isConfirming={deletingId === dataset.id}
              isDeleting={isDeleting && deletingId === dataset.id}
              onDeleteClick={() => setDeletingId(dataset.id)}
              onConfirmDelete={() => handleDelete(dataset.id)}
              onCancelDelete={() => setDeletingId(null)}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => goToPage(page - 1)}
            className="gap-1"
          >
            <ChevronLeft className="size-4" /> Prev
          </Button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
            .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
              if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('ellipsis');
              acc.push(p);
              return acc;
            }, [])
            .map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`e-${idx}`} className="px-1 text-sm text-muted-foreground">
                  …
                </span>
              ) : (
                <Button
                  key={item}
                  variant={item === page ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => goToPage(item as number)}
                  className="w-8"
                >
                  {item}
                </Button>
              )
            )}

          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => goToPage(page + 1)}
            className="gap-1"
          >
            Next <ChevronRight className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
