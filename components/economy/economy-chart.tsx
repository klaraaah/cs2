"use client";

import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from "recharts";
import type { EconomyRound } from "@/lib/economy/economy-module";
import { BUY_TYPE_LABELS } from "@/lib/economy/economy-module";

interface EconomyChartProps {
  rounds: EconomyRound[];
  ctName?: string;
  tName?: string;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  const round: EconomyRound = payload[0]?.payload;
  return (
    <div className="rounded-lg border border-border bg-card p-3 shadow-lg text-sm space-y-1">
      <p className="font-semibold text-foreground">Kolo {label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: <span className="font-mono">${p.value.toLocaleString("cs-CZ")}</span>
        </p>
      ))}
      {round && (
        <div className="mt-2 pt-2 border-t border-border space-y-1 text-xs text-muted-foreground">
          <p>CT nákup: <span className="text-foreground">{BUY_TYPE_LABELS[round.ctBuyType]}</span></p>
          <p>T nákup: <span className="text-foreground">{BUY_TYPE_LABELS[round.tBuyType]}</span></p>
          <p>Risk CT: <span className={round.ctRiskScore > 50 ? "text-red-400" : "text-green-400"}>{round.ctRiskScore}/100</span></p>
        </div>
      )}
    </div>
  );
};

export function EconomyChart({ rounds, ctName = "CT", tName = "T" }: EconomyChartProps) {
  const data = rounds.map((r) => ({
    ...r,
    kolo: r.roundNumber,
  }));

  return (
    <div className="w-full h-80">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis
            dataKey="kolo"
            label={{ value: "Kolo", position: "insideBottomRight", offset: -5, fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
          />
          <YAxis
            tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            domain={[0, 6000]}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}
          />
          {/* Práh full buy */}
          <ReferenceLine y={4000} stroke="#22c55e" strokeDasharray="4 4" label={{ value: "Full buy", fill: "#22c55e", fontSize: 10 }} />
          {/* Práh eco */}
          <ReferenceLine y={2000} stroke="#ef4444" strokeDasharray="4 4" label={{ value: "Eco", fill: "#ef4444", fontSize: 10 }} />
          {/* Přechod polotime */}
          <ReferenceLine x={13} stroke="hsl(var(--border))" strokeWidth={2} label={{ value: "Přestávka", fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />

          <Line
            type="monotone"
            dataKey="ctEconomy"
            name={ctName}
            stroke="#0ea5e9"
            strokeWidth={2}
            dot={(props) => {
              const { cx, cy, payload } = props;
              const won = payload.winnerSide === "ct";
              return <circle key={cx} cx={cx} cy={cy} r={3} fill={won ? "#0ea5e9" : "#0369a1"} stroke="none" />;
            }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="tEconomy"
            name={tName}
            stroke="#f97316"
            strokeWidth={2}
            dot={(props) => {
              const { cx, cy, payload } = props;
              const won = payload.winnerSide === "t";
              return <circle key={cx} cx={cx} cy={cy} r={3} fill={won ? "#f97316" : "#c2410c"} stroke="none" />;
            }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
