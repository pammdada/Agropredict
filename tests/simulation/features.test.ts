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
  it("traduce los escenarios y limita custom", () => {
    assert.equal(anomalyOf(makeInput({ climate: "neutral" })), 0);
    assert.equal(anomalyOf(makeInput({ climate: "nino_moderate" })), 1.3);
    assert.equal(anomalyOf(makeInput({ climate: "nino_strong" })), 2.6);
    assert.equal(anomalyOf(makeInput({ climate: "custom", anomalyIndex: 99 })), 3);
    assert.equal(anomalyOf(makeInput({ climate: "custom", anomalyIndex: -99 })), -3);
    assert.equal(anomalyOf(makeInput({ climate: "custom" })), 0);
  });
});

describe("buildApf3Features", () => {
  it("construye exactamente las 12 features declaradas", () => {
    const features = buildApf3Features(makeInput());
    assert.deepEqual(Object.keys(features).sort(), [...APF3_FEATURES].sort());
  });

  it("aplica el mapeo de escenario guardado en model.json", () => {
    const features = buildApf3Features(makeInput({ climate: "nino_strong" }));
    const anomaly = 2.6;
    const climateFeatures = [
      "anom_tmax_ene_mar",
      "anom_tmean_abr_jun",
      "precip_ene_mar_prev",
      "anom_tmean_set_nov",
      "hr_set_nov",
      "precip_ene_mar_cosecha",
    ] as const;

    assert.equal(features.oni_djf_previo, anomaly);
    assert.equal(features.oni_djf_cosecha, anomaly);
    for (const feature of climateFeatures) {
      const mapping = APF3_MODEL.scenario.climates[feature];
      assert.ok(Math.abs(features[feature] - (mapping.intercept + mapping.slope * anomaly)) < 1e-9);
    }
    assert.ok(features.precip_ene_mar_prev >= 0);
    assert.ok(features.precip_ene_mar_cosecha >= 0);
  });

  it("toma las variables no climáticas del input", () => {
    const features = buildApf3Features(makeInput({ climate: "neutral" }));
    assert.equal(features.rend_prev, 19.5);
    assert.equal(features.rend_media_hist, 19.5);
    assert.equal(features.n_campanas_previas, 8);
    assert.equal(features.hectareas, 120);
  });
});

describe("predictYieldFromFeatures", () => {
  it("coincide con el valor central del motor", () => {
    const input = makeInput({ climate: "neutral" });
    const prediction = predictYieldFromFeatures(buildApf3Features(input));
    assert.ok(Math.abs(prediction - centralOf(productionEngine.run(input))) <= 0.005);
  });

  it("es igual al intercepto más la suma de contribuciones", () => {
    const features = buildApf3Features(makeInput({ climate: "nino_moderate" }));
    const reconstructed = APF3_FEATURES.reduce(
      (total, name) => total + featureContribution(name, features),
      APF3_MODEL.intercept,
    );
    assert.ok(Math.abs(reconstructed - predictYieldFromFeatures(features)) < 1e-9);
  });
});
