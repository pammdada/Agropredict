export type Apf3Feature =
  | "oni_djf_previo"
  | "anom_tmax_ene_mar"
  | "anom_tmean_abr_jun"
  | "precip_ene_mar_prev"
  | "rend_prev"
  | "rend_media_hist"
  | "n_campanas_previas"
  | "hectareas"
  | "oni_djf_cosecha"
  | "anom_tmean_set_nov"
  | "hr_set_nov"
  | "precip_ene_mar_cosecha";

export type Apf3Features = Record<Apf3Feature, number>;

export interface Apf3Tree {
  children_left: number[];
  children_right: number[];
  feature: number[];
  threshold: number[];
  value: number[];
}

interface Apf3SurrogateExplainer {
  algorithm: string;
  means: number[];
  scales: number[];
  coefficients: number[];
  intercept: number;
}

interface Apf3ClimateMap {
  driver: Apf3Feature;
  intercept: number;
  slope: number;
}

export interface Apf3Model {
  version: string;
  algorithm: string;
  target: "rend_t_ha";
  features: Apf3Feature[];
  trees?: Apf3Tree[];
  surrogateExplainer: Apf3SurrogateExplainer;
  // legacy ridge fields (kept optional for compatibility)
  means?: number[];
  scales?: number[];
  coefficients?: number[];
  intercept?: number;
  residuals: { q10: number; q90: number };
  metrics: {
    maeValidation: number;
    rmseValidation: number;
    mapeValidation: number;
    r2Validation: number;
    maeTest: number;
    rmseTest: number;
    mapeTest: number;
    r2Test: number;
    coveragePct: number;
    coverageLofoPct?: number;
    coverageLocoPct?: number;
    coverageRollingPct?: number;
  };
  training: {
    records: number;
    farms: number;
    campaigns: string;
    missing: number;
    duplicates: number;
    meanYield: number;
    stdYield: number;
    source: "synthetic";
  };
  scenario: {
    climates: Partial<Record<Apf3Feature, Apf3ClimateMap>>;
    observedAnomaly?: { min: number; max: number };
    namedScenarios?: Record<string, number>;
  };
}

import model from "./model.json";

export const APF3_MODEL = model as unknown as Apf3Model;
export const APF3_FEATURES = APF3_MODEL.features;

function predictTree(tree: Apf3Tree, values: number[]): number {
  let node = 0;
  // Guard against malformed trees; leaf nodes have feature == -2.
  for (let i = 0; i < tree.feature.length; i += 1) {
    const feature = tree.feature[node];
    if (feature < 0) return tree.value[node];
    node = values[feature] <= tree.threshold[node] ? tree.children_left[node] : tree.children_right[node];
  }
  return tree.value[node];
}

export function predictYieldFromFeatures(features: Apf3Features): number {
  const values = APF3_FEATURES.map((name) => features[name]);
  if (APF3_MODEL.trees && APF3_MODEL.trees.length > 0) {
    const sum = APF3_MODEL.trees.reduce((acc, tree) => acc + predictTree(tree, values), 0);
    return sum / APF3_MODEL.trees.length;
  }
  // legacy ridge path
  const means = APF3_MODEL.means ?? APF3_MODEL.surrogateExplainer.means;
  const scales = APF3_MODEL.scales ?? APF3_MODEL.surrogateExplainer.scales;
  const coefficients = APF3_MODEL.coefficients ?? APF3_MODEL.surrogateExplainer.coefficients;
  const intercept = APF3_MODEL.intercept ?? APF3_MODEL.surrogateExplainer.intercept;
  return APF3_FEATURES.reduce((prediction, name, index) => {
    const z = (features[name] - means[index]) / scales[index];
    return prediction + coefficients[index] * z;
  }, intercept);
}

export function featureContribution(name: Apf3Feature, features: Apf3Features): number {
  const index = APF3_FEATURES.indexOf(name);
  const s = APF3_MODEL.surrogateExplainer;
  const z = (features[name] - s.means[index]) / s.scales[index];
  return s.coefficients[index] * z;
}
