import { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, ThumbsUp, Paperclip, FileText, Code2, BarChart2, Archive, Table2, AlignLeft } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { DatasetEllipsisMenu } from '@/components/datasets/DatasetEllipsisMenu';
import { UserAvatar } from '@/components/UserAvatar';
import { useUpvote } from '@/hooks/useUpvote';
import { CATEGORY_COLORS, formatFileSize } from '@/lib/dataset-utils';
import type { Dataset, DatasetAuthor } from '@/types/api.types';

const FORMAT_ICONS: Record<string, React.ReactNode> = {
  csv:     <FileText  className="size-3.5 shrink-0" />,
  json:    <Code2     className="size-3.5 shrink-0" />,
  parquet: <BarChart2 className="size-3.5 shrink-0" />,
  zip:     <Archive   className="size-3.5 shrink-0" />,
  xlsx:    <Table2    className="size-3.5 shrink-0" />,
  txt:     <AlignLeft className="size-3.5 shrink-0" />,
};

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return n.toString();
}

function AuthorPopover({ author }: { author: DatasetAuthor }) {
  const [open, setOpen] = useState(false);
  const showTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const scheduleShow = () => {
    clearTimeout(hideTimer.current);
    showTimer.current = setTimeout(() => setOpen(true), 150);
  };

  const scheduleHide = () => {
    clearTimeout(showTimer.current);
    hideTimer.current = setTimeout(() => setOpen(false), 150);
  };

  return (
    <div
      className="relative shrink-0"
      onMouseEnter={scheduleShow}
      onMouseLeave={scheduleHide}
    >
      <Link
        to={`/profile/${author.username ?? author.id}`}
        onClick={(e) => e.stopPropagation()}
        className="block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <UserAvatar
          name={author.name}
          avatarUrl={author.avatarUrl}
          className="size-8 ring-1 ring-border transition-opacity hover:opacity-80"
        />
      </Link>

      {open && (
        <div
          onMouseEnter={scheduleShow}
          onMouseLeave={scheduleHide}
          className="absolute bottom-full right-0 z-50 mb-2 w-56 rounded-lg border border-border bg-background p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center gap-3">
            <UserAvatar name={author.name} avatarUrl={author.avatarUrl} className="size-12 shrink-0" />
            <p className="text-sm font-semibold leading-snug">{author.name}</p>
          </div>
          {author.bio && (
            <p className="mb-2.5 line-clamp-2 text-xs text-muted-foreground">{author.bio}</p>
          )}
          <Link
            to={`/profile/${author.username ?? author.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-xs text-foreground underline underline-offset-4 hover:text-muted-foreground"
          >
            View profile →
          </Link>
        </div>
      )}
    </div>
  );
}

export function DatasetCardSkeleton() {
  return (
    <div className="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-5">
      <div className="mb-4 flex items-center justify-between">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="size-5 rounded" />
      </div>
      <Skeleton className="mb-2 h-7 w-3/4" />
      <Skeleton className="mb-1 h-4 w-full" />
      <Skeleton className="mb-4 h-4 w-2/3" />
      <div className="mb-3 flex items-center justify-between">
        <Skeleton className="h-7 w-20 rounded-full" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="size-8 rounded-full" />
        </div>
      </div>
      <Skeleton className="mb-3 h-px w-full" />
      <div className="flex gap-4">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-12" />
        <Skeleton className="h-4 w-10" />
      </div>
    </div>
  );
}

export function DatasetCard({
  dataset,
  onRemoveBookmark,
}: {
  dataset: Dataset;
  onRemoveBookmark?: () => void;
}) {
  const navigate = useNavigate();
  const { upvoted, count: upvoteCount, toggleUpvote } = useUpvote(
    dataset.id,
    dataset.upvoteCount,
    dataset.hasUpvoted,
  );

  return (
    <div
      onClick={() => navigate(`/datasets/${dataset.slug}`)}
      className="flex h-full cursor-pointer flex-col rounded-2xl border border-[#e5e7eb] bg-white p-5 transition-shadow hover:shadow-[0_6px_16px_-2px_rgba(0,0,0,0.10),0_4px_8px_-4px_rgba(0,0,0,0.07)]"
    >
      {/* Category + menu */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium capitalize ${CATEGORY_COLORS[dataset.category] ?? 'bg-gray-100 text-gray-700'}`}
        >
          {dataset.category}
        </span>
        <DatasetEllipsisMenu
          datasetId={dataset.id}
          hasBookmarked={dataset.hasBookmarked}
          onRemoveBookmark={onRemoveBookmark}
          align="start"
        />
      </div>

      {/* Title */}
      <h3 className="mb-2 line-clamp-2 text-xl font-bold leading-tight text-foreground">
        {dataset.title}
      </h3>

      {/* Description */}
      <p className="mb-4 line-clamp-3 flex-1 text-sm text-muted-foreground">
        {dataset.description}
      </p>

      {/* Format + Author */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-[#f9fafb] px-3 py-1 text-xs font-semibold text-foreground">
          {FORMAT_ICONS[dataset.fileFormat]}
          {dataset.fileFormat.toUpperCase()}
        </span>
        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate text-xs text-muted-foreground">
            By <span className="font-bold text-foreground">{dataset.author.name}</span>
          </span>
          <AuthorPopover author={dataset.author} />
        </div>
      </div>

      {/* Divider */}
      <hr className="mb-3 border-[#e5e7eb]" />

      {/* Stats */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Paperclip className="size-3.5 shrink-0" />
          {formatFileSize(dataset.fileSize)}
        </span>
        <span className="flex items-center gap-1">
          <Download className="size-3.5 shrink-0" />
          {formatCount(dataset.downloadCount)}
        </span>
        <button
          onClick={(e) => { e.stopPropagation(); toggleUpvote(); }}
          className={`flex items-center gap-1 rounded transition-colors hover:text-foreground ${upvoted ? 'text-foreground' : ''}`}
        >
          <ThumbsUp
            className={`size-3.5 shrink-0 transition-colors ${upvoted ? 'fill-foreground' : ''}`}
          />
          {formatCount(upvoteCount)}
        </button>
      </div>
    </div>
  );
}
