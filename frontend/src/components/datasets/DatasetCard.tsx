import { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, FileText, ArrowBigUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DatasetEllipsisMenu } from '@/components/datasets/DatasetEllipsisMenu';
import { UserAvatar } from '@/components/UserAvatar';
import { useUpvote } from '@/hooks/useUpvote';
import { CATEGORY_COLORS, formatFileSize } from '@/lib/dataset-utils';
import type { Dataset, DatasetAuthor } from '@/types/api.types';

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
          className="size-7 ring-1 ring-border transition-opacity hover:opacity-80"
        />
      </Link>

      {open && (
        <div
          onMouseEnter={scheduleShow}
          onMouseLeave={scheduleHide}
          className="absolute bottom-full right-0 z-50 mb-2 w-56 rounded-lg border border-border bg-background p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center gap-3">
            <UserAvatar
              name={author.name}
              avatarUrl={author.avatarUrl}
              className="size-12 shrink-0"
            />
            <p className="text-sm font-semibold leading-snug">{author.name}</p>
          </div>
          {author.bio && (
            <p className="mb-2.5 line-clamp-2 text-xs text-muted-foreground">
              {author.bio}
            </p>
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
    <Card>
      <CardHeader>
        <Skeleton className="mb-2 h-4 w-20" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </CardHeader>
      <CardContent>
        <Skeleton className="mb-2 h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </CardContent>
    </Card>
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
    <Card
      onClick={() => navigate(`/datasets/${dataset.slug}`)}
      className="h-full cursor-pointer transition-shadow hover:shadow-md hover:ring-foreground/20"
    >
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${CATEGORY_COLORS[dataset.category] ?? CATEGORY_COLORS.other}`}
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

        <CardTitle className="mt-1 line-clamp-2 text-sm leading-snug">
          {dataset.title}
        </CardTitle>
        <CardDescription className="line-clamp-2 text-xs">
          {dataset.description}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <div className="mb-3 flex items-center gap-2">
          <Badge variant="secondary" className="text-xs font-normal">
            {dataset.fileFormat.toUpperCase()}
          </Badge>
          <span className="text-xs text-muted-foreground">
            By <span className="underline underline-offset-2">{dataset.author.name}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <FileText className="size-3" />
              {formatFileSize(dataset.fileSize)}
            </span>
            <span className="flex items-center gap-1">
              <Download className="size-3" />
              {dataset.downloadCount.toLocaleString()}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); toggleUpvote(); }}
              className={`flex items-center gap-1 rounded transition-colors hover:text-foreground ${upvoted ? 'text-primary' : ''}`}
            >
              <ArrowBigUp
                className={`size-3.5 transition-colors ${upvoted ? 'fill-primary text-primary' : ''}`}
              />
              {upvoteCount.toLocaleString()}
            </button>
          </div>
          <AuthorPopover author={dataset.author} />
        </div>
      </CardContent>
    </Card>
  );
}
