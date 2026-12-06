import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { anomalyOf, buildApf3Features } from "../../src/lib/simulation/apf3/features";
import {
  APF3_FEATURES,
  APF3_MODEL,
  featureContribution,
  predictYieldFromFeatures,
} from "../../src/lib/simulation/apf3/model";
import { productionEngine } from "../../src/lib/simulation/engine";
import { centralOf, makeInput } from "./fixtures";

describe("anomalyOf", () => {
  it("traduce los escenarios y limita custom al rango observado", () => {
    const { min, max } = APF3_MODEL.scenario.observedAnomaly ?? { min: -1.6, max: 2.5 };
    assert.equal(anomalyOf(makeInput({ climate: "neutral" })), 0);
    assert.equal(anomalyOf(makeInput({ climate: "nino_moderate" })), 1.3);
    assert.equal(anomalyOf(makeInput({ climate: "nino_strong" })), 2.6);
    assert.equal(anomalyOf(makeInput({ climate: "custom", anomalyIndex: 99 })), max);
    assert.equal(anomalyOf(makeInput({ climate: "custom", anomalyIndex: -99 })), min);
    assert.equal(anomalyOf(makeInput({ climate: "custom" })), 0);
  });
});

describe("buildApf3Features", () => {
  it("construye exactamente las 8 features declaradas", () => {
    const features = buildApf3Features(makeInput());
    assert.deepEqual(Object.keys(features).sort(), [...APF3_FEATURES].sort());
    assert.equal(APF3_FEATURES.length, 8);
  });

  it("aplica el mapeo de escenario guardado en model.json", () => {
    const anomaly = 1.3;
    const features = buildApf3Features(makeInput({ climate: "nino_moderate" }));
    const climateFeatures = ["anom_tmax_ene_mar", "anom_tmean_abr_jun", "precip_ene_mar_prev"] as const;

    assert.equal(features.oni_djf_previo, anomaly);
    for (const feature of climateFeatures) {
      const mapping = APF3_MODEL.scenario.climates[feature];
      assert.ok(mapping);
      assert.ok(Math.abs(features[feature] - (mapping.intercept + mapping.slope * anomaly)) < 1e-9);
    }
    assert.ok(features.precip_ene_mar_prev >= 0);
  });

  it("toma las variables no climáticas del input", () => {
    const features = buildApf3Features(makeInput({ climate: "neutral" }));
    assert.equal(features.rend_prev, 19.5);
    assert.equal(features.rend_media_hist, 19.5);
    assert.equal(features.n_campanas_previas, 8);
    assert.equal(features.hectareas, 120);
  });

  it("usa historial real por campaña cuando existe", () => {
    const input = makeInput({
      campaign: "2026-2027",
      farm: {
        ...makeInput().farm,
        historyYears: 99,
        yieldHistory: [
          { campaign: "2022-2023", yieldTHa: 18 },
          { campaign: "2024-2025", yieldTHa: 22 },
          { campaign: "2023-2024", yieldTHa: 20 },
          { campaign: "2026-2027", yieldTHa: 99 },
        ],
      },
    });
    const features = buildApf3Features(input);
    assert.equal(features.rend_prev, 22);
    assert.ok(Math.abs(features.rend_media_hist - 20) < 1e-9);
    assert.equal(features.n_campanas_previas, 3);
  });
});

describe("predictYieldFromFeatures", () => {
  it("coincide con el valor central del motor", () => {
    const input = makeInput({ climate: "neutral" });
    const prediction = predictYieldFromFeatures(buildApf3Features(input));
    assert.ok(Math.abs(prediction - centralOf(productionEngine.run(input))) <= 0.005);
  });

  it("la contribución surrogate es consistente con sus parámetros", () => {
    const features = buildApf3Features(makeInput({ climate: "nino_moderate" }));
    const s = APF3_MODEL.surrogateExplainer;
    const reconstructed = APF3_FEATURES.reduce((total, name, index) => {
      const z = (features[name] - s.means[index]) / s.scales[index];
      return total + s.coefficients[index] * z;
    }, s.intercept);
    const fromFn = APF3_FEATURES.reduce((total, name) => total + featureContribution(name, features), s.intercept);
    assert.ok(Math.abs(reconstructed - fromFn) < 1e-9);
  });
});
