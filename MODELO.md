# Modelo APF3 de AgroPredic

## 1. Qué predice

APF3 predice el **rendimiento exportable de uva de mesa en el Valle de Ica**, en toneladas por hectárea (`t/ha`), con unos 6 a 8 meses de anticipación respecto de la cosecha principal.

El modelo se usa en el prototipo para simulaciones de tipo `YIELD` cuando el cultivo es `uva` y la zona es `ica`. Para cadena de frío, otros cultivos u otras zonas, el prototipo mantiene el motor demo v0.

> Todos los datos del modelo son **sintéticos**. Las métricas miden desempeño sobre relaciones programadas y validaciones temporales/por fundo sobre ese dataset; no demuestran precisión con datos reales.

## 2. Datos de entrenamiento

| Elemento | Valor |
| --- | --- |
| Registros | 162 |
| Fundos | 10 |
| Campañas | 2001–2025 |
| Faltantes | 0 |
| Duplicados | 0 |
| Rendimiento medio | 19.68 t/ha |
| Desviación estándar | 2.31 t/ha |

La campaña `c` se define de agosto de `c-1` a julio de `c`. El pronóstico se hace al **30 de junio** del año de inicio. Las variables usadas son observables al corte (Conjunto A + historial + escala).

## 3. Variables del modelo

El modelo final usa **8 predictores** (Conjunto A, sin Conjunto B). La ablación mostró que el Conjunto B (variables de cosecha futura usadas como escenario) empeoraba el error temporal/origen móvil; por eso se retiró del modelo de producción.

| Variable | Tipo | Significado |
| --- | --- | --- |
| `oni_djf_previo` | A | ONI DJF del año de inicio, observado al 30-jun. |
| `anom_tmax_ene_mar` | A | Anomalía de temperatura máxima de enero a marzo del año de inicio. |
| `anom_tmean_abr_jun` | A | Anomalía de temperatura media de abril a junio del año de inicio. |
| `precip_ene_mar_prev` | A | Precipitación acumulada de enero a marzo del año de inicio. |
| `rend_prev` | Historial | Rendimiento del fundo en la campaña anterior. |
| `rend_media_hist` | Historial | Media histórica del fundo antes de la campaña. |
| `n_campanas_previas` | Historial | Número de campañas registradas antes de la campaña. |
| `hectareas` | Escala | Superficie del fundo. |

Objetivo: `rend_t_ha`.

## 4. Traducción desde el prototipo

Sea `A` la anomalía del escenario:

- `neutral` → `0`
- `nino_moderate` → `1.3`
- `nino_strong` → `2.6` (ligeramente fuera del máximo observado; se reporta como extrapolación leve)
- `custom` → valor del usuario, limitado al rango observado `[-1.6, 2.5]`

Las variables climáticas se construyen con la relación lineal estimada del dataset:

```text
feature = intercepto + pendiente * A
```

| Feature | Intercepto | Pendiente |
| --- | ---: | ---: |
| `anom_tmax_ene_mar` | 0.180850 | 0.860181 |
| `anom_tmean_abr_jun` | 0.173057 | 0.543151 |
| `precip_ene_mar_prev` | 3.445229 | -0.164859 |

Las precipitaciones se limitan a `>= 0`. Los coeficientes se guardan en `model.json` (`scenario.climates`).

Las variables no climáticas se aproximan desde el prototipo:

| Feature | Valor en el prototipo |
| --- | --- |
| `rend_prev` | `crop.baseYieldTHa` |
| `rend_media_hist` | `crop.baseYieldTHa` |
| `n_campanas_previas` | `farm.historyYears` |
| `hectareas` | `farm.hectares` |

`rend_prev` y `rend_media_hist` usan el rendimiento base del cultivo porque el prototipo todavía no guarda historial real por fundo. Cuando exista ese dato, debe reemplazar a `crop.baseYieldTHa`.

## 5. Ecuación / algoritmo del modelo

Modelo seleccionado: **Random Forest Regressor** (`n_estimators=300`, `max_depth=4`, `min_samples_leaf=4`, `random_state=42`), sobre 8 features.

La selección se hizo comparando Ridge, Random Forest y Gradient Boosting con LOFO, LOCO (leave-one-campaign-out) y origen móvil (walk-forward). Se eligió RF sin Conjunto B por menor error temporal (origen móvil) y LOCO competitivo.

```text
ŷ = promedio(árbol_1(x), ..., árbol_300(x))
```

Los árboles se exportan a `src/lib/simulation/apf3/model.json` y se evalúan en TypeScript en producción (sin Python en runtime).

Para explicabilidad en la UI se usa un **surrogate lineal** (`StandardScaler + Ridge(alpha=10)`) entrenado sobre los mismos datos: sus contribuciones por feature alimentan la tarjeta de factores. La predicción operativa sí usa el Random Forest.

## 6. Escenarios y rango

A partir de la predicción central `ŷ`:

- **Central:** `ŷ`
- **Optimista:** `ŷ + 2.8261`
- **Pesimista:** `ŷ - 2.3735`

