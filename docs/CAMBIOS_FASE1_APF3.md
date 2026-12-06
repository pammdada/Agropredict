# Evidencia de cambios — Fase 1 modelo APF3 (AgroPredic)

## 1. Ficha

| Campo | Valor |
|---|---|
| Fecha | 2026-05-12 |
| Proyecto | `agropredic` |
| Alcance | Fase 1 del plan de mejoras del modelo APF3 (observaciones 2, 3, 4, 5, 6, 7) |
| Commit de código/modelo | `e96dd0d` — `feat(simulation): adopt APF3 RF v3 model with calibrated coverage` |
| Commit de este documento | ver commit posterior en `git log -- docs/CAMBIOS_FASE1_APF3.md` |
| Autoría | Cambio implementado en sesión asistida (OpenCode) con aprobación de decisiones por el usuario |

## 2. Decisiones aprobadas por el usuario

| Decisión | Opción elegida | Evidencia en conversación/acción |
|---|---|---|
| Adopción de modelo | **RF si gana** (recomendado) | RF A_only obtuvo menor MAE en validación temporal (origen móvil) y LOCO competitivo; se adoptó. |
| Alcance de fase | **Fase modelo 2,4,6,7** (recomendado) | Se ejecutaron 2,3,4,5,6,7 (incluye selección/ablación necesaria para 2/6). |
| Conjunto B | **RF sin Conjunto B** (recomendado) tras informe | Ablación A_only vs A+B: A+B no mejoró temporalmente; se retiró B del modelo de producción. |

## 3. Evidencia de selección de modelo

Fuente: `agropredic_ml_APF3/reports/model_selection.json` (SHA-256: `c38fea9120ce3bfeb0f4d4dd928123c5a65839e593544aa68f588147dc7dd21b`).

Dataset: 162 filas, 10 fundos, campañas 2001–2025.

### 3.1 Ranking por origen móvil (métrica principal de selección)

| Modelo | Features | MAE rolling | MAPE rolling | R² rolling | MAE LOCO | MAE LOFO | Cobertura rolling (q10–q90 base) | Ancho rolling |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **RF (seleccionado)** | **A_only (8)** | **1.5785** | **8.24%** | **0.3776** | **1.4494** | 1.2766 | 80.0% | 4.8342 |
| RF | A+B (12) | 1.6374 | 8.56% | 0.3119 | 1.4503 | 1.2423 | 80.0% | 5.1333 |
| Ridge α=20 | A+B | 1.6941 | 8.61% | 0.1959 | 1.7977 | 1.2850 | 80.0% | 5.3697 |
| Ridge α=10 | A+B | 1.7490 | 8.91% | 0.1125 | 1.8589 | 1.2887 | 80.0% | 5.2862 |
| Ridge α=10 | A_only | 1.7783 | 9.26% | 0.1842 | 1.8851 | 1.3807 | 80.0% | 6.0812 |
| Ridge α=20 | A_only | 1.7726 | 9.23% | 0.1930 | 1.8432 | 1.3785 | 80.0% | 5.9777 |

### 3.2 Justificación de la decisión

- **Por qué RF A_only:** menor MAE/MAPE en origen móvil (criterio temporal) y LOCO competitivo; menor ancho de intervalo que Ridge A_only.
- **Por qué no A+B:** agregar Conjunto B (precipitación/HR/ONI de cosecha) empeoró rolling MAE (1.6374 vs 1.5785) y no mejoró LOCO de forma relevante (1.4503 vs 1.4494). LOFO mejoró levemente, pero no es el criterio principal.
- **Por qué no Ridge:** Ridge A+B α=10 tenía rolling MAE 1.7490 y LOCO 1.8589, peor que RF.
- **Riesgo aceptado:** RF es menos interpretable; se mitigó con surrogate lineal para explicar factores en UI.

## 4. Trazabilidad observación → cambio → evidencia

