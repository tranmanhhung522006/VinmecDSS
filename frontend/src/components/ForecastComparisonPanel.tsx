import {tr} from '../lib/i18n';
import {useState,type FormEvent} from 'react';
import {BarChart3,CalendarDays,ShieldAlert} from 'lucide-react';
import {request} from '../lib/api';

type Model='WEEKDAY_MEAN_4'|'TRAILING_MEAN_7'|'EXP_SMOOTHING_035';
type Score={model:Model;sampleCount:number;mae:number;rmse:number;mape:number|null;bias:number;absoluteErrorP90:number};
type ForecastComparison={evaluatedDays:number;trainingDays:number;preferredModel:Model;models:Score[];
  prediction:{targetDay:string;predictedVisits:number;intervalLow:number;intervalHigh:number;intervalLabel:string;model:Model};
  warnings:string[];synthetic:true};
const labels:Record<Model,string>={
  WEEKDAY_MEAN_4:'Weekday Mean (4)',
  TRAILING_MEAN_7:'Moving Average (7)',
  EXP_SMOOTHING_035:'Simple Exponential Smoothing (α = 0.35)'
};
const fmt=(n:number)=>new Intl.NumberFormat('en-GB',{maximumFractionDigits:1}).format(n);
export default function ForecastComparisonPanel(){
  const [date,setDate]=useState(()=>{
    const next=new Date();next.setDate(next.getDate()+1);
    return new Date(next.getTime()-next.getTimezoneOffset()*60000).toISOString().slice(0,10);
  });
  const [result,setResult]=useState<ForecastComparison|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  async function evaluate(event:FormEvent){
    event.preventDefault();setLoading(true);setError('');setResult(null);
    try{setResult(await request<ForecastComparison>('/public/forecast-comparison','POST',{targetDay:date}));}
    catch(e){setError(e instanceof Error?e.message:'Unable to compare models');}
    finally{setLoading(false);}
  }
  return <section className="card panel forecast-comparison" aria-label={tr("Forecast Model Comparison")}>
    <div className="panel-head"><div><div className="micro">{tr("FORECAST MODEL EVALUATION")}</div><h2>{tr("Forecast Method Comparison")}</h2>
      <p className="muted">{tr("Rolling Backtesting · MAE / RMSE / MAPE / Bias")}</p></div><BarChart3 size={21} className="muted"/></div>
    <form className="forecast-compare-form" onSubmit={evaluate}>
      <label className="field">{tr("Forecast date")}<input required type="date" value={date} onChange={e=>{setDate(e.target.value);setResult(null)}}/></label>
      <button className="primary" type="submit" disabled={loading}>{loading?tr("Comparing…"):tr("Compare models")} <CalendarDays size={15}/></button>
    </form>
    {error&&<p className="lab-error" role="alert">{tr(error)}</p>}
    {result&&<>
      <div className="forecast-compare-highlight"><div><span>{tr("Model selected by MAE")}</span><strong>{tr(labels[result.preferredModel])}</strong></div>
        <div><span>{tr("Forecast demand")}</span><strong>{fmt(result.prediction.predictedVisits)} {tr("visits")}</strong></div>
        <div><span>{tr("Illustrative historical error envelope")}</span><strong>{fmt(result.prediction.intervalLow)}–{fmt(result.prediction.intervalHigh)} {tr("visits")}</strong></div></div>
      <div className="table-wrap"><table><thead><tr><th>{tr("Model")}</th><th>MAE</th><th>RMSE</th><th>MAPE</th><th>{tr("Bias")}</th><th>{tr("Assessment")}</th></tr></thead>
        <tbody>{result.models.map(m=><tr key={m.model}><td><strong>{tr(labels[m.model])}</strong></td><td>{fmt(m.mae)}</td><td>{fmt(m.rmse)}</td><td>{m.mape===null?'N/A':fmt(m.mape)+'%'}</td><td>{fmt(m.bias)}</td>
          <td>{m.model===result.preferredModel?<strong>{tr("Selected")}</strong>:tr("Reference")}</td></tr>)}</tbody></table></div>
      <p className="lab-caption">Training data: {result.trainingDays} days; backtest days: {result.evaluatedDays}. The envelope is not a calibrated prediction interval.</p>
      <details className="method"><summary>{tr("Model limitations")}</summary><div className="lab-robust-notes">{result.warnings.map(w=><p key={w}><ShieldAlert size={14}/>{w}</p>)}</div></details>
    </>}
  </section>;
}
