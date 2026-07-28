import { useMemo } from 'react';
import type { PatchEntry } from '@/types';
import { BarChart3, FileText, GitCommit, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatsDashboardProps {
  patches: PatchEntry[];
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function StatsDashboard({ patches }: StatsDashboardProps) {
  const stats = useMemo(() => {
    const fileCounts = new Map<string, { count: number; added: number; removed: number }>();
    let totalAdded = 0;
    let totalRemoved = 0;
    let totalBytes = 0;
    const byMonth = new Map<string, number>();

    for (const p of patches) {
      totalBytes += p.sizeBytes;
      const month = p.createdAt.slice(0, 7); // YYYY-MM
      byMonth.set(month, (byMonth.get(month) || 0) + 1);

      for (const s of p.stats || []) {
        const entry = fileCounts.get(s.file) || { count: 0, added: 0, removed: 0 };
        entry.count += 1;
        entry.added += s.added || 0;
        entry.removed += s.removed || 0;
        fileCounts.set(s.file, entry);
        totalAdded += s.added || 0;
        totalRemoved += s.removed || 0;
      }
    }

    const topFiles = [...fileCounts.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 8);

    const months = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const maxMonthCount = Math.max(1, ...months.map(([, c]) => c));

    return { totalAdded, totalRemoved, totalBytes, topFiles, months, maxMonthCount };
  }, [patches]);

  if (!patches.length) {
    return (
      <div className="text-sm text-muted-foreground py-8 text-center">
        No saved patches yet — stats will show up here once you save a few.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-4 gap-3">
        <StatCard icon={GitCommit} label="Saved patches" value={String(patches.length)} />
        <StatCard
          icon={TrendingUp}
          label="Lines changed"
          value={`+${stats.totalAdded} / -${stats.totalRemoved}`}
        />
        <StatCard
          icon={FileText}
          label="Unique files touched"
          value={String(stats.topFiles.length)}
        />
        <StatCard icon={BarChart3} label="Total patch size" value={formatBytes(stats.totalBytes)} />
      </div>

      <div>
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
          Most-patched files
        </h3>
        {stats.topFiles.length === 0 ? (
          <p className="text-sm text-muted-foreground">No per-file stats recorded yet.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {stats.topFiles.map(([file, s]) => {
              const max = stats.topFiles[0][1].count;
              return (
                <div key={file} className="flex items-center gap-3">
                  <span className="text-xs font-mono truncate w-48 shrink-0" title={file}>
                    {file}
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${(s.count / max) * 100}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-muted-foreground w-28 shrink-0 text-right">
                    {s.count}× · <span className="text-[var(--diff-add-fg)]">+{s.added}</span>{' '}
                    <span className="text-[var(--diff-del-fg)]">-{s.removed}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
          Patches saved over time
        </h3>
        <div className="flex items-end gap-2 h-24">
          {stats.months.map(([month, count]) => (
            <div key={month} className="flex flex-col items-center gap-1 flex-1 min-w-0">
              <div
                className={cn('w-full rounded-t bg-primary/70', count === 0 && 'bg-muted')}
                style={{ height: `${Math.max(4, (count / stats.maxMonthCount) * 80)}px` }}
                title={`${count} patch(es)`}
              />
              <span className="text-[9px] text-muted-foreground font-mono truncate w-full text-center">
                {month.slice(2)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof GitCommit;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-md border p-3 flex flex-col gap-1">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="h-3 w-3" />
        <span className="text-[10px] uppercase tracking-wider">{label}</span>
      </div>
      <span className="text-lg font-semibold font-mono">{value}</span>
    </div>
  );
}
