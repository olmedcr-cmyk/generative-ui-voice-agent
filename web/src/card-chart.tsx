import { HorizontalBarChart } from "@openuidev/react-ui/Charts";
import "@openuidev/react-ui/defaults.css";
import "@openuidev/react-ui/styles/charts.css";

export type ChartProps = {
  rows: { name: string; value: number }[];
  metric: string;
  formatValue: (value: number) => string;
};

export default function CardChart({ rows, metric, formatValue }: ChartProps) {
  const data = rows.map(({ name, value }) => ({
    label: `${name} · ${formatValue(value)}`,
    [metric]: value,
  }));

  return (
    <HorizontalBarChart
      data={data}
      categoryKey="label"
      customPalette={["#2563eb"]}
      grid={false}
      legend={false}
      height={rows.length * 56 + 44}
      internalLine={false}
      barRadius={4}
    />
  );
}
