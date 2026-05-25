export const CATEGORY_COLORS: Record<string, string> = {
  economics: 'bg-blue-50 text-blue-700 border-blue-200',
  health: 'bg-rose-50 text-rose-700 border-rose-200',
  education: 'bg-amber-50 text-amber-700 border-amber-200',
  environment: 'bg-green-50 text-green-700 border-green-200',
  population: 'bg-violet-50 text-violet-700 border-violet-200',
  infrastructure: 'bg-slate-50 text-slate-700 border-slate-200',
  agriculture: 'bg-lime-50 text-lime-700 border-lime-200',
  other: 'bg-gray-50 text-gray-700 border-gray-200',
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
