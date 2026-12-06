import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APF3_MODEL } from "../../src/lib/simulation/apf3/model";
import { productionEngine } from "../../src/lib/simulation/engine";
import type { ClimateScenario, ScenarioKey, SimulationResult } from "../../src/lib/simulation/contract";
import { centralOf, makeInput } from "./fixtures";

function scenarioOf(result: SimulationResult, key: ScenarioKey) {
  const scenario = result.scenarios.find((item) => item.key === key);
  assert.ok(scenario, `Falta el escenario ${key}`);
  return scenario;
}

describe("productionEngine: enrutamiento", () => {
  it("envía YIELD de uva en Ica al motor APF3", () => {
    const result = productionEngine.run(makeInput());
    assert.equal(result.dataQuality, "apf3_synthetic");
    assert.equal(result.modelVersion, APF3_MODEL.version);
    assert.equal(result.metric.key, "export_yield_t_ha");
    assert.equal(result.metric.unit, "t/ha");
    assert.equal(result.metric.higherIsBetter, true);
  });

  it("envía otros cultivos, zonas y COLD_CHAIN al motor demo", () => {
    const mango = productionEngine.run(
      makeInput({ crop: { code: "mango", name: "Mango Kent", baseYieldTHa: 16.2 } }),
    );
    assert.equal(mango.dataQuality, "demo");
    assert.equal(mango.modelVersion, "agropredic-demo-v0.3.0");

    const piura = productionEngine.run(makeInput({ zone: { code: "piura", name: "Valle de San Lorenzo" } }));
    assert.equal(piura.dataQuality, "demo");

    const cold = productionEngine.run(makeInput({ type: "COLD_CHAIN", horizon: 7 }));
    assert.equal(cold.dataQuality, "demo");
    assert.equal(cold.metric.key, "cold_chain_loss_pct");
  });
});

describe("apf3Engine: contrato de salida", () => {
  it("devuelve tres escenarios ordenados con deltas y rangos coherentes", () => {
    const result = productionEngine.run(makeInput({ climate: "nino_moderate" }));
    assert.deepEqual(
      result.scenarios.map((item) => item.key),
      ["optimistic", "central", "pessimistic"],
    );

    const optimistic = scenarioOf(result, "optimistic");
    const central = scenarioOf(result, "central");
    const pessimistic = scenarioOf(result, "pessimistic");

    assert.ok(optimistic.value > central.value);
    assert.ok(central.value > pessimistic.value);
    assert.ok(Math.abs(optimistic.value - (central.value + APF3_MODEL.residuals.q90)) <= 0.011);
    assert.ok(Math.abs(pessimistic.value - (central.value + APF3_MODEL.residuals.q10)) <= 0.011);

    for (const scenario of result.scenarios) {
      const expected = ((scenario.value - result.baseline) / result.baseline) * 100;
      assert.ok(Math.abs(scenario.deltaPct - expected) <= 0.11);
    }
    assert.equal(result.baseline, 19.5);
  });

  it("devuelve factores completos, finitos y ordenados por magnitud", () => {
    const result = productionEngine.run(makeInput());
    const expectedNames = [
      "Historial productivo del fundo",
      "Estrés térmico y señal ENSO",
      "Lluvias y humedad en floración",
      "Escala del fundo",
    ];

    assert.equal(result.factors.length, 4);
    assert.deepEqual(
      result.factors.map((factor) => factor.name).sort(),
      [...expectedNames].sort(),
    );
    for (let index = 1; index < result.factors.length; index += 1) {
      assert.ok(Math.abs(result.factors[index - 1].impactPct) >= Math.abs(result.factors[index].impactPct));
    }
    for (const factor of result.factors) {
      assert.ok(Number.isFinite(factor.impactPct));
      assert.ok(factor.explanation.length > 0);
    }
  });

  it("genera serie mensual, totales, confianza y fecha coherentes", () => {
    const result = productionEngine.run(makeInput({ horizon: 6 }));

    assert.deepEqual(
      result.series.map((point) => point.period),
      ["Oct", "Nov", "Dic", "Ene", "Feb", "Mar"],
    );
    const seriesTotal = result.series.reduce((sum, point) => sum + point.central, 0);
    const expectedTotal = centralOf(result) * 120;
    assert.ok(Math.abs(seriesTotal - expectedTotal) <= 3.01);

    assert.ok(result.totals);
    assert.equal(result.totals.length, 2);
    assert.ok(Math.abs(result.totals[0].value - expectedTotal) <= 0.51);

    assert.ok(result.confidence.score >= 0.35 && result.confidence.score <= 0.85);
    assert.ok(["alta", "media", "baja"].includes(result.confidence.level));
    assert.match(result.confidence.rationale, /Cobertura empírica/);
    assert.ok(!Number.isNaN(Date.parse(result.generatedAt)));
  });

  it("es determinista salvo la marca de tiempo", () => {
    const first = productionEngine.run(makeInput({ climate: "nino_moderate" }));
    const second = productionEngine.run(makeInput({ climate: "nino_moderate" }));
    assert.deepEqual({ ...first, generatedAt: "" }, { ...second, generatedAt: "" });
  });

  it("no produce valores no finitos en ningún escenario ni horizonte", () => {
    const climates: ClimateScenario[] = ["neutral", "nino_moderate", "nino_strong", "custom"];
    for (const climate of climates) {
      const result = productionEngine.run(makeInput({ climate, anomalyIndex: -1.6, horizon: 12 }));
      for (const scenario of result.scenarios) {
        assert.ok(Number.isFinite(scenario.value));
        assert.ok(Number.isFinite(scenario.deltaPct));
      }
      for (const factor of result.factors) assert.ok(Number.isFinite(factor.impactPct));
      for (const point of result.series) {
        assert.ok(Number.isFinite(point.optimistic));
        assert.ok(Number.isFinite(point.central));
        assert.ok(Number.isFinite(point.pessimistic));
      }
    }
  });
});

