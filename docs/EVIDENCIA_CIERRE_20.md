# AgroPredic — Evidencia de cierre y respuestas de sustentación (BORRADOR)

> Estado: borrador de trabajo. No modifica el repositorio ni el código del proyecto.
> Convención: ✅ verificado en el repo · ⚠️ requiere dato/evidencia externa · ⛔ no existe/no implementado.
> Regla: no se declara como "cumplido" nada que no tenga archivo, comando o resultado reproducible.

## 0. Veredicto rápido

| Criterio | Qué se puede defender hoy | Qué falta para 20/20 |
|---|---|---|
| Criterio 1 (4 pts) | Modelo, métricas, CI, tests, health check | Gestión real (obs. 1), holdout reservado (obs. 2), deps exactas/MD5 (obs. 11), monitoreo/backup real (obs. 12) |
| Datos | Pipeline reproducible con datos sintéticos | Fuente real Copernicus/SENAMHI, procedencia y licencia |
| Seguridad | Login, RBAC, aislamiento por `org_id` | RLS completo y verificado; validación de CSV si la rúbrica la exige |
| Resultados | Métricas del RF v3 y barrido de alpha | CP01–CP10, p95, mejora vs persistencia |
| Gestión | Commits con fecha real | Sprints 5–7, video, nota APF3, capturas |

---

## 1. Criterio 1 (4 pts)

### Obs. 1 — Gestión real con TUSNE, SENAMHI o un fundo

- ⛔ No hay evidencia en el repositorio de correo, fecha, respuesta, acta o adjunto con TUSNE, SENAMHI o un fundo.
- ✅ El repo solo contiene documentación técnica, pipeline y datos sintéticos. No hay bandeja, PDF, correo ni acta.
- ⚠️ Para que la obs. 1 deje de ser "parcial" necesito de ti, como mínimo:
  1. Entidad contactada (TUSNE / SENAMHI / fundo).
  2. Fecha del contacto y fecha de respuesta.
  3. Medio (correo, formulario, reunión, llamada).
  4. Resumen textual de la respuesta o adjunto.
  5. Si hubo datos entregados: archivo, variables y periodo.
- Redacción honesta sugerida si no hay respuesta:
  > "Se identificaron las fuentes y se estableció contacto inicial; a la fecha de cierre no se obtuvo respuesta formal, por lo que la validación con datos reales queda como trabajo futuro."
- Estado: **parcial** hasta no adjuntar evidencia.

### Obs. 2 — Prueba reservada 2021–2025 y cobertura

- ✅ El modelo final es `agropredic-apf3-rf-v3.0` (`src/lib/simulation/apf3/model.json`): Random Forest, 300 árboles, `max_depth=4`, `min_samples_leaf=4`, `random_state=42`, 8 features.
- ✅ Dataset de entrenamiento: **162 filas, 10 fundos, campañas 2001–2025**, `training.source = "synthetic"`.
- ⛔ **No existe un holdout 2021–2025 bloqueado e independiente.** La cobertura 89.5 / 82.7 / 81.7 % se calcula con residuos out-of-fold de LOFO, LOCO y origen móvil, no con una prueba reservada.
- ✅ Coberturas y métricas del artefacto:

| Esquema | MAE | RMSE | MAPE | R² | Cobertura base | Cobertura con intervalo final |
|---|---:|---:|---:|---:|---:|---:|
| LOFO (fundo fuera) | 1.2766 | 1.5917 | 6.63 % | 0.5229 | 81.5 % | **89.5 %** |
| LOCO (campaña fuera) | 1.4494 | 1.7945 | 7.60 % | 0.3936 | 81.5 % | **82.7 %** |
| Origen móvil (temporal) | 1.5785 | 1.9929 | 8.24 % | 0.3776 | 81.7 % | **81.7 %** |

- ⚠️ Para cumplir la rúbrica de prueba reservada:
  1. Definir holdout: campañas 2021–2025.
  2. Reentrenar excluyendo 2021–2025 del train y de la calibración del intervalo.
  3. Evaluar una sola vez sobre 2021–2025.
  4. Guardar `reports/holdout_2021_2025.json` con MAE, RMSE, MAPE, R² y cobertura.
  5. Documentar que el intervalo final `q10=-2.3735`, `q90=2.8261` se calibró sin ese holdout.
- ⚠️ Inconsistencia detectada: `MODELO.md` muestra RMSE/R² distintos a `model.json` (LOFO 1.610/0.512 vs 1.5917/0.5229; LOCO 1.841/0.362 vs 1.7945/0.3936; rolling 1.946/0.274 vs 1.9929/0.3776). Hay que decidir cuál es la fuente oficial y corregir el otro.

