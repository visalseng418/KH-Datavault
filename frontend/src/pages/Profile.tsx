import { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { Calendar, ChevronLeft, ChevronRight, ChevronDown, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { DatasetCard, DatasetCardSkeleton } from '@/components/datasets/DatasetCard';
import { UserAvatar } from '@/components/UserAvatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { usersApi } from '@/api/users';
import { useAuthStore } from '@/store/auth.store';
import type { UserProfile } from '@/types/api.types';

const LIMIT = 12;

const SORT_OPTIONS = [
  { value: 'recent',    label: 'Recently Created' },
  { value: 'downloads', label: 'Most downloaded' },
  { value: 'upvotes',   label: 'Most upvoted' },
] as const;

type SortOption = (typeof SORT_OPTIONS)[number]['value'];

function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex items-start gap-5">
        <Skeleton className="size-24 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2 pt-1">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <Separator className="mb-8" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => <DatasetCardSkeleton key={i} />)}
      </div>
    </div>
  );
}


export default function Profile() {
  const { username } = useParams<{ username: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
  const navigate = useNavigate();

  const { user: me } = useAuthStore();

  const sort = (searchParams.get('sort') ?? 'recent') as SortOption;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!username) return;
    setIsLoading(true);
    setNotFound(false);
    document.title = 'Loading... | KH DataHub';
    usersApi
      .getProfile(username, page, LIMIT, sort)
      .then((data) => {
        setProfile(data);
        document.title = `${data.user.name} | KH DataHub`;
        // If accessed via UUID and the user has a username, redirect to canonical URL.
        if (data.user.username && username !== data.user.username) {
          navigate(`/profile/${data.user.username}`, { replace: true });
        }
      })
      .catch(() => {
        setNotFound(true);
        document.title = 'User Not Found | KH DataHub';
      })
      .finally(() => setIsLoading(false));
  }, [username, page, sort]);

  const goToPage = (p: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('page', String(p));
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const setSort = (s: SortOption) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('sort', s);
      next.set('page', '1');
      return next;
    });
  };

  if (isLoading) return <ProfileSkeleton />;

  if (notFound || !profile) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-medium text-foreground">User not found</p>
        <p className="mt-1 text-sm text-muted-foreground">
          This profile doesn't exist or has been removed.
        </p>
        <Link to="/datasets">
          <Button variant="outline" size="sm" className="mt-4">
            Browse datasets
          </Button>
        </Link>
      </div>
    );
  }

  const { user, datasets } = profile;
  const isOwnProfile = me?.id === user.id;

  const joinDate = new Date(user.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      {/* Profile header */}
      <div className="mb-8 flex items-start justify-between gap-4">
        <div className="flex items-start gap-5">
          <UserAvatar name={user.name} avatarUrl={user.avatarUrl} className="size-24 shrink-0 ring-2 ring-border" />
          <div>
            <h1 className="text-xl font-semibold text-foreground">{user.name}</h1>
            {user.bio && (
              <p className="mt-1 max-w-lg text-sm text-muted-foreground">{user.bio}</p>
            )}
            <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Calendar className="size-3" />
              Member since {joinDate}
            </div>
          </div>
        </div>

        {isOwnProfile && (
          <Link to="/dashboard">
            <Button variant="outline" size="sm" className="shrink-0 gap-1.5">
              <LayoutDashboard className="size-3.5" />
              Dashboard
            </Button>
          </Link>
        )}
      </div>

      <Separator className="mb-8" />

      {/* Datasets section */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Datasets by {user.name}
          </h2>
          <p className="text-xs text-muted-foreground">
            {datasets.total} public dataset{datasets.total !== 1 ? 's' : ''}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-input px-3 text-sm text-foreground transition-colors hover:bg-accent focus:outline-none">
            {SORT_OPTIONS.find((o) => o.value === sort)?.label ?? 'Recently Created'}
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[160px] p-1">
            {SORT_OPTIONS.map((o) => (
              <DropdownMenuItem
                key={o.value}
                onClick={() => setSort(o.value)}
                className={`rounded-md px-3 py-2 text-sm cursor-pointer ${sort === o.value ? 'bg-accent text-foreground' : 'text-foreground'}`}
              >
                {o.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {datasets.data.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          No public datasets yet.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {datasets.data.map((d) => (
            <DatasetCard key={d.id} dataset={d} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {datasets.totalPages > 1 && (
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

          {Array.from({ length: datasets.totalPages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === datasets.totalPages || Math.abs(p - page) <= 1)
            .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
              if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('ellipsis');
              acc.push(p);
              return acc;
            }, [])
            .map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`e-${idx}`} className="px-1 text-sm text-muted-foreground">…</span>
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
            disabled={page >= datasets.totalPages}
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
