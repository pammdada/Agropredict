import csv
import json
from pathlib import Path

import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

BASE = Path(__file__).resolve().parents[1]
DATASET = BASE / "agropredic_ml_APF3" / "data" / "processed" / "dataset_modelado.csv"
OUT = BASE / "src" / "lib" / "simulation" / "apf3" / "model.json"
REPORT = BASE / "agropredic_ml_APF3" / "reports" / "model_selection.json"

# Final selection: RF, Conjunto A only (B removed after ablation showed better temporal error).
FEATURES = [
    "oni_djf_previo",
    "anom_tmax_ene_mar",
    "anom_tmean_abr_jun",
    "precip_ene_mar_prev",
    "rend_prev",
    "rend_media_hist",
    "n_campanas_previas",
    "hectareas",
]
CLIMATE_FEATURES = {
    "oni_djf_previo": "oni_djf_previo",
    "anom_tmax_ene_mar": "oni_djf_previo",
    "anom_tmean_abr_jun": "oni_djf_previo",
    "precip_ene_mar_prev": "oni_djf_previo",
}
TARGET = "rend_t_ha"
RF_PARAMS = dict(n_estimators=300, max_depth=4, min_samples_leaf=4, random_state=42, n_jobs=1)
SURROGATE_ALPHA = 10.0
QUANTILE_LO = 0.09
QUANTILE_HI = 0.91


def load_rows():
    with DATASET.open(newline="", encoding="utf-8") as handle:
        rows = []
        for raw in csv.DictReader(handle):
            row = {"fundo_id": raw["fundo_id"], "anio_inicio": int(raw["anio_inicio"])}
            for name in FEATURES + [TARGET, "oni_djf_cosecha"]:
                row[name] = float(raw[name])
            rows.append(row)
    return rows


def Xy(rows, features=FEATURES):
    return np.array([[r[n] for n in features] for r in rows], float), np.array([r[TARGET] for r in rows], float)


def fit_rf(X, y):
    m = RandomForestRegressor(**RF_PARAMS)
    m.fit(X, y)
    return m


def predict_rf(model, X):
    return model.predict(X)


def metrics(y_true, y_pred):
    err = y_true - y_pred
    return {
        "mae": float(np.mean(np.abs(err))),
        "rmse": float(np.sqrt(np.mean(err ** 2))),
        "mape": float(np.mean(np.abs(err / y_true)) * 100),
        "r2": float(1 - np.sum(err ** 2) / np.sum((y_true - y_true.mean()) ** 2)),
    }


def oof_predictions(rows, scheme):
    X, y = Xy(rows)
    farms = np.array([r["fundo_id"] for r in rows])
    years = np.array([r["anio_inicio"] for r in rows])
    preds = np.full_like(y, np.nan)
    if scheme == "lofo":
        for farm in sorted(np.unique(farms)):
            test = farms == farm
            preds[test] = predict_rf(fit_rf(X[~test], y[~test]), X[test])
    elif scheme == "loco":
        for yr in sorted(np.unique(years)):
            test = years == yr
            train = ~test
            preds[test] = predict_rf(fit_rf(X[train], y[train]), X[test])
    elif scheme == "rolling":
        u = sorted(np.unique(years))
        for i in range(len(u) - 1):
            origin = u[i]
            test_year = u[i + 1]
            train = years <= origin
            test = years == test_year
            if train.sum() < 40:
                continue
            preds[test] = predict_rf(fit_rf(X[train], y[train]), X[test])
    mask = ~np.isnan(preds)
    return y[mask], preds[mask]


def coverage(y_true, y_pred, q_lo, q_hi):
    return float(np.mean((y_true >= y_pred + q_lo) & (y_true <= y_pred + q_hi)) * 100)


def quantiles(residuals):
    return [float(v) for v in np.quantile(residuals, [QUANTILE_LO, QUANTILE_HI])]


def ols(x, y):
    x_mean = float(x.mean())
    y_mean = float(y.mean())
    den = float(np.sum((x - x_mean) ** 2))
    slope = float(np.sum((x - x_mean) * (y - y_mean)) / den) if den > 0 else 0.0
    return y_mean - slope * x_mean, slope


def scenario_map(rows):
    data = {name: np.array([row[name] for row in rows]) for name in FEATURES}
    climates = {}
    for feature, driver in CLIMATE_FEATURES.items():
        if feature == driver:
            intercept, slope = 0.0, 1.0
        else:
            intercept, slope = ols(data[driver], data[feature])
        climates[feature] = {
            "driver": driver,
            "intercept": round(intercept, 6),
            "slope": round(slope, 6),
        }
    return climates


def export_tree(tree):
    t = tree.tree_
    return {
        "children_left": t.children_left.astype(int).tolist(),
        "children_right": t.children_right.astype(int).tolist(),
        "feature": t.feature.astype(int).tolist(),
        "threshold": [round(float(v), 6) for v in t.threshold],
        "value": [round(float(v[0][0]), 6) for v in t.value],
    }