### Obs. 11 — Versión de Python y dependencias

- ✅ `pyproject.toml`: `requires-python = ">=3.11"`.
- ✅ Dependencias declaradas:
  - `numpy>=2.0,<3`
  - `pandas>=2.2,<4`
  - `scikit-learn>=1.5,<2`
- ✅ Existe `uv.lock` (lockfile reproducible). **No existe `requirements.txt`.**
- ✅ CI (`.github/workflows/ci.yml`) usa `uv sync --frozen`, `py_compile` y reexporta `model.json` para detectar drift.
- ⛔ No hay verificación MD5 en el repo. La integridad se apoya en `uv.lock` y en el diff del export, no en MD5.
- ⚠️ Para cerrar obs. 11:
  1. Confirmar versión exacta de Python usada (3.11 o 3.12) y fijarla en CI.
  2. Generar `requirements.txt` con versiones exactas: `uv export --format requirements-txt --no-hashes > requirements.txt` o `uv pip freeze`.
  3. Añadir manifiesto de hashes (`requirements.txt` con `--hash` o `sha256sum` de `uv.lock`).
  4. Corregir el mojibake de `pyproject.toml` (`evaluaciA3n` → `evaluación`).

### Obs. 12 — Monitoreo y respaldo

- ✅ Existe `GET /api/health` (nuevo, sin commit) que verifica inicialización de DB.
- ✅ Existen headers `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` en `next.config.ts`.
- ✅ Existe `docs/DESPLIEGUE_SEGURIDAD_OBS12.md` con checklist.
- ⛔ No hay Vercel Analytics, logs de Supabase, alertas, APM ni política de respaldo configurada en el repo.
- ⛔ No hay evidencia de restauración de backup.
- ⚠️ Para cerrar obs. 12:
  1. Elegir plataforma (Vercel + Supabase u otra).
  2. Activar log drain/APM y alertas 5xx, latencia p95 y fallos de login.
  3. Configurar backup (PITR o diario), retención y **prueba de restauración**.
  4. Documentar URL, paneles y capturas.

---

## 2. Datos

### 2.1 Copernicus y SENAMHI en el pipeline

- ✅ `agropredic_ml_APF3/README.md` dice textualmente: "Datos **sintéticos** (uva de mesa, Valle de Ica). No describen el desempeño sobre datos reales."
- ✅ Insumos reales del pipeline:
  - `data/raw/oni_djf.csv`
  - `data/raw/clima_ica_mensual_raw.csv`
  - `data/raw/rendimiento_fundos_raw.csv`
  - `data/raw/generacion_parametros.json`
  - `_verdad_terreno_*` (solo para validar el ETL sintético)
- ⛔ No hay descarga, script ni metadatos de Copernicus/ERA5 ni de SENAMHI (variable, estación/grilla, periodo, fecha de descarga, licencia, checksum).
- ⛔ No entraron al pipeline ni al reentrenamiento. El modelo usa las variables A (ONI y clima) generadas sintéticamente.
- ⛔ La página de SENAMHI citada no tiene archivo, URL ni dato concreto extraído en el repo.
- ⚠️ Para CF3 se necesita una ficha de procedencia:
  > fuente, variable, zona/estación/grilla, periodo, fecha de descarga, licencia, checksum y script de ingesta.

### 2.2 Historial real por fundo

- ✅ Los fundos y rendimientos del prototipo son **de prueba**: los inserta `src/db/seed.ts` (demo), no un usuario real.
- ✅ El modelo declara `training.source = "synthetic"` y 10 fundos.
- ✅ La nueva tabla `farm_campaigns` (sin commit) permite historial por campaña, pero hoy se llena desde el seed y la UI es solo lectura.
- ⛔ No hay carga real ni evidencia de quién la cargó.
- ⚠️ Para declararlo real: fuente, responsable, fecha, consentimiento y archivo de origen.

### 2.3 Cifras de investigación del sector

- ⛔ No hay cifras sectoriales citadas en el repo (ni fuente, ni documento, ni año).
- ⚠️ No citaré ninguna cifra que no me confirmes con documento. Si tienes el informe, pásame título, autor, año, página y URL/DOI.

---

## 3. Seguridad

### 3.1 RLS y aislamiento

- ✅ Aislamiento primario: todas las consultas y acciones filtran por `org_id` y validan permisos en servidor.
- ⚠️ RLS actual (en `src/db/index.ts`, sin commit):
  - Solo aplica a `farm_campaigns`.
  - Hace `ENABLE` + `FORCE ROW LEVEL SECURITY`.
  - Policy: `org_id::text = current_setting('app.current_org_id', true)`.
  - **Bug crítico**: nadie ejecuta `set_config('app.current_org_id', ...)`. En Postgres real, las lecturas devuelven 0 filas y los INSERT del seed fallan por `WITH CHECK`.
