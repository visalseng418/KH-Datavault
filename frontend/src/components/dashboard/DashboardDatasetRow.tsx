import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { formatFileSize } from '@/lib/dataset-utils';
import type { Dataset } from '@/types/api.types';

interface Props {
  dataset: Dataset;
  actions: React.ReactNode;
  isSelected: boolean;
  onSelect: (id: string, checked: boolean) => void;
  showCheckbox?: boolean;
}

export function DashboardDatasetRow({ dataset, actions, isSelected, onSelect, showCheckbox = true }: Props) {
  const date = new Date(dataset.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="flex items-center gap-4 px-4 py-3.5">
      {showCheckbox && (
        <div onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={isSelected}
            onCheckedChange={(checked) => onSelect(dataset.id, checked === true)}
            aria-label={`Select ${dataset.title}`}
            className="shrink-0"
          />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/datasets/${dataset.slug}`}
            className="max-w-xs truncate text-sm font-medium text-foreground underline-offset-4 hover:underline"
          >
            {dataset.title}
          </Link>
          <Badge
            variant={dataset.isPublic ? 'secondary' : 'outline'}
            className="shrink-0 text-xs"
          >
            {dataset.isPublic ? 'Public' : 'Private'}
          </Badge>
          <Badge variant="outline" className="shrink-0 font-mono text-xs">
            {dataset.fileFormat.toUpperCase()}
          </Badge>
        </div>
        <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
          <span>{date}</span>
          <span>{formatFileSize(dataset.fileSize)}</span>
          <span>{dataset.downloadCount.toLocaleString()} downloads</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </div>
  );
}
