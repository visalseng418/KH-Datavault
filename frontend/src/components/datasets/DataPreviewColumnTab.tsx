import { useMemo, useState } from "react";

interface Props {
  headers: string[];
  rows: Record<string, unknown>[];
  columnTypes: Record<string, string>;
  nullCounts: Record<string, number>;
  isFullscreen?: boolean;
}

// ── formatters ────────────────────────────────────────────────────────────────

function pct(count: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((count / total) * 100);
}

function formatMean(v: number): string {
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(2) + "k";
  return v.toFixed(2);
}

function formatQuantile(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

function formatAxisLabel(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1e9) return (v / 1e9).toFixed(2).replace(/\.?0+$/, "") + "b";
  if (abs >= 1e6) return (v / 1e6).toFixed(2).replace(/\.?0+$/, "") + "m";
  if (abs >= 1e3) return (v / 1e3).toFixed(2).replace(/\.?0+$/, "") + "k";
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

// ── stats computation ─────────────────────────────────────────────────────────

function computeStats(
  col: string,
  rows: Record<string, unknown>[],
  colType: string,
  nullCount: number,
) {
  const total = rows.length;
  const missing = Math.min(nullCount, total);
  const freqMap = new Map<string, number>();
  let valid = 0;

  for (const row of rows) {
    const val = row[col];
    const isNull = val === null || val === undefined || val === "";
    if (isNull) continue;

    const strVal = String(val);
    freqMap.set(strVal, (freqMap.get(strVal) ?? 0) + 1);

    let typeMatch: boolean;
    if (colType === "number") {
      typeMatch = !isNaN(Number(val)) && String(val).trim() !== "";
    } else if (colType === "boolean") {
      const s = strVal.toLowerCase();
      typeMatch = s === "true" || s === "false";
    } else {
      typeMatch = true;
    }
    if (typeMatch) valid++;
  }

  const mismatched = Math.max(0, total - valid - missing);
  const sorted = [...freqMap.entries()].sort((a, b) => b[1] - a[1]);
  const top2 = sorted.slice(0, 2);
  const rest = sorted.slice(2);

  return {
    total,
    valid,
    mismatched,
    missing,
    unique: freqMap.size,
    mostCommon: sorted[0] ?? null,
    top2,
    otherCount: rest.reduce((s, [, c]) => s + c, 0),
    otherDistinctCount: rest.length,
  };
}

interface NumericStats {
  mean: number;
  stdDev: number;
  min: number;
  p25: number;
  p50: number;
  p75: number;
  max: number;
  buckets: number[];
  histMin: number;
  histMax: number;
}

function computeBuckets(
  values: number[],
  count = 10,
): { buckets: number[]; min: number; max: number } {
  if (values.length === 0) return { buckets: [], min: 0, max: 0 };
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    return {
      buckets: [values.length, ...new Array(count - 1).fill(0)],
      min,
      max,
    };
  }
  const width = (max - min) / count;
  const buckets = new Array(count).fill(0);
  for (const v of values) {
    buckets[Math.min(Math.floor((v - min) / width), count - 1)]++;
  }
  return { buckets, min, max };
}

function computeNumericStats(
  col: string,
  rows: Record<string, unknown>[],
): NumericStats | null {
  const values = rows
    .map((r) => r[col])
    .filter((v) => v !== null && v !== undefined && v !== "")
    .map((v) => Number(v))
    .filter((v) => !isNaN(v));

  if (values.length === 0) return null;

  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const stdDev = Math.sqrt(
    values.map((v) => (v - mean) ** 2).reduce((a, b) => a + b, 0) / n,
  );

  const sorted = [...values].sort((a, b) => a - b);
  const { buckets, min: histMin, max: histMax } = computeBuckets(values);

  return {
    mean,
    stdDev,
    min: sorted[0],
    p25: sorted[Math.floor(n * 0.25)],
    p50: sorted[Math.floor(n * 0.5)],
    p75: sorted[Math.floor(n * 0.75)],
    max: sorted[n - 1],
    buckets,
    histMin,
    histMax,
  };
}

// ── sub-components ────────────────────────────────────────────────────────────