- ⛔ No hay archivo `.sql` de migración RLS ni políticas para las demás tablas tenant (`farms`, `simulations`, `decisions`, `alerts`, `shipments`, `invoices`, `payments`, etc.).
- Propuesta (no aplicada) para Postgres:
  ```sql
  -- Requiere rol de aplicación NO owner y set_config por transacción
  ALTER TABLE farm_campaigns ENABLE ROW LEVEL SECURITY;
  CREATE POLICY farm_campaigns_org_isolation ON farm_campaigns
    USING (org_id::text = current_setting('app.current_org_id', true))
    WITH CHECK (org_id::text = current_setting('app.current_org_id', true));
  ```
  Y en la app:
  ```ts
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.current_org_id', ${orgId}, true)`);
    // consultas de la transacción
  });
  ```
- Recomendación: **no declarar RLS completo** hasta corregir el bug y definir el rol restringido. Para el MVP, quitar `FORCE` y documentar que el aislamiento efectivo es `org_id`.

### 3.2 Login y roles

- ✅ Login con token opaco aleatorio en cookie `ap_session` (`httpOnly`, `secure` en producción, `sameSite=lax`, TTL 7 días). Solo se guarda el SHA-256 del token en DB.
- ✅ Password con argon2id (`memoryCost=19456`, `timeCost=2`, `parallelism=1`), mínimo 10 caracteres con letra y número.
- ✅ Roles: `SUPERADMIN`, `ORG_ADMIN`, `ORG_ANALYST`, `IMPERSONATOR` (solo lectura).
- ✅ Matriz de permisos `recurso:acción` en `src/lib/auth/rbac.ts`; se valida en servidor con `authorize()`.
- ✅ Revocación de sesiones al resetear password.

### 3.3 Validación de CSV

- ⛔ **No existe carga/importación de CSV en la aplicación.** No hay endpoint, formulario ni acción que reciba archivos.
- ✅ La validación de CSV existe solo en Python, en `agropredic_ml_APF3/ml/02b_validar_etl.py`:
  - Compara contra "verdad de terreno" sintética.
  - Mide celdas imputadas, MAE/máximo error de imputación y recuperación exacta.
  - No valida tamaño, extensión ni MIME porque es un script local, no una carga web.
- ⚠️ Si la rúbrica exige carga de CSV en la app, hay que implementarla con:
  - límite de tamaño (p. ej. 5 MB),
  - extensión `.csv` y MIME `text/csv`,
  - cabeceras permitidas/requeridas,
  - límite de filas,
  - validación Zod por fila,
  - codificación UTF-8 y saneamiento,
  - errores por fila y resumen,
  - auditoría (`audit`) y aislamiento por `org_id`.
- Hoy no se puede afirmar que exista esa validación.

---

## 4. Resultados finales

### 4.1 Build y URL

- ✅ `npm run build` de Fase 1 terminó correctamente (evidencia en `docs/CAMBIOS_FASE1_APF3.md`).
- ⚠️ Los cambios actuales de obs. 8/9/12 **no se han vuelto a construir**. Hay que ejecutar `npm run build` con timeout ≥300 s antes de declarar el build final.
- ⚠️ URL pública: la tienes tú; el repo no la contiene.

### 4.2 p95

- ⛔ No hay medición de latencia p95 en el repo. Sin APM/logs no se puede afirmar.
- ⚠️ Para obtenerlo: medir 20–30 ejecuciones de simulación y login, o activar Vercel/Supabase logs. Reportar p50/p95 y fecha.

### 4.3 CP01–CP10 con RF v3

- ⛔ No existe una suite CP01–CP10 en el repo. Los tests actuales son unitarios de motor/features, no casos de prueba CP.
- ✅ Conteo real:
  - En el commit `e96dd0d`: **18 tests** (12 en `engine.test.ts` + 6 en `features.test.ts`).
  - Hoy (con el test de historial real): **19 tests**.
  - El mensaje de commit no dice 17. Si alguien afirma 17, está equivocado; la evidencia es el conteo de `it(` en los archivos.
- ⚠️ Para completar CP01–CP10: definir cada CP (entrada, resultado esperado, resultado obtenido, captura) y ejecutarlos con el RF v3.

### 4.4 Errores del test temporal (RF v3)

- ✅ De `model.json` (origen móvil / test temporal):
  - MAE = **1.5785**
  - RMSE = **1.9929**
  - MAPE = **8.24 %**
  - R² = **0.3776**
- ⛔ No hay baseline de persistencia calculado en el repo, por lo que no hay "mejora frente a persistencia" verificable.
- ⚠️ Para calcularla: baseline = último rendimiento observado del fundo (persistencia) vs predicción RF sobre el mismo holdout; reportar ΔMAE, ΔRMSE, ΔMAPE.

### 4.5 Curva de alpha (barrido)

- ✅ Disponible en `agropredic_ml_APF3/reports/model_selection.json` (Ridge, origen móvil):

| Alpha | A_only MAE | A_only MAPE | A_only R² | A+B MAE | A+B MAPE | A+B R² |
|---:|---:|---:|---:|---:|---:|---:|
| 0.5 | 1.8509 | 9.65 % | 0.0605 | 2.2047 | 11.37 % | -0.7113 |
| 1 | 1.8344 | 9.56 % | 0.0873 | 2.0760 | 10.67 % | -0.4353 |
| 2 | 1.8172 | 9.47 % | 0.1222 | 1.9501 | 9.99 % | -0.2101 |
| 3 | 1.8064 | 9.41 % | 0.1431 | 1.8869 | 9.65 % | -0.1039 |
| 5 | 1.7922 | 9.34 % | 0.1655 | 1.8238 | 9.32 % | 0.0039 |
| 10 | 1.7783 | 9.26 % | 0.1842 | 1.7490 | 8.91 % | 0.1125 |
| 20 | 1.7726 | 9.23 % | 0.1930 | 1.6941 | 8.61 % | 0.1959 |
| RF | **1.5785** | **8.24 %** | **0.3776** | 1.6374 | 8.56 % | 0.3119 |

- Nota: el barrido de alpha es evidencia de selección de modelo (obs. 5/6). La obs. 4 del documento es el rango `custom` `[-1.6, 2.5]`; no confundir ambas.

---

## 5. Gestión y cierre

- ✅ Fecha real de `e96dd0d`: **2026-12-05 20:04:14 -0500**.
- ⚠️ `docs/CAMBIOS_FASE1_APF3.md` dice `2026-05-12`: **error**, debe corregirse a 2026-12-05.
- ⛔ Sprints 5–7: no hay fechas, puntos ni responsables en el repo.
- ⛔ Link del video y quién presenta cada parte: no está en el repo.
- ⛔ Nota del APF3 (18.0 vs 18.5): no hay confirmación del docente en el repo.
- ⛔ Capturas de login, simulación con rango/confianza, aviso de escenario, carga de historial y alerta: no hay capturas de la app. Solo existen figuras del pipeline en `agropredic_ml_APF3/figures/`.
- ⚠️ Todo lo anterior lo debes aportar tú; no lo puedo fabricar.

---

## 6. Inconsistencias detectadas (corregir antes de entregar)

| # | Inconsistencia | Evidencia | Acción |
|---:|---|---|---|
| 1 | Fecha del documento Fase 1 | `docs/CAMBIOS_FASE1_APF3.md` línea 7: `2026-05-12` | Cambiar a `2026-12-05` (fecha real del commit) |
| 2 | Conteo de tests | Doc dice 18; commit `e96dd0d` tiene 18; hoy hay 19 | Aclarar "18 al commit / 19 actual" |
| 3 | Métricas RMSE/R² | `MODELO.md` vs `model.json` no coinciden | Unificar con `model.json` (artefacto) |
| 4 | Datos reales vs sintéticos | `model.json`: `source: synthetic`; README: sintéticos | No afirmar datos reales |
| 5 | RLS roto en Postgres | `FORCE RLS` sin `set_config` | Corregir o quitar `FORCE` |
| 6 | Mojibake | `service.ts`, `pyproject.toml`, `MODELO.md`, `model.json` | Limpiar con UTF-8 sin BOM |
| 7 | `requirements.txt` | No existe; solo `uv.lock` | Generar y fijar versiones |

---

## 7. Lista mínima para llegar a 20/20

1. Adjuntar evidencia de gestión real (obs. 1) o redactar "parcial".
2. Ejecutar y documentar holdout 2021–2025 (obs. 2).
3. Fijar Python/deps exactas, generar `requirements.txt` y hashes (obs. 11).
4. Activar monitoreo/backup y documentarlo (obs. 12).
5. Añadir ficha de procedencia de datos (si se usan) o declarar sintéticos.
6. Corregir RLS y documentar alcance real.
7. Implementar validación CSV solo si la rúbrica la exige.
8. Ejecutar `npm run build` final y capturar resultado.
9. Medir p95 y mejora vs persistencia.
10. Definir y ejecutar CP01–CP10.
11. Corregir fecha, tests, métricas y mojibake.
12. Aportar sprints, video, nota y capturas.
