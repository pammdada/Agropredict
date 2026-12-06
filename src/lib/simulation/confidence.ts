import type { Apf3Model } from "./apf3/model";

export function confidenceFor(
  model: Pick<Apf3Model, "metrics" | "training" | "scenario" | "version">,
  historyYears: number,
  horizon: number,
) {
  const coverage = Math.min(model.metrics.coverageRollingPct ?? model.metrics.coveragePct, model.metrics.coverageLofoPct ?? model.metrics.coveragePct);
  const historyScore = Math.min(1, historyYears / 10);
  const horizonPenalty = horizon > 6 ? Math.min(0.12, (horizon - 6) * 0.02) : 0;
  const dataPenalty = model.training.source === "synthetic" ? 0.08 : 0;
  const raw = (coverage / 100) * 0.65 + historyScore * 0.35 - horizonPenalty - dataPenalty;
  const score = Math.round(Math.max(0.35, Math.min(0.85, raw)) * 100) / 100;
  const level = score >= 0.75 ? "alta" : score >= 0.6 ? "media" : "baja";
  const bounds = model.scenario.observedAnomaly;
  const boundText = bounds ? `, rango ONI observado ${bounds.min} a ${bounds.max} °C` : "";
  return {
    level,
    score,
    rationale: `Modelo ${model.version} (datos ${model.training.source === "synthetic" ? "sintéticos" : "reales"}). Cobertura empírica LOFO ${model.metrics.coverageLofoPct?.toFixed(1) ?? model.metrics.coveragePct.toFixed(1)} %, LOCO ${model.metrics.coverageLocoPct?.toFixed(1) ?? "n/d"} %, origen móvil ${model.metrics.coverageRollingPct?.toFixed(1) ?? "n/d"} %; ${historyYears} ${historyYears === 1 ? "año" : "años"} de historial y horizonte ${horizon} meses${boundText}.`,
  } as const;
}