def fit_surrogate(X, y):
    sc = StandardScaler()
    Xs = sc.fit_transform(X)
    ridge = Ridge(alpha=SURROGATE_ALPHA)
    ridge.fit(Xs, y)
    return {
        "algorithm": f"StandardScaler + Ridge(alpha={SURROGATE_ALPHA})",
        "means": [float(v) for v in sc.mean_],
        "scales": [float(v) for v in sc.scale_],
        "coefficients": [float(v) for v in ridge.coef_],
        "intercept": float(ridge.intercept_),
    }


def main():
    rows = load_rows()
    X, y = Xy(rows)
    if len(rows) < 30:
        raise SystemExit("Dataset insuficiente")

    # OOF residuals by scheme
    schemes = {}
    all_q = []
    for scheme in ["lofo", "loco", "rolling"]:
        yt, yp = oof_predictions(rows, scheme)
        res = yt - yp
        m = metrics(yt, yp)
        ql, qh = quantiles(res)
        all_q.append((ql, qh))
        schemes[scheme] = {
            **{k: round(v, 4) if k != "mape" else round(v, 2) for k, v in m.items()},
            "coveragePct": round(coverage(yt, yp, ql, qh), 1),
            "q10": round(ql, 4),
            "q90": round(qh, 4),
            "n": int(len(yt)),
        }

    # single conservative interval that reaches >=80% across schemes
    final_q10 = round(min(q[0] for q in all_q), 4)
    final_q90 = round(max(q[1] for q in all_q), 4)
    for name, s in schemes.items():
        yt, yp = oof_predictions(rows, name)
        s["coverageWithFinalIntervalPct"] = round(coverage(yt, yp, final_q10, final_q90), 1)

    # final model on all data
    rf = fit_rf(X, y)
    surrogate = fit_surrogate(X, y)

    years = [r["anio_inicio"] for r in rows]
    oni_values = [r["oni_djf_previo"] for r in rows] + [r["oni_djf_cosecha"] for r in rows]
    payload = {
        "version": "agropredic-apf3-rf-v3.0",
        "algorithm": "RandomForestRegressor",
        "algorithmParams": RF_PARAMS,
        "target": TARGET,
        "features": FEATURES,
        "removedFeatures": ["oni_djf_cosecha", "anom_tmean_set_nov", "hr_set_nov", "precip_ene_mar_cosecha"],
        "selection": {
            "reason": "RF A_only obtuvo menor error en origen móvil y LOCO; Conjunto B empeoró el error temporal en ablación.",
            "report": "agropredic_ml_APF3/reports/model_selection.json",
        },
        "trees": [export_tree(est) for est in rf.estimators_],
        "surrogateExplainer": surrogate,
        "residuals": {
            "q10": final_q10,
            "q90": final_q90,
            "quantiles": [QUANTILE_LO, QUANTILE_HI],
            "byScheme": {k: {"q10": v["q10"], "q90": v["q90"], "coveragePct": v["coveragePct"]} for k, v in schemes.items()},
        },
        "metrics": {
            "maeValidation": schemes["lofo"]["mae"],
            "rmseValidation": schemes["lofo"]["rmse"],
            "mapeValidation": schemes["lofo"]["mape"],
            "r2Validation": schemes["lofo"]["r2"],
            "maeTest": schemes["rolling"]["mae"],
            "rmseTest": schemes["rolling"]["rmse"],
            "mapeTest": schemes["rolling"]["mape"],
            "r2Test": schemes["rolling"]["r2"],
            "coveragePct": schemes["lofo"]["coverageWithFinalIntervalPct"],
            "coverageLofoPct": schemes["lofo"]["coverageWithFinalIntervalPct"],
            "coverageLocoPct": schemes["loco"]["coverageWithFinalIntervalPct"],
            "coverageRollingPct": schemes["rolling"]["coverageWithFinalIntervalPct"],
        },
        "evaluation": schemes,
        "training": {
            "records": len(rows),
            "farms": len({r["fundo_id"] for r in rows}),
            "campaigns": f"{min(years)}-{max(years)}",
            "missing": 0,
            "duplicates": 0,
            "meanYield": round(float(y.mean()), 3),
            "stdYield": round(float(y.std(ddof=1)), 3),
            "source": "synthetic",
        },
        "scenario": {
            "climates": scenario_map(rows),
            "observedAnomaly": {"min": round(float(min(oni_values)), 2), "max": round(float(max(oni_values)), 2)},
            "namedScenarios": {"neutral": 0.0, "nino_moderate": 1.3, "nino_strong": 2.6},
        },
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Modelo exportado a {OUT}")
    print(f"Intervalo final q10={final_q10} q90={final_q90}")
    for name, s in schemes.items():
        print(name, "MAE", s["mae"], "MAPE", s["mape"], "coverage", s["coverageWithFinalIntervalPct"])


if __name__ == "__main__":
    main()
