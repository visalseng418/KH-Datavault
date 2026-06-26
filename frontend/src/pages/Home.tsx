import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ArrowRight, Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { datasetsApi } from '@/api/datasets';
import { DatasetCard, DatasetCardSkeleton } from '@/components/datasets/DatasetCard';
import { useAuthStore } from '@/store/auth.store';
import type { Dataset, DatasetStats } from '@/types/api.types';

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

  const items = [
    { label: 'Datasets', value: total },
    { label: 'Categories', value: categories },
    { label: 'File formats', value: formats },
  ];

  return (
    <section className="border-t border-border bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <dl className="grid grid-cols-3 gap-4 text-center">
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

export default function Home() {
  const [search, setSearch] = useState('');
  const [featured, setFeatured] = useState<Dataset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState<DatasetStats>({ total: 0, categoryCount: 0, formatCount: 0 });
  const navigate = useNavigate();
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
  }, [isInitialized, user?.id]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim()) {
      navigate(`/datasets?search=${encodeURIComponent(search.trim())}`);
    } else {
      navigate('/datasets');
    }
  };

  return (
    <div>
      {/* Hero */}
      <section className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 text-center">
          <div className="mx-auto max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs text-muted-foreground">
              <Database className="size-3" />
              Open data for Cambodia
            </div>
            <h1 className="mb-4 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              Cambodia's Data Hub
            </h1>
            <p className="mb-8 text-base text-muted-foreground sm:text-lg">
              Discover, explore, and download datasets on Cambodia's economy, health,
              education, agriculture, and more.
            </p>
            <form onSubmit={handleSearch} className="flex gap-2 max-w-lg mx-auto">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search datasets…"
                  className="pl-9"
                />
              </div>
              <Button type="submit">Search</Button>
            </form>
          </div>
        </div>
      </section>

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

      {/* Stats strip */}
      <StatsStrip stats={stats} />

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
