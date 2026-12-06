# AgroPredic — Despliegue y operación (obs. 12)

## 1. Objetivo

Dejar el MVP ejecutable en entorno real (Postgres/Supabase o PGlite local), con checklist de seguridad y monitoreo mínimo.

## 2. Variables de entorno

| Variable | Requerida | Uso |
|---|---|---|
| `DATABASE_URL` | Sí en prod | `postgres://...` (Supabase/PG). Vacío o `pglite:./.data/pglite` en local. |
| `SEED_PASSWORD` | Recomendada | Password de cuentas demo seed. |
| `AUTO_SEED` | Opcional | `true/false` (default true). En prod poner `false` tras seed inicial. |
| `PAYMENTS_WEBHOOK_SECRET` | Sí en prod | Firma HMAC de webhooks de pago simulados. |

## 3. Despliegue local (demo)

```bash
npm install
npm run dev
# http://localhost:3000
```

## 4. Despliegue con Postgres/Supabase

```bash
# 1) Configurar .env.local
DATABASE_URL=postgres://user:pass@host:5432/postgres
AUTO_SEED=false
PAYMENTS_WEBHOOK_SECRET=<secreto-largo>

# 2) Instalar y construir
npm ci
npm run build
npm run start
```

Migraciones: `src/db/index.ts` ejecuta migraciones de `./drizzle` al iniciar. En Supabase usar conexión de sesión/pooler compatible con migraciones.

## 5. CI/CD

Workflow: `.github/workflows/ci.yml`.
- Job `web`: typecheck, lint, test, build.
- Job `model-tools`: `uv sync --frozen`, py_compile, reexporta `model.json` y falla si hay drift.

Recomendación CD: desplegar solo si CI verde en `main`; usar secretos de plataforma para `DATABASE_URL` y `PAYMENTS_WEBHOOK_SECRET`.

## 6. Seguridad (estado actual)

Implementado:
- Aislamiento multi-tenant por `org_id` en consultas y acciones server-side.
- RBAC por permisos (`authorize()` en server actions).
- Sesiones cookie httpOnly; passwords con argon2id.
- Headers básicos: `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`.
- Validación de entrada con Zod en acciones.
- RLS defense-in-depth para `farm_campaigns` al conectar a Postgres real (`src/db/index.ts`), además de filtro por `org_id`.

Pendiente para hardening completo:
- RLS en todas las tablas de negocio (no solo `farm_campaigns`).
- Rate limiting en login/reset/webhooks.
- Rotación de secretos y gestión KMS.
- Auditoría de dependencias y política de parches.
- CORS/CSRF según despliegue final y dominios.
- Encriptado/gestión de secretos SSO.

## 7. Monitoreo mínimo

- Health check: `GET /api/health` => `{ok:true}` cuando DB inicializa.
- Logs de plataforma: capturar stdout/stderr de Next.js.
- Alertas operativas mínimas: errores 5xx, fallos de migración, latencia p95, fallos de login.
- Producto: eventos `analytics_events` y `audit_log` ya registrados en DB.

## 8. Checklist pre-producción

- [ ] `AUTO_SEED=false` en prod.
- [ ] `SEED_PASSWORD` y `PAYMENTS_WEBHOOK_SECRET` fuertes.
- [ ] DB Postgres gestionada con backups.
- [ ] Migraciones aplicadas en staging antes de prod.
- [ ] CI verde (web + model-tools).
- [ ] `/api/health` responde OK.
- [ ] Verificar login + simulación + decisión en staging.
- [ ] Revisar RLS/políticas en Supabase para tablas de negocio.