| Obs. | Problema | Cambio realizado | Evidencia |
|---:|---|---|---|
| 2 | Intervalo/cobertura débil | Intervalo calibrado con cuantiles q09/q91 de residuos out-of-fold y validación LOFO/LOCO/rolling | `model.json`: `q10=-2.373527`, `q90=2.826143`; coberturas 89.51 / 82.72 / 81.67 %. Test: `el intervalo calibrado cumple cobertura >= 80% en las tres validaciones`. |
| 3 | Confianza demasiado alta/fija | Confianza recalibrada por cobertura + historial + horizonte + penalización por datos sintéticos; sin techo fijo 0.90 | `src/lib/simulation/confidence.ts`; `model.ts`/`engine.ts` la usan. Score acotado 0.35–0.85. Tests de contrato/confianza pasan. |
| 4 | `custom` aceptaba -3..3 | `custom` limitado a rango observado `[-1.6, 2.5]` en features, UI y server action | `features.ts` clamp; `wizard.tsx` min/max y mensajes; `actions.ts` zod min(-1.6).max(2.5); test `aplica el mapeo custom y limita la anomalía al rango observado`. |
| 5 | Selección de modelo limitada a Ridge | Script de evaluación comparó Ridge (varios α), RF y GB con LOFO/LOCO/origen móvil | `scripts/evaluate_apf3_models.py`, `model_selection.json`. |
| 6 | Uso de Conjunto B no justificado | Ablación A_only vs A+B; se retiró B del modelo final | Tabla de sección 3; `model.json` solo 8 features A/historial/escala. |
| 7 | Inconsistencias modelo/docs/código | Exportador, runtime, UI, docs y tests alineados a v3 | `export_apf3_model.py`, `model.json` v3, `MODELO.md`, `README.md`, tests v3 con goldens. |

## 5. Justificación por archivo

| Archivo | Tipo | Cambio | Justificación |
|---|---|---|---|
| `scripts/evaluate_apf3_models.py` | Nuevo | Evalúa Ridge/RF/GB con LOFO, LOCO y origen móvil; genera ranking JSON | Evidencia reproducible para obs. 5 y 6. |
| `agropredic_ml_APF3/reports/model_selection.json` | Nuevo | Resultado de la evaluación | Evidencia auditable de la decisión de modelo. |
| `scripts/export_apf3_model.py` | Modificado | Exporta RF A_only, calcula métricas por esquema, calibra intervalo conservador, guarda árboles y surrogate | Generar artefacto de producción v3 alineado con la selección. |
| `src/lib/simulation/apf3/model.json` | Modificado | Modelo v3 (`agropredic-apf3-rf-v3.0`), 8 features, 300 árboles, residuales q09/q91, métricas LOFO/LOCO/rolling, `observedAnomaly` | Artefacto consumido por TS en runtime; sin Python en producción. SHA-256: `52503be51338cb5496ea3999fea6e979545a5d06d463583b7ac795afd73ad2e0` (536,617 bytes). |
| `src/lib/simulation/apf3/model.ts` | Modificado | Tipos para RF/surrogate; predicción por recorrido de árboles; contribución por surrogate lineal | Soportar inferencia RF y mantener factores explicativos. |
| `src/lib/simulation/apf3/features.ts` | Modificado | `anomalyOf` clampea custom al rango observado; `buildApf3Features` solo construye features declaradas por el modelo | Evitar extrapolación fuera de evidencia y desacople de features. |
| `src/lib/simulation/confidence.ts` | Nuevo | Función pura `confidenceFor` | Centralizar cálculo de confianza (obs. 3) y evitar lógica duplicada. |
| `src/lib/simulation/apf3/engine.ts` | Modificado | Usa confianza compartida; filtra features térmicas/hídricas presentes; rationale/factores coherentes con RF | Integrar v3 sin romper contrato de salida. |
| `src/app/app/actions.ts` | Modificado | Validación server `anomalyIndex` `min(-1.6).max(2.5)` | Impedir valores custom fuera de rango observado desde el servidor. |
| `src/app/app/simulations/new/wizard.tsx` | Modificado | UI limita custom a `-1.6..2.5`, textos de confianza/modelo actualizados | Coherencia UX con el contrato real del modelo. |
| `tests/simulation/engine.test.ts` | Modificado | Goldens v3, 8 factores, cobertura >=80%, límites observados, escalado hectáreas | Evidencia automatizada de no regresión funcional. |
| `tests/simulation/features.test.ts` | Modificado | 8 features, mapeo observado, contribución surrogate | Evidencia de mapeo de features y predicción. |
| `MODELO.md` | Modificado | Documenta RF v3, features, intervalo, métricas LOFO/LOCO/rolling, limitaciones | Consistencia técnica para defensa/auditoría. |
| `README.md` | Modificado | Menciona RF v3 y validación LOFO/LOCO/origen móvil | Consistencia de cara pública del repo. |

