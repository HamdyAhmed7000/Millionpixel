import {useEffect,useState} from 'react';
import {downloadCsv} from './adminExports.js';
import './audience.css';

const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const number=(v,ar)=>Number(v||0).toLocaleString(ar?'ar-EG':'en-US');
const dateLabel=(d,ar)=>new Date(d+'T12:00:00Z').toLocaleDateString(ar?'ar-EG':'en-GB',{timeZone:'Africa/Cairo',month:'short',day:'numeric'});
function Trend({title,rows,field,ar}){
 const [point,setPoint]=useState(null),max=Math.max(1,...rows.map(r=>Number(r[field]))),w=480,h=130,pad=8;
 const coords=rows.map((r,i)=>[pad+i*(w-pad*2)/Math.max(1,rows.length-1),h-pad-Number(r[field])*(h-pad*2)/max]);
 const active=point===null?rows.length-1:Math.min(point,rows.length-1),r=rows[active];
 return <article className="aud-card aud-trend"><h3>{title}</h3><strong className="aud-total">{number(rows.reduce((s,x)=>s+Number(x[field]),0),ar)}</strong>
  <div className="aud-chart" onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();setPoint(Math.max(0,Math.min(rows.length-1,Math.round((e.clientX-b.left)/b.width*(rows.length-1)))));}} onPointerLeave={()=>setPoint(null)}>
   <svg viewBox={'0 0 '+w+' '+h} preserveAspectRatio="none" role="img" aria-label={title}>
    {[0,1,2,3].map(i=><line key={i} x1="0" x2={w} y1={pad+i*(h-pad*2)/3} y2={pad+i*(h-pad*2)/3} className="aud-gridline"/>)}
    <polyline points={coords.map(c=>c.join(',')).join(' ')} fill="none" className="aud-line" vectorEffect="non-scaling-stroke"/>
    {coords[active]&&<circle cx={coords[active][0]} cy={coords[active][1]} r="3.5" className="aud-dot"/>}
   </svg>
  </div>
  <div className="aud-chart-caption"><span>{rows[0]&&dateLabel(rows[0].day,ar)}</span><span>{r&&dateLabel(r.day,ar)} · {number(r?.[field],ar)}</span><span>{rows.at(-1)&&dateLabel(rows.at(-1).day,ar)}</span></div>
 </article>;
}
function Breakdown({title,subtitle,rows,field,label,ar}){
 const total=rows.reduce((s,r)=>s+Number(r[field]),0);
 return <article className="aud-card"><h3>{title}</h3><p className="aud-sub">{subtitle}</p>
  {rows.length&&total>0?rows.map((r,i)=>{const pct=Number(r[field])*100/total;return <div className="aud-break-row" key={i}><div><span>{label(r)}</span><strong>{pct.toLocaleString(ar?'ar-EG':'en-US',{maximumFractionDigits:1})}%</strong></div><div className="aud-track"><span style={{width:pct+'%'}}/></div></div>;}):<p className="aud-empty">{ar?'لا توجد بيانات للفترة.':'No data for this period.'}</p>}
 </article>;
}
export default function AdminTraffic({supabase,lang}){
 const ar=lang==='ar',[day,setDay]=useState(today),[days,setDays]=useState(28),[data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let live=true;setLoading(true);setError('');setData(null);
  supabase.rpc('admin_audience',{p_day:day,p_days:days}).then(({data,error})=>{if(!live)return;if(error)setError(ar?'تعذّر تحميل إحصاءات الجمهور.':'Could not load audience analytics.');else setData(data);setLoading(false);}).catch(()=>{if(live){setError(ar?'تعذّر الاتصال.':'Connection failed.');setLoading(false);}});return()=>{live=false;};
 },[supabase,day,days,refresh,ar]);
 useEffect(()=>{const t=setInterval(()=>{if(!document.hidden)setRefresh(x=>x+1);},60000);return()=>clearInterval(t);},[]);
 const labels=ar?{desktop:'كمبيوتر',mobile:'هاتف',tablet:'جهاز لوحي',unknown:'غير معروف',member:'مسجّل الدخول',guest:'زائر',ar:'العربية',en:'الإنجليزية',search:'محركات البحث',social:'التواصل الاجتماعي',direct:'مباشر / بلا إحالة',referral:'مواقع أخرى',first_seen:'ظهر أول مرة خلال الفترة',returning:'ظهر قبل الفترة'}:
 {desktop:'Desktop',mobile:'Mobile',tablet:'Tablet',unknown:'Unknown',member:'Signed in',guest:'Guest',ar:'Arabic',en:'English',search:'Search engines',social:'Social media',direct:'Direct / no referrer',referral:'Other websites',first_seen:'First seen in period',returning:'Seen before period'};
 const exportData=()=>{if(!data)return;downloadCsv('celltalk-audience-'+data.from+'-'+data.to+'.csv',[
  ['Day','Views','Estimated browser visitors','Registrations'],...data.daily.map(r=>[r.day,r.views,r.visitors,r.registrations]),[],
  ['Device','Browser-days'],...data.devices.map(r=>[r.device,r.visitors]),[],['Source','Views'],...data.sources.map(r=>[r.source,r.views]),[],
  ['Page','Views','Browser-days'],...data.pages.map(r=>[r.path,r.views,r.browser_days]),[],['Hour (Cairo)','Views'],...data.hours.map(r=>[r.hour,r.views])
 ]);};
 const sum=k=>data?.daily.reduce((s,r)=>s+Number(r[k]),0)||0,maxHour=Math.max(1,...(data?.hours||[]).map(r=>Number(r.views)));
 return <section className="audience-panel"><header className="aud-header"><div><h2>{ar?'تحليلات الجمهور والزيارات':'Audience & traffic analytics'}</h2><p>{ar?'نظرة على المشاهدات وسلوك الجمهور داخل CellTalk.':'Explore views and audience activity across CellTalk.'}</p></div>
  <div className="aud-controls"><label>{ar?'تاريخ النهاية':'End date'}<input type="date" value={day} max={today()} onChange={e=>{if(e.target.value)setDay(e.target.value);}}/></label>
  <div className="aud-period" aria-label={ar?'الفترة':'Period'}>{[7,28,90].map(d=><button key={d} aria-pressed={days===d} onClick={()=>setDays(d)}>{number(d,ar)} {ar?'يوم':'days'}</button>)}</div>
  <button disabled={loading} onClick={()=>setRefresh(x=>x+1)}>↻ {ar?'تحديث':'Refresh'}</button><button disabled={!data} onClick={exportData}>{ar?'تصدير CSV':'Export CSV'}</button></div></header>
  {loading&&<p role="status">{ar?'جاري التحميل…':'Loading…'}</p>}{error&&<p role="alert">{error}</p>}
  {data&&<><div className="aud-kpis">{[[ar?'نشط خلال آخر ٥ دقائق':'Active in last 5 minutes',data.online],[ar?'التسجيلات الجديدة':'New accounts',sum('registrations')],[ar?'أيام المتصفحات المقدّرة':'Estimated browser-days',sum('visitors')],[ar?'المشاهدات':'Page views',sum('views')]].map(([l,v])=><article className="aud-card" key={l}><span>{l}</span><strong>{number(v,ar)}</strong></article>)}</div>
   <div className="aud-trends"><Trend title={ar?'مشاهدات الصفحات يوميًا':'Daily page views'} rows={data.daily} field="views" ar={ar}/><Trend title={ar?'الزوار التقريبيون يوميًا':'Estimated daily visitors'} rows={data.daily} field="visitors" ar={ar}/></div>
   <h3 className="aud-section-title">{ar?'سلوك الجمهور':'Audience breakdowns'}</h3>
   <div className="aud-grid">
    <Breakdown title={ar?'نوع الجهاز':'Device type'} subtitle={ar?'أيام المتصفحات':'Browser-days'} rows={data.devices} field="visitors" label={r=>labels[r.device]||r.device} ar={ar}/>
    <Breakdown title={ar?'حالة تسجيل الدخول':'Sign-in status'} subtitle={ar?'أيام المتصفحات':'Browser-days'} rows={data.members} field="visitors" label={r=>labels[r.member_state]||r.member_state} ar={ar}/>
    <Breakdown title={ar?'لغة الصفحة':'Page language'} subtitle={ar?'المشاهدات':'Page views'} rows={data.languages} field="views" label={r=>labels[r.lang]||r.lang} ar={ar}/>
    <Breakdown title={ar?'مصادر الزيارات':'Traffic sources'} subtitle={ar?'المشاهدات':'Page views'} rows={data.sources} field="views" label={r=>labels[r.source]||r.source} ar={ar}/>
    <Breakdown title={ar?'عودة الأعضاء المسجلين':'Returning signed-in members'} subtitle={ar?'من بداية تفعيل التتبع الجديد':'Since new tracking began'} rows={data.cohorts} field="members" label={r=>labels[r.cohort]||r.cohort} ar={ar}/>
    <article className="aud-card"><h3>{ar?'ساعات النشاط':'Activity by hour'}</h3><p className="aud-sub">{ar?'مشاهدات بتوقيت القاهرة':'Views in Cairo time'}</p>
     {data.hours.length?<div className="aud-hours">{Array.from({length:24},(_,h)=>{const v=Number(data.hours.find(x=>Number(x.hour)===h)?.views||0);return <div key={h} title={h+':00 · '+number(v,ar)}><span style={{height:Math.max(2,v/maxHour*100)+'%'}}/></div>;})}</div>:<p className="aud-empty">{ar?'لا توجد بيانات ساعات بعد.':'No hourly data yet.'}</p>}
     {!!data.hours.length&&<div className="aud-chart-caption"><span>00:00</span><span>12:00</span><span>23:00</span></div>}</article>
   </div>
   <h3 className="aud-section-title">{ar?'الصفحات الأكثر زيارة':'Top pages'}</h3>
   <div className="aud-table"><table><thead><tr><th>{ar?'الصفحة':'Page'}</th><th>{ar?'المشاهدات':'Views'}</th><th>{ar?'أيام المتصفحات':'Browser-days'}</th></tr></thead>
    <tbody>{data.pages.map(p=><tr key={p.path}><td><a href={p.path} target="_blank" rel="noopener noreferrer"><bdi>{p.path}</bdi></a></td><td>{number(p.views,ar)}</td><td>{number(p.browser_days,ar)}</td></tr>)}</tbody></table>{!data.pages.length&&<p>{ar?'لا توجد زيارات.':'No visits.'}</p>}</div>
   <p className="community-hint">{ar?'الزوار تقدير للمتصفحات يوميًا وقد يتكرر المتصفح بين الأيام. تفاصيل الجهاز وحالة الدخول والساعات والعودة تبدأ بعد تفعيل التتبع الجديد؛ البيانات الأقدم قد تظهر غير معروفة. العودة تخص الحسابات المسجلة فقط. لا نخزن عنوان IP أو نص المتصفح في هذه الإحصاءات.':'Visitors estimate browsers per day and may repeat across days. Device, sign-in, hourly and return metrics begin with the new tracker; older visits may be unknown. Return cohorts cover signed-in accounts only. These reports store no IP address or raw user agent.'}</p>
  </>}
 </section>;
}
