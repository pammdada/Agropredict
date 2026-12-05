import type { SimulationInput, SimulationResult } from "../../src/lib/simulation/contract";

export function makeInput(overrides: Partial<SimulationInput> = {}): SimulationInput {
  return {
    type: "YIELD",
    farm: { id: "F01", name: "Fundo Prueba", hectares: 120, historyYears: 8 },
    crop: { code: "uva", name: "Uva de mesa", baseYieldTHa: 19.5 },
    zone: { code: "ica", name: "Valle de Ica" },
    campaign: "2026-2027",
    climate: "neutral",
    horizon: 6,
    ...overrides,
  };
}

export function centralOf(result: SimulationResult): number {
  return result.scenarios[1].value;
}
