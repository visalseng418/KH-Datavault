export const CATEGORY_COLORS: Record<string, string> = {
  economics: 'bg-blue-50 text-blue-700 border-blue-200',
  health: 'bg-rose-50 text-rose-700 border-rose-200',
  education: 'bg-amber-50 text-amber-700 border-amber-200',
  environment: 'bg-green-50 text-green-700 border-green-200',
  population: 'bg-violet-50 text-violet-700 border-violet-200',
  infrastructure: 'bg-slate-50 text-slate-700 border-slate-200',
  agriculture: 'bg-lime-50 text-lime-700 border-lime-200',
  technology: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  business: 'bg-orange-50 text-orange-700 border-orange-200',
  tourism: 'bg-teal-50 text-teal-700 border-teal-200',
  energy: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  labor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  governance: 'bg-purple-50 text-purple-700 border-purple-200',
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