## 6. Evidencia de validación ejecutada

Comandos ejecutados tras el saneamiento de encoding:

| Comando | Resultado |
|---|---|
| `npm test` | **PASS** — 18 tests, 6 suites, 0 fail (`tests/simulation/engine.test.ts`, `tests/simulation/features.test.ts`) |
| `npm run typecheck` | **PASS** — `tsc --noEmit` sin errores |
| `npm run lint` | **PASS** — `eslint` sin errores |
| `npm run build` | **PASS** — Next.js build completo; rutas generadas; middleware 34.3 kB (compilación finalizada) |

Verificación adicional:

| Verificación | Resultado |
|---|---|
| Búsqueda de mojibake (`Ã`, `Â`, `â€`) en `.ts/.tsx/.md/.json/.py` | 0 coincidencias |
| BOM en archivos modificados | Eliminado; `model.json` sin BOM |
| `git diff --stat` (commit 1) | 14 archivos, 38,608 inserciones, 474 eliminaciones |

## 7. Incidencias y resolución

| Incidencia | Impacto | Resolución | Estado |
|---|---|---|---|
| `README.md` y `src/app/app/actions.ts` quedaron con mojibake al usar PowerShell `Get-Content/Set-Content` con encoding por defecto | Riesgo de texto corrupto en UI/docs | Se restauraron desde HEAD (`git checkout -- ...`) y se reaplicaron solo los cambios intencionales con edición UTF-8 | Resuelto antes del commit |
| BOM agregado por PowerShell 5.1 en archivos nuevos/modificados | Inconsistencia de formato | Se eliminó BOM en archivos de código/docs; verificación por grep/bytes | Resuelto |
| `npm run build` timeout a 120s en primer intento | Falsa señal de fallo | Se reejecutó con timeout mayor; build terminó OK | Resuelto |

## 8. Limitaciones y pendientes (no incluidos en este commit)

| Obs. | Estado | Motivo |
|---:|---|---|
| 1. Datos reales | Bloqueada | Requiere fuente SENAMHI/MIDAGRI/datos de campo y esquema de ingesta. |
| 8. Historial real por fundo | Pendiente | `rend_prev`/`rend_media_hist` siguen aproximados con `baseYieldTHa`. |
| 9. RLS/aislamiento completo | Pendiente | Aislamiento actual por `org_id` en consultas; falta RLS en Postgres. |
| 10. E2E/UI demo | Pendiente | No hay pruebas E2E de flujo completo. |
| 11. Python deps/CI | Pendiente | Falta unificar dependencias Python y pipeline CI. |
| 12. Despliegue/seguridad/monitoreo | Pendiente | Fuera del alcance de Fase 1. |

## 9. Cómo reproducir

```bash
# Evaluación comparativa (genera reporte)
uv run --with numpy --with pandas --with scikit-learn python scripts/evaluate_apf3_models.py

# Exportar modelo seleccionado a JSON usado por runtime TS
uv run --with numpy --with pandas --with scikit-learn python scripts/export_apf3_model.py

# Validación
npm test
npm run typecheck
npm run lint
npm run build
```

## 10. Criterio de aceptación de la fase

La fase se considera completada cuando:
- RF A_only queda seleccionado con evidencia reproducible (`model_selection.json`). ✅
- `model.json` y runtime TS usan el mismo contrato v3. ✅
- Intervalo calibrado cumple cobertura >= 80% en LOFO/LOCO/rolling. ✅
- `custom` no acepta valores fuera del rango observado. ✅
- Confianza ya no es fija en 0.90. ✅
- Tests/typecheck/lint/build pasan. ✅
