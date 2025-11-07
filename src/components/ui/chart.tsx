import * as React from "react";
import {
  Label,
  Legend,
  LegendProps,
  Pie,
  PieChart,
  Tooltip as RechartsTooltip,
  TooltipProps,
} from "recharts";
import { cn } from "../../lib/utils";

export type ChartConfig = Record<
  string,
  {
    label: string;
    color?: string;
  }
>;

type ChartContainerProps = React.HTMLAttributes<HTMLDivElement> & {
  config: ChartConfig;
};

export function ChartContainer({
  config,
  className,
  children,
  style,
  ...props
}: ChartContainerProps) {
  const cssVars = React.useMemo(() => {
    return Object.entries(config).reduce<Record<string, string>>((acc, [key, value]) => {
      if (!value.color) return acc;
      acc[`--color-${key}`] = value.color;
      return acc;
    }, {});
  }, [config]);

  return (
    <div
      className={cn("relative flex w-full flex-col", className)}
      style={{ ...cssVars, ...style }}
      {...props}
    >
      {children}
    </div>
  );
}

type ChartTooltipProps = React.ComponentProps<typeof RechartsTooltip>;

export function ChartTooltip({ content, ...props }: ChartTooltipProps) {
  return (
    <RechartsTooltip
      cursor={{ stroke: "hsl(var(--muted-foreground))", strokeWidth: 1, strokeDasharray: 4 }}
      content={content}
      {...props}
    />
  );
}

export type ChartTooltipContentProps = TooltipProps<number, string> & {
  indicator?: "line" | "dot";
  labelFormatter?: (value: string, payload?: TooltipProps<number, string>["payload"]) => React.ReactNode;
};

export function ChartTooltipContent({
  active,
  payload,
  label,
  indicator = "line",
  labelFormatter,
}: ChartTooltipContentProps) {
  if (!active || !payload?.length) {
    return null;
  }
  const formattedLabel = labelFormatter ? labelFormatter(label as string, payload) : label;

  return (
    <div className="rounded-lg border bg-background/95 px-3 py-2 text-xs shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mb-1 font-medium">{formattedLabel}</div>
      <div className="space-y-1">
        {payload.map((item) => (
          <div key={item.dataKey} className="flex items-center gap-2">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                indicator === "line" ? "rounded-sm" : "rounded-full",
              )}
              style={{ backgroundColor: item.color }}
            />
            <span className="text-muted-foreground">{item.name}</span>
            <span className="font-medium text-foreground">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartLegend(props: LegendProps) {
  return <Legend wrapperStyle={{ paddingTop: 12 }} {...props} />;
}

export function ChartLegendContent({
  payload,
}: Pick<LegendProps, "payload">) {
  if (!payload) return null;
  return (
    <div className="flex flex-wrap items-center gap-4">
      {payload.map((entry) => (
        <div key={entry.value} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          {entry.value}
        </div>
      ))}
    </div>
  );
}

export { Label as ChartLabel, Pie as ChartPie, PieChart as ChartPieChart };
