import {tr} from '../lib/i18n';
import {useEffect,useState} from 'react';
import {BookOpen,RefreshCw,ShieldCheck} from 'lucide-react';
import {request} from '../lib/api';

type ModelInfo={
  id:string;version:string;name:string;family:string;type:string;
  implementation:string;inputs:string[];outputs:string[];
  qualityControl:string;limitations:string;approvalAuthority:string
};
type Catalog={catalogVersion:string;classification:string;clinicalUseAllowed:boolean;models:ModelInfo[]};
export default function ModelCatalog(){
  const [data,setData]=useState<Catalog|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  async function load(){
    setLoading(true);setError('');
    try{setData(await request<Catalog>('/public/model-catalog'));}
    catch(e){setData(null);setError(e instanceof Error?e.message:'Unable to load model catalog.');}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[]);
  return <section className="card panel model-catalog">
    <div className="panel-head"><div><div className="micro">{tr("MODEL MANAGEMENT / GOVERNANCE")}</div>
      <h2>{tr("DSS Model Catalog")}</h2>
      
    </div><button type="button" className="secondary" disabled={loading} onClick={()=>void load()}><RefreshCw size={15}/> {tr("Reload")}</button></div>
    {loading&&!data&&<p className="muted">{tr("Loading model metadata…")}</p>}
    {error&&<div role="alert" className="alert error">{tr(error)}</div>}
    {data&&<>
      <div className="catalog-banner"><ShieldCheck size={17}/><span><strong>{data.models.length} models / analytical components</strong> · Synthetic aggregate data · {data.clinicalUseAllowed?tr("Approved for clinical use"):tr("Not for clinical use")}</span></div>
      <div className="catalog-grid">{data.models.map(item=><article key={item.id} className="catalog-item">
        <div className="catalog-top"><span>{item.family}</span><small>v{item.version}</small></div>
        <h3>{item.name}</h3><div className="catalog-type">{item.type==='OPTIONAL_LLM'?tr("AI-assisted explanation"):item.type==='STATISTICAL_BASELINE'?tr("Baseline forecasting model"):tr("Deterministic model")}</div>
        <details className="method"><summary>{tr("Validation and limitations")}</summary><dl><dt>{tr("Validation")}</dt><dd>{item.qualityControl}</dd><dt>{tr("Limitations")}</dt><dd>{item.limitations}</dd></dl></details>
        <div className="catalog-source"><BookOpen size={13}/><code>{item.implementation}</code></div>
      </article>)}</div>
      
    </>}
  </section>;
}
