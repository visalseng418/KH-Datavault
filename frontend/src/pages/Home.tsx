import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { datasetsApi } from '@/api/datasets';
import { DatasetCard, DatasetCardSkeleton } from '@/components/datasets/DatasetCard';
import { useAuthStore } from '@/store/auth.store';
import type { Dataset, DatasetStats, TopContributor } from '@/types/api.types';

const AVATAR_PALETTE = [
  'bg-emerald-50 text-emerald-700',
  'bg-blue-50 text-blue-700',
  'bg-rose-50 text-rose-700',
  'bg-amber-50 text-amber-700',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const initials = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : [parts[0]];
  return initials.map((p) => p[0]?.toUpperCase() ?? '').join('');
}

function useCountUp(target: number, duration = 1400): number {
  const [count, setCount] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (target === 0) return;
    cancelAnimationFrame(rafRef.current);
    let startTime: number | null = null;

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.round(eased * target));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return count;
}

function StatsStrip({ stats }: { stats: DatasetStats }) {
  const total = useCountUp(stats.total);
  const categories = useCountUp(stats.categoryCount);
  const formats = useCountUp(stats.formatCount);
  const contributors = useCountUp(stats.contributorCount);

  const items = [
    { label: 'Datasets', value: total },
    { label: 'Categories', value: categories },
    { label: 'File formats', value: formats },
    { label: 'Contributors', value: contributors },
  ];

  return (
    <section className="border-t border-b border-border bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <dl className="grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
          {items.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-2xl font-semibold tabular-nums text-foreground">{value}</dt>
              <dd className="text-sm text-muted-foreground">{label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ContributorCardSkeleton() {
  return (
    <div className="animate-pulse rounded-2xl border border-border bg-white p-6 text-center">
      <div className="mx-auto mb-4 size-14 rounded-full bg-muted" />
      <div className="mx-auto mb-2 h-4 w-24 rounded bg-muted" />
      <div className="mx-auto mb-3 h-3 w-20 rounded bg-muted" />
      <div className="mx-auto h-3 w-16 rounded bg-muted" />
    </div>
  );
}

function TopContributors({ contributors, isLoading }: { contributors: TopContributor[]; isLoading: boolean }) {
  if (!isLoading && contributors.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-foreground">Top contributors</h2>
        <p className="text-sm text-muted-foreground">People who've shared the most datasets</p>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => <ContributorCardSkeleton key={i} />)
          : contributors.map((c, i) => (
              <Link
                key={c.id}
                to={`/profile/${c.username ?? c.id}`}
                className="rounded-2xl border border-border bg-white p-6 text-center shadow-sm transition-shadow hover:shadow-md"
              >
                <div
                  className={`mx-auto mb-4 flex size-14 items-center justify-center overflow-hidden rounded-full text-lg font-semibold ${AVATAR_PALETTE[i % AVATAR_PALETTE.length]}`}
                >
                  {c.avatarUrl ? (
                    <img src={c.avatarUrl} alt={c.name} className="size-full object-cover" />
                  ) : (
                    getInitials(c.name)
                  )}
                </div>
                <p className="font-semibold text-foreground">{c.name}</p>
                <p className="truncate text-sm text-muted-foreground">{c.bio || 'No Bio'}</p>
                <p className="mt-2 text-sm font-medium text-orange-600">
                  {c.datasetCount} {c.datasetCount === 1 ? 'dataset' : 'datasets'}
                </p>
              </Link>
            ))}
      </div>
    </section>
  );
}

export default function Home() {
  const [featured, setFeatured] = useState<Dataset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState<DatasetStats>({ total: 0, categoryCount: 0, formatCount: 0, contributorCount: 0 });
  const [contributors, setContributors] = useState<TopContributor[]>([]);
  const [isContributorsLoading, setIsContributorsLoading] = useState(true);
  const { isInitialized, user } = useAuthStore();

  useEffect(() => { document.title = 'KH DataHub'; }, []);

  useEffect(() => {
    if (!isInitialized) return;

    datasetsApi
      .list({ sort: 'popular', limit: 6 })
      .then((res) => setFeatured(res.data))
      .catch(() => setFeatured([]))
      .finally(() => setIsLoading(false));

    datasetsApi.stats().then(setStats).catch(() => {});

    datasetsApi
      .topContributors()
      .then(setContributors)
      .catch(() => setContributors([]))
      .finally(() => setIsContributorsLoading(false));
  }, [isInitialized, user?.id]);

  return (
    <div>
      {/* Hero */}
      <section className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-12">
            {/* Left column: headline + copy + CTAs */}
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Open · Community · Khmer
              </p>
              <h1 className="mb-4 text-4xl font-bold leading-[1.1] tracking-tight text-foreground sm:text-5xl">
                Discover and share{' '}
                <span className="rounded-md bg-orange-50 px-1.5 text-orange-600">
                  Cambodia's
                </span>{' '}
                data
              </h1>
              <p className="mb-6 max-w-lg text-base text-muted-foreground sm:text-lg">
                Built a dataset on Cambodian street food prices? Scraped Khmer news
                articles? Collected survey data in your province? This is the place
                to share it — freely, with everyone.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link to="/datasets">
                  <Button size="lg">Browse datasets</Button>
                </Link>
                <a href="#publish-steps">
                  <Button size="lg" variant="outline">How it works</Button>
                </a>
              </div>
            </div>

            {/* Right column: publish steps card */}
            <div
              id="publish-steps"
              className="rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="mb-1 flex items-center gap-2">
                <UploadCloud className="size-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">
                  Publish your dataset in 3 steps
                </h2>
              </div>
              <p className="mb-4 text-sm text-muted-foreground">
                No approval needed. Upload once, others can download, cite, and
                build on your work instantly.
              </p>
              <ol className="mb-4 space-y-3">
                {[
                  'Upload your file (CSV, JSON, ZIP, XLSX, etc,.)',
                  'Add a description, tags, and a license',
                  'Publish — your dataset is live immediately',
                ].map((step, i) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 text-sm text-foreground">{step}</span>
                  </li>
                ))}
              </ol>
              <Link to="/upload" className="block">
                <Button size="lg" className="w-full rounded-xl">
                  Share a Dataset
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <StatsStrip stats={stats} />


      {/* Featured datasets */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Popular datasets</h2>
            <p className="text-sm text-muted-foreground">Most downloaded this month</p>
          </div>
          <Link to="/datasets">
            <Button variant="ghost" size="sm" className="gap-1">
              Browse all <ArrowRight className="size-3.5" />
            </Button>
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => <DatasetCardSkeleton key={i} />)
            : featured.map((d) => <DatasetCard key={d.id} dataset={d} />)}
        </div>
      </section>

      {/* Top contributors */}
      <TopContributors contributors={contributors} isLoading={isContributorsLoading} />

      {/* Footer */}
      <footer className="border-t border-border bg-[#f9fafb]">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-bold text-foreground">KH DataHub</p>
              <p className="text-xs text-muted-foreground">© 2026 KH DataHub. All rights reserved.</p>
            </div>
            <nav className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-muted-foreground">
              <a href="#" className="underline underline-offset-2 hover:text-foreground transition-colors">Privacy Policy</a>
              <a href="#" className="underline underline-offset-2 hover:text-foreground transition-colors">Terms of Service</a>
              <a href="#" className="underline underline-offset-2 hover:text-foreground transition-colors">Documentation</a>
              <a href="#" className="underline underline-offset-2 hover:text-foreground transition-colors">Support</a>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