Los cuantiles se calibraron con residuos out-of-fold (q09/q91) y se eligió un intervalo conservador que alcanza cobertura >= 80 % en las tres validaciones:

| Validación | Cobertura |
| --- | ---: |
| LOFO (deja un fundo fuera) | 89.5 % |
| LOCO (deja una campaña fuera) | 82.7 % |
| Origen móvil (walk-forward) | 81.7 % |

La base para el cambio porcentual es `crop.baseYieldTHa` (19.5 t/ha en el catálogo).

## 7. Métricas

| Evaluación | MAE | RMSE | MAPE | R² |
| --- | ---: | ---: | ---: | ---: |
| LOFO (fundo fuera) | 1.277 | 1.610 | 6.63 % | 0.512 |
| LOCO (campaña fuera) | 1.449 | 1.841 | 7.60 % | 0.362 |
| Origen móvil (temporal) | 1.578 | 1.946 | 8.24 % | 0.274 |

Criterio APF2: `MAPE <= 15 %` y `cobertura >= 80 %`. El modelo cumple MAPE en las tres validaciones y cumple cobertura con el intervalo calibrado.

## 8. Confianza

La confianza no es fija. Se calcula por simulación con:

- cobertura empírica mínima entre LOFO y origen móvil,
- historial del fundo (`historyYears`),
- penalización por horizonte > 6 meses,
- penalización por fuente sintética.

Score máximo práctico: `0.85`. Etiquetas: alta ≥ 0.75, media ≥ 0.60, baja en otro caso. La UI muestra la cobertura y el rango observado para evitar sobreconfianza.

## 9. Integración en el prototipo

1. El usuario elige fundo, campaña, escenario climático y horizonte.
2. `src/lib/simulation/service.ts` construye un `SimulationInput`.
3. `src/lib/simulation/engine.ts` enruta:
   - `YIELD` + `uva` + `ica` → `src/lib/simulation/apf3/engine.ts`.
   - `COLD_CHAIN` u otro cultivo/zona → `src/lib/simulation/engine-v0.ts`.
4. El motor APF3 construye features, predice con RF, aplica el intervalo calibrado y genera escenarios, factores, acciones y serie mensual.
5. El resultado se guarda con `modelVersion = "agropredic-apf3-rf-v3.0"` y `dataQuality = "apf3_synthetic"`.

No se ejecuta Python en producción. El prototipo usa `model.json` exportado.

## 10. Limitaciones

- Los datos son sintéticos; el modelo no está validado con SENAMHI, MIDAGRI ni datos reales.
- `rend_prev` y `rend_media_hist` usan el rendimiento base del cultivo como aproximación.
- El escenario custom se limita al rango observado de ONI (`-1.6` a `2.5`); Niño fuerte (2.6) es una extrapolación leve.
- El modelo fue entrenado para uva de mesa en Ica. No debe usarse en otros cultivos/zonas.
- El horizonte de la UI solo afecta la presentación de la serie mensual; el corte del modelo es fijo (30-jun).
- Los factores usan un surrogate lineal para explicar la predicción RF.
- La cadena de frío sigue siendo un motor demo parametrizado.

## 11. Cómo reentrenar y actualizar

```bash
cd agropredic_ml_APF3
./ejecutar_pipeline.sh
cd ..
uv run --with numpy --with pandas --with scikit-learn python scripts/evaluate_apf3_models.py
uv run --with numpy --with pandas --with scikit-learn python scripts/export_apf3_model.py
npm test
npm run typecheck
npm run lint
npm run build
```

`evaluate_apf3_models.py` compara modelos y genera `agropredic_ml_APF3/reports/model_selection.json`. `export_apf3_model.py` exporta el modelo seleccionado a `src/lib/simulation/apf3/model.json`.

## 12. Archivos relevantes

| Archivo | Rol |
| --- | --- |
| `agropredic_ml_APF3/data/processed/dataset_modelado.csv` | Dataset de modelado. |
| `scripts/evaluate_apf3_models.py` | Comparación Ridge/RF/GB, LOFO/LOCO/origen móvil y ablación A vs A+B. |
| `scripts/export_apf3_model.py` | Entrena, calibra intervalo y exporta parámetros/árboles a JSON. |
| `agropredic_ml_APF3/reports/model_selection.json` | Evidencia de selección de modelo. |
| `src/lib/simulation/apf3/model.json` | Modelo exportado usado por el prototipo. |
| `src/lib/simulation/apf3/model.ts` | Tipos y predicción RF. |
| `src/lib/simulation/apf3/features.ts` | Traducción de `SimulationInput` a features y límites de anomalía. |
| `src/lib/simulation/apf3/engine.ts` | Motor APF3 que implementa el contrato. |
| `src/lib/simulation/confidence.ts` | Cálculo de confianza calibrada. |
| `tests/simulation/engine.test.ts` | Pruebas funcionales del motor APF3. |
| `tests/simulation/features.test.ts` | Pruebas de features y predicción. |
