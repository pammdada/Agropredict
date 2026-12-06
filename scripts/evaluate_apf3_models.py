import csv, json
from pathlib import Path
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

BASE = Path(__file__).resolve().parents[1]
DATASET = BASE / "agropredic_ml_APF3" / "data" / "processed" / "dataset_modelado.csv"
OUT = BASE / "agropredic_ml_APF3" / "reports" / "model_selection.json"

FEATURES_A = ["oni_djf_previo","anom_tmax_ene_mar","anom_tmean_abr_jun","precip_ene_mar_prev","rend_prev","rend_media_hist","n_campanas_previas","hectareas"]
FEATURES_AB = FEATURES_A + ["oni_djf_cosecha","anom_tmean_set_nov","hr_set_nov","precip_ene_mar_cosecha"]
TARGET = "rend_t_ha"

def load_rows():
    with DATASET.open(newline="", encoding="utf-8") as h:
        rows=[]
        for raw in csv.DictReader(h):
            row={"fundo_id":raw["fundo_id"],"anio_inicio":int(raw["anio_inicio"])}
            for n in FEATURES_AB+[TARGET]: row[n]=float(raw[n])
            rows.append(row)
    return rows

def Xy(rows, features):
    return np.array([[r[n] for n in features] for r in rows], float), np.array([r[TARGET] for r in rows], float)

def fit_predict(train, test, X,y, kind, alpha=10.0):
    Xtr,Xte,ytr=X[train],X[test],y[train]
    if kind=="ridge":
        sc=StandardScaler(); Xs=sc.fit_transform(Xtr); Xt=sc.transform(Xte)
        m=Ridge(alpha=alpha); m.fit(Xs,ytr); return m.predict(Xt)
    if kind=="rf":
        m=RandomForestRegressor(n_estimators=300,max_depth=4,min_samples_leaf=4,random_state=42,n_jobs=1)
        m.fit(Xtr,ytr); return m.predict(Xte)
    raise ValueError(kind)

def metrics(y_true,y_pred):
    err=y_true-y_pred
    return {"mae":float(np.mean(np.abs(err))),"rmse":float(np.sqrt(np.mean(err**2))),"mape":float(np.mean(np.abs(err/y_true))*100),"r2":float(1-np.sum(err**2)/np.sum((y_true-y_true.mean())**2)),"n":int(len(y_true))}

def interval(residuals,y_true,y_pred):
    q10,q90=(float(v) for v in np.quantile(residuals,[0.1,0.9]))
    cov=float(np.mean((y_true>=y_pred+q10)&(y_true<=y_pred+q90))*100)
    q05,q95=(float(v) for v in np.quantile(residuals,[0.05,0.95]))
    cov90=float(np.mean((y_true>=y_pred+q05)&(y_true<=y_pred+q95))*100)
    abs_res=np.abs(residuals)
    q80=float(np.quantile(abs_res,0.8)); cov_sym80=float(np.mean(np.abs(residuals)<=q80)*100)
    q83=float(np.quantile(abs_res,0.83)); cov_sym83=float(np.mean(np.abs(residuals)<=q83)*100)
    return {"q10":round(q10,4),"q90":round(q90,4),"coverage_q10q90_pct":round(cov,2),"q05":round(q05,4),"q95":round(q95,4),"coverage_q05q95_pct":round(cov90,2),"sym_q80":round(q80,4),"coverage_sym80_pct":round(cov_sym80,2),"sym_q83":round(q83,4),"coverage_sym83_pct":round(cov_sym83,2),"width_q10q90":round(q90-q10,4)}

def eval_scheme(rows, features, kind, alpha, scheme):
    X,y=Xy(rows,features)
    farms=np.array([r['fundo_id'] for r in rows]); years=np.array([r['anio_inicio'] for r in rows])
    preds=np.full_like(y,np.nan); folds=0; fold_maes=[]
    if scheme=='lofo':
        for farm in sorted(np.unique(farms)):
            test=farms==farm; train=~test
            p=fit_predict(train,test,X,y,kind,alpha); preds[test]=p; folds+=1
            fold_maes.append(float(np.mean(np.abs(y[test]-p))))
    elif scheme=='loco':
        for yr in sorted(np.unique(years)):
            test=years==yr; train=~test
            if test.sum()==0 or train.sum()<30: continue
            p=fit_predict(train,test,X,y,kind,alpha); preds[test]=p; folds+=1
            fold_maes.append(float(np.mean(np.abs(y[test]-p))))
    elif scheme=='rolling':
        uyears=sorted(np.unique(years))
        for i in range(len(uyears)-1):
            origin=uyears[i]; test_year=uyears[i+1]
            train=years<=origin; test=years==test_year
            if train.sum()<40 or test.sum()==0: continue
            p=fit_predict(train,test,X,y,kind,alpha); preds[test]=p; folds+=1
            fold_maes.append(float(np.mean(np.abs(y[test]-p))))
    mask=~np.isnan(preds)
    y_true,y_pred=y[mask],preds[mask]
    m=metrics(y_true,y_pred); m['coverage']=interval(y_true-y_pred,y_true,y_pred); m['folds']=folds
    m['fold_mae_mean']=round(float(np.mean(fold_maes)),4)
    m['fold_mae_std']=round(float(np.std(fold_maes)),4)
    return m

def main():
    rows=load_rows()
    report={'dataset':{'rows':len(rows),'farms':len({r["fundo_id"] for r in rows}),'campaigns':f"{min(r['anio_inicio'] for r in rows)}-{max(r['anio_inicio'] for r in rows)}"}, 'results':[]}
    combos=[]
    for fs_name, features in [('A+B',FEATURES_AB),('A_only',FEATURES_A)]:
        for alpha in [0.5,1,2,3,5,10,20]:
            combos.append((fs_name,features,'ridge',alpha))
        combos.append((fs_name,features,'rf',None))
    for fs_name,features,kind,alpha in combos:
        label=f'{kind}(alpha={alpha})' if kind=='ridge' else kind
        entry={'label':label,'kind':kind,'alpha':alpha,'features':fs_name,'n_features':len(features)}
        print('running', label, fs_name, flush=True)
        for scheme in ['lofo','loco','rolling']:
            entry[scheme]=eval_scheme(rows,features,kind,alpha,scheme)
        report['results'].append(entry)
    ranked=sorted(report['results'], key=lambda r:(r['rolling']['mae'],r['loco']['mae'],r['lofo']['mae']))
    report['ranking_rolling']=[{'label':r['label'],'features':r['features'],'rolling_mae':r['rolling']['mae'],'rolling_mape':r['rolling']['mape'],'rolling_cov':r['rolling']['coverage']['coverage_q10q90_pct'],'rolling_width':r['rolling']['coverage']['width_q10q90'],'loco_mae':r['loco']['mae'],'loco_cov':r['loco']['coverage']['coverage_q10q90_pct'],'lofo_mae':r['lofo']['mae'],'lofo_cov':r['lofo']['coverage']['coverage_q10q90_pct']} for r in ranked]
    OUT.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding='utf-8')
    print('TOP'); print(json.dumps(report['ranking_rolling'][:10],ensure_ascii=False,indent=2))

if __name__=='__main__': main()
