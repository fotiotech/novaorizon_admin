"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface HistoryPoint {
  period: string;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
  events: number;
  purchases: number;
  revenue: number;
}

type Period = "day" | "week" | "month";

const RANGES: Record<Period, number> = { day: 30, week: 12, month: 12 };

export function VisitorHistory() {
  const [period, setPeriod] = useState<Period>("day");
  const [points, setPoints] = useState<HistoryPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [todayVisitors, setTodayVisitors] = useState(0);
  const [weekVisitors, setWeekVisitors] = useState(0);
  const [monthVisitors, setMonthVisitors] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const load = async () => {
      try {
        const res = await api.get<{
          points: HistoryPoint[];
          totalVisitors?: number;
          todayVisitors?: number;
          weekVisitors?: number;
          monthVisitors?: number;
        }>("/analytics/history", {
          params: {
            period,
            range: RANGES[period],
            _t: Date.now(),
          },
        });
        if (cancelled) return;
        const nextPoints = res.data.points ?? [];
        setPoints(nextPoints);
        setTodayVisitors(Number(res.data.todayVisitors) || 0);
        setWeekVisitors(Number(res.data.weekVisitors) || 0);
        setMonthVisitors(Number(res.data.monthVisitors) || 0);
        setUpdatedAt(new Date());
      } catch {
        if (!cancelled && points.length === 0) setPoints([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    setLoading(true);
    void load();
    timer = setInterval(load, 30_000);

    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [period]);

  const maxVisitors = Math.max(1, ...points.map((p) => p.visitors));
  const summaryVisitors =
    period === "day"
      ? todayVisitors
      : period === "week"
        ? weekVisitors
        : monthVisitors;
  const summaryLabel =
    period === "day" ? "Today" : period === "week" ? "This week" : "This month";

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-3 py-3 sm:px-4">
        <div className="text-sm font-medium text-foreground">
          Visitor history
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right text-xs text-muted-foreground">
            <div className="text-sm font-semibold text-foreground">
              {summaryVisitors.toLocaleString()} visitor
              {summaryVisitors === 1 ? "" : "s"}
            </div>
            <div>{summaryLabel}</div>
            {updatedAt && (
              <div className="text-[10px] text-muted-foreground/60">
                Updated{" "}
                {updatedAt.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
            )}
          </div>
          <div className="flex rounded-md border border-border p-0.5">
            {(["day", "week", "month"] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition ${
                  period === p
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {p[0].toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="p-4">
        {loading ? (
          <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
            Loading…
          </div>
        ) : points.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
            No data for this range yet.
          </div>
        ) : (
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={points}
                margin={{ top: 8, right: 4, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="visitorFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop
                      offset="100%"
                      stopColor="#3b82f6"
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="hsl(var(--border))"
                />
                <XAxis
                  dataKey="period"
                  tickFormatter={(value) => periodLabel(String(value), period)}
                  minTickGap={18}
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="visitors"
                  domain={[0, maxVisitors]}
                  allowDecimals={false}
                  width={32}
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "#3b82f6", strokeOpacity: 0.2 }}
                  content={<HistoryTooltip period={period} />}
                />
                <Area
                  type="monotone"
                  dataKey="visitors"
                  name="Visitors"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#visitorFill)"
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

function periodLabel(value: string, period: Period): string {
  if (!value) return "";
  if (period === "month") {
    const [year, month] = value.split("-");
    return new Date(
      Date.UTC(Number(year), Number(month) - 1, 1),
    ).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
  }
  const [, month, day] = value.split("-");
  return `${month}-${day}`;
}

function HistoryTooltip({ active, payload, label, period }: any) {
  if (!active || !payload?.length) return null;
  const point: HistoryPoint = payload[0].payload;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="font-medium">{periodLabel(String(label), period)}</p>
      <p className="mt-1 text-muted-foreground">
        {point.visitors} visitors · {point.events} events
      </p>
      <p className="text-muted-foreground">${point.revenue.toFixed(2)}</p>
    </div>
  );
}