function Histogram({
  buckets,
  histMin,
  histMax,
}: {
  buckets: number[];
  histMin: number;
  histMax: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxCount = Math.max(...buckets, 1);
  const bucketWidth =
    buckets.length > 0 && histMax !== histMin
      ? (histMax - histMin) / buckets.length
      : 0;

  return (
    <div>
      <div className="flex h-[120px] gap-[2px]">
        {buckets.map((count, i) => {
          const lo = histMin + i * bucketWidth;
          const hi = histMin + (i + 1) * bucketWidth;

          return (
            <div
              key={i}
              className="relative flex flex-1 flex-col justify-end"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {hoveredIdx === i && (
                <div className="absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded bg-[#1e293b] px-2 py-1 text-xs text-white shadow-md">
                  <p>
                    {formatAxisLabel(lo)} – {formatAxisLabel(hi)}
                  </p>
                  <p>Count: {count}</p>
                </div>
              )}
              <div
                style={{
                  height: count > 0 ? `${(count / maxCount) * 100}%` : "2px",
                  backgroundColor: "#1d6fa4",
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-[#64748b]">
        <span>{formatAxisLabel(histMin)}</span>
        <span>{formatAxisLabel(histMax)}</span>
      </div>
    </div>
  );
}

function ColumnSection({
  col,
  colType,
  rows,
  nullCount,
}: {
  col: string;
  colType: string;
  rows: Record<string, unknown>[];
  nullCount: number;
}) {
  const s = useMemo(
    () => computeStats(col, rows, colType, nullCount),
    [col, rows, colType, nullCount],
  );

  const numStats = useMemo(
    () => (colType === "number" ? computeNumericStats(col, rows) : null),
    [col, colType, rows],
  );

  const validPct = pct(s.valid, s.total);
  const mismatchedPct = pct(s.mismatched, s.total);
  const missingPct = pct(s.missing, s.total);
  const isNumeric = colType === "number";

  return (
    <div className="border-b border-[#e2e8f0] py-4 last:border-0">
      {/* Column header */}
      <p className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#0f172a]">
        <span className="font-normal text-[#94a3b8]">
          {isNumeric ? "#" : "▲"}
        </span>
        {col}
      </p>

      <div className="flex gap-6">
        {/* ── Left side ── */}
        <div className="w-[40%] min-w-0">
          {isNumeric && numStats ? (
            <Histogram
              buckets={numStats.buckets}
              histMin={numStats.histMin}
              histMax={numStats.histMax}
            />
          ) : (
            <div className="space-y-0.5">
              {s.top2.map(([val, count]) => (
                <div
                  key={val}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="min-w-0 truncate text-xs text-[#0f172a]">
                    {val}
                  </span>
                  <span className="shrink-0 text-xs text-[#64748b]">
                    {pct(count, s.total)}%
                  </span>
                </div>
              ))}
              {s.otherDistinctCount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#64748b]">
                    Other ({s.otherDistinctCount})
                  </span>
                  <span className="shrink-0 text-xs text-[#64748b]">
                    {pct(s.otherCount, s.total)}%
                  </span>
                </div>
              )}
              {s.top2.length === 0 && (
                <span className="text-xs text-[#94a3b8]">No values</span>
              )}
            </div>
          )}
        </div>

        {/* ── Right side ── */}
        <div className="min-w-0 flex-1">
          {/* Stacked progress bar */}
          <div className="mb-3 flex h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
            {validPct > 0 && (
              <div
                style={{ width: `${validPct}%`, backgroundColor: "#15803d" }}
              />
            )}
            {mismatchedPct > 0 && (
              <div
                style={{
                  width: `${mismatchedPct}%`,
                  backgroundColor: "#94a3b8",
                }}
              />
            )}
            {missingPct > 0 && (
              <div
                style={{ width: `${missingPct}%`, backgroundColor: "#c2410c" }}
              />
            )}
          </div>

          <table className="w-full border-collapse text-xs">
            <tbody>
              {/* Valid / Mismatched / Missing — identical for both types */}
              {[
                {
                  label: "Valid",
                  color: "#15803d",
                  count: s.valid,
                  pctVal: validPct,
                },
                {
                  label: "Mismatched",
                  color: "#94a3b8",
                  count: s.mismatched,
                  pctVal: mismatchedPct,
                },
                {
                  label: "Missing",
                  color: "#c2410c",
                  count: s.missing,
                  pctVal: missingPct,
                },
              ].map(({ label, color, count, pctVal }) => (
                <tr key={label}>
                  <td className="py-0.5 text-[#64748b]">
                    <span className="flex items-center gap-1.5">
                      {label}
                      <span
                        className="inline-block size-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: color }}
                      />
                    </span>
                  </td>
                  <td className="py-0.5 text-right font-medium text-[#0f172a]">
                    {count.toLocaleString()}
                  </td>
                  <td className="py-0.5 pl-4 text-right text-[#64748b]">
                    {pctVal}%
                  </td>
                </tr>
              ))}

              {/* ── Numeric-specific stats ── */}
              {isNumeric && numStats ? (
                <>
                  <tr>
                    <td colSpan={3} className="py-1" />
                  </tr>

                  <tr>
                    <td className="py-0.5 text-[#64748b]">Mean</td>
                    <td
                      colSpan={2}
                      className="py-0.5 text-right font-medium text-[#0f172a]"
                    >
                      {formatMean(numStats.mean)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 text-[#64748b]">Std. Deviation</td>
                    <td
                      colSpan={2}
                      className="py-0.5 text-right font-medium text-[#0f172a]"
                    >
                      {numStats.stdDev.toFixed(2)}
                    </td>
                  </tr>

                  <tr>
                    <td colSpan={3} className="py-1" />
                  </tr>

                  {/* Quantiles — rowSpan keeps "Quantiles" label vertically centred */}
                  <tr>
                    <td rowSpan={5} className="align-top py-0.5 text-[#64748b]">
                      Quantiles
                    </td>
                    <td className="py-0.5 text-right font-medium text-[#0f172a]">
                      {formatQuantile(numStats.min)}
                    </td>
                    <td className="py-0.5 pl-4 text-right text-[#64748b]">
                      Min
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 text-right font-medium text-[#0f172a]">
                      {formatQuantile(numStats.p25)}
                    </td>
                    <td className="py-0.5 pl-4 text-right text-[#64748b]">
                      25%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 text-right font-medium text-[#0f172a]">
                      {formatQuantile(numStats.p50)}
                    </td>
                    <td className="py-0.5 pl-4 text-right text-[#64748b]">
                      50%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 text-right font-medium text-[#0f172a]">
                      {formatQuantile(numStats.p75)}
                    </td>
                    <td className="py-0.5 pl-4 text-right text-[#64748b]">
                      75%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 text-right font-medium text-[#0f172a]">
                      {formatQuantile(numStats.max)}
                    </td>
                    <td className="py-0.5 pl-4 text-right text-[#64748b]">
                      Max
                    </td>
                  </tr>
                </>
              ) : (
                /* ── String-specific stats ── */
                <>
                  <tr>
                    <td className="py-0.5 text-[#64748b]">Unique</td>
                    <td className="py-0.5 text-right font-medium text-[#0f172a]">
                      {s.unique.toLocaleString()}
                    </td>
                    <td />
                  </tr>
                  {s.mostCommon && (
                    <tr>
                      <td className="py-0.5 text-[#64748b]">Most Common</td>
                      <td className="max-w-0 py-0.5 text-right font-medium text-[#0f172a]">
                        <span className="block truncate">
                          {s.mostCommon[0]}
                        </span>
                      </td>
                      <td className="py-0.5 pl-4 text-right text-[#64748b]">
                        {pct(s.mostCommon[1], s.total)}%
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── main export ───────────────────────────────────────────────────────────────

export function DataPreviewColumnTab({
  headers,
  rows,
  columnTypes,
  nullCounts,
  isFullscreen,
}: Props) {
  return (
    <div
      className={
        isFullscreen
          ? "flex-1 overflow-y-auto px-5"
          : "max-h-[480px] overflow-y-auto px-5"
      }
    >
      {headers.map((col) => (
        <ColumnSection
          key={col}
          col={col}
          colType={columnTypes[col] ?? "string"}
          rows={rows}
          nullCount={nullCounts[col] ?? 0}
        />
      ))}
    </div>
  );
}