describe("apf3Engine: sensibilidad y regresión", () => {
  it("reduce el rendimiento central a medida que aumenta la anomalía", () => {
    const neutral = centralOf(productionEngine.run(makeInput({ climate: "neutral" })));
    const moderate = centralOf(productionEngine.run(makeInput({ climate: "nino_moderate" })));
    const strong = centralOf(productionEngine.run(makeInput({ climate: "nino_strong" })));

    assert.ok(neutral > moderate);
    assert.ok(moderate > strong);
  });

  it("aplica el mapeo custom y limita la anomalía al rango observado", () => {
    const neutral = centralOf(productionEngine.run(makeInput({ climate: "neutral" })));
    const strong = centralOf(productionEngine.run(makeInput({ climate: "nino_strong" })));
    const customMax = centralOf(productionEngine.run(makeInput({ climate: "custom", anomalyIndex: 99 })));
    const customObservedMax = centralOf(productionEngine.run(makeInput({ climate: "custom", anomalyIndex: 2.5 })));
    const customMin = centralOf(productionEngine.run(makeInput({ climate: "custom", anomalyIndex: -99 })));
    const customObservedMin = centralOf(productionEngine.run(makeInput({ climate: "custom", anomalyIndex: -1.6 })));

    assert.equal(customMax, customObservedMax);
    assert.equal(customMin, customObservedMin);
    // Niño fuerte (2.6) está ligeramente fuera del rango observado; custom queda limitado a 2.5.
    assert.ok(customObservedMax <= strong);
    assert.ok(customObservedMin >= neutral);
  });

  it("las hectáreas escalan el volumen total y el modelo responde a la escala", () => {
    const small = productionEngine.run(makeInput({ farm: { ...makeInput().farm, hectares: 120 } }));
    const large = productionEngine.run(makeInput({ farm: { ...makeInput().farm, hectares: 240 } }));

    assert.ok(small.totals && large.totals);
    assert.ok(Math.abs(small.totals[0].value - centralOf(small) * 120) <= 0.51);
    assert.ok(Math.abs(large.totals[0].value - centralOf(large) * 240) <= 0.51);
    // RF no impone linealidad; el total debe escalar casi proporcional a hectáreas.
    assert.ok(large.totals[0].value > small.totals[0].value * 1.8);
    assert.ok(large.totals[0].value < small.totals[0].value * 2.2);
  });

  it("mantiene los valores golden del modelo v3.0", () => {
    const neutral = centralOf(productionEngine.run(makeInput({ climate: "neutral" })));
    const moderate = centralOf(productionEngine.run(makeInput({ climate: "nino_moderate" })));
    const strong = centralOf(productionEngine.run(makeInput({ climate: "nino_strong" })));

    assert.equal(neutral, 20.06);
    assert.equal(moderate, 18.91);
    assert.equal(strong, 17.06);
  });

  it("el intervalo calibrado cumple cobertura >= 80% en las tres validaciones", () => {
    assert.ok((APF3_MODEL.metrics.coverageLofoPct ?? 0) >= 80);
    assert.ok((APF3_MODEL.metrics.coverageLocoPct ?? 0) >= 80);
    assert.ok((APF3_MODEL.metrics.coverageRollingPct ?? 0) >= 80);
  });
});


