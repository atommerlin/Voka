import React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import { DailyActivityPoint } from "../data/clickStore";
import { Card as UiCard, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import {
  ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltipContent,
} from "./ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

type Props = {
  data: DailyActivityPoint[];
};

type RangeOption = "7d" | "30d" | "90d";

const RANGE_MAP: Record<RangeOption, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

const chartConfig = {
  clicks: {
    label: "Klicks",
    color: "hsl(var(--chart-1))",
  },
  likes: {
    label: "Upvotes",
    color: "hsl(var(--chart-2))",
  },
  dislikes: {
    label: "Downvotes",
    color: "hsl(var(--chart-3))",
  },
} satisfies ChartConfig;

export function ActivityChart({ data }: Props) {
  const [range, setRange] = React.useState<RangeOption>("30d");

  const filtered = React.useMemo(() => {
    if (data.length === 0) return [];
    const days = RANGE_MAP[range];
    return data.slice(-days);
  }, [data, range]);

  if (data.length === 0) {
    return (
      <UiCard>
        <CardHeader>
          <CardTitle>Aktivität</CardTitle>
          <CardDescription>Keine Daten vorhanden.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Sobald Klicks oder Reaktionen aufgezeichnet werden, erscheinen sie hier.
        </CardContent>
      </UiCard>
    );
  }

  return (
    <UiCard className="pt-0">
      <CardHeader className="flex flex-col gap-3 space-y-0 border-b py-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <CardTitle className="text-base">Aktivität</CardTitle>
          <CardDescription>
            Klicks, Upvotes und Downvotes der letzten {RANGE_MAP[range]} Tage
          </CardDescription>
        </div>
        <Select value={range} onValueChange={(value) => setRange(value as RangeOption)}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="Zeitraum" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">Letzte 7 Tage</SelectItem>
            <SelectItem value="30d">Letzte 30 Tage</SelectItem>
            <SelectItem value="90d">Letzte 90 Tage</SelectItem>
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        <ChartContainer config={chartConfig} className="aspect-auto h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={filtered}>
              <defs>
                {Object.entries(chartConfig).map(([key, value]) => (
                  <linearGradient key={key} id={`fill-${key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.65} />
                    <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.05} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={32}
                tickFormatter={(value: string) => formatDayLabel(value)}
              />
              <Tooltip
                cursor={{ stroke: "hsl(var(--muted-foreground))", strokeWidth: 1, strokeDasharray: 4 }}
                content={({ active, payload, label }) => (
                  <ChartTooltipContent
                    active={active}
                    payload={payload}
                    label={label}
                    indicator="dot"
                    labelFormatter={(value, payloadItems) => {
                      const dayValue = payloadItems?.[0]?.payload?.day ?? value;
                      return formatDayLabel(dayValue);
                    }}
                  />
                )}
              />
              <Area
                type="monotone"
                dataKey="dislikes"
                stackId="a"
                stroke="var(--color-dislikes)"
                fill="url(#fill-dislikes)"
                name="Downvotes"
                activeDot={{ r: 3 }}
              />
              <Area
                type="monotone"
                dataKey="likes"
                stackId="a"
                stroke="var(--color-likes)"
                fill="url(#fill-likes)"
                name="Upvotes"
                activeDot={{ r: 3 }}
              />
              <Area
                type="monotone"
                dataKey="clicks"
                stackId="a"
                stroke="var(--color-clicks)"
                fill="url(#fill-clicks)"
                name="Klicks"
                activeDot={{ r: 3 }}
              />
              <ChartLegend content={({ payload }) => <ChartLegendContent payload={payload} />} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartContainer>
      </CardContent>
    </UiCard>
  );
}

function formatDayLabel(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
