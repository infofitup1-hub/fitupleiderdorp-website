/** Aggregated, private acquisition cohorts. No personal data or attribution inference. */
const CHANNELS=new Set(['organic_search','google_business_profile','organic_social','referral','direct','paid','unknown']);
const keys=['leads','bookedIntakes','attendedIntakes','newMembers'];
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const pct=(n,d)=>n===null||d===null||d===0?null:Number((100*n/d).toFixed(2));
const add=(rows,key)=>!rows.length||rows.some(r=>r[key]===null)?null:rows.reduce((s,r)=>s+r[key],0);
const required=['cohortStart','cohortEnd','observedThrough','channel','source','attributionModel',...keys];
const allowed=new Set(required);
const labelOk=s=>typeof s==='string'&&/^[a-zA-Z0-9 _.-]{1,100}$/.test(s);
export function acquisitionFunnel(input){
  if(!input||Object.keys(input).some(k=>!['version','cohorts'].includes(k))||input.version!==1||!Array.isArray(input.cohorts)||input.cohorts.length>1000)throw Error('invalid_funnel_schema');
  const rows=[],seen=new Set(),periods=new Map();
  for(const raw of input.cohorts){
    if(!raw||Object.keys(raw).some(k=>!allowed.has(k))||required.some(k=>!Object.hasOwn(raw,k)))throw Error('only_aggregated_fields_allowed');
    const {cohortStart,cohortEnd,observedThrough,channel,source,attributionModel}=raw;
    if(![cohortStart,cohortEnd,observedThrough].every(dateOk)||cohortStart>cohortEnd||observedThrough<cohortEnd)throw Error('invalid_cohort_dates');
    if(!CHANNELS.has(channel)||!labelOk(source)||!labelOk(attributionModel))throw Error('invalid_attribution');
    for(const k of keys)if(raw[k]!==null&&(!Number.isSafeInteger(raw[k])||raw[k]<0||raw[k]>1e9))throw Error('invalid_count');
    // Nested stages for a single cohort, not same-month event counts. Unknown stages
    // are not zero and any two known counts must remain monotone.
    for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++)
      if(raw[keys[i]]!==null&&raw[keys[j]]!==null&&raw[keys[j]]>raw[keys[i]])throw Error('non_nested_funnel');
    const key=[cohortStart,cohortEnd,channel].join('|');
    if(seen.has(key))throw Error('duplicate_channel_cohort');seen.add(key);
    const pkey=[cohortStart,cohortEnd].join('|');
    if(!periods.has(pkey))periods.set(pkey,{cohortStart,cohortEnd,observedThrough,source,attributionModel,rows:[]});
    const p=periods.get(pkey);
    if(p.observedThrough!==observedThrough||p.source!==source||p.attributionModel!==attributionModel)throw Error('incomparable_channel_cohorts');
    const r={...raw,rates:{leadToBooked:pct(raw.bookedIntakes,raw.leads),bookedToAttended:pct(raw.attendedIntakes,raw.bookedIntakes),leadToMember:pct(raw.newMembers,raw.leads)}};
    rows.push(r);p.rows.push(r);
  }
  const snapshots=[...periods.values()].sort((a,b)=>a.cohortStart.localeCompare(b.cohortStart));
  for(let i=1;i<snapshots.length;i++)if(snapshots[i].cohortStart<=snapshots[i-1].cohortEnd)throw Error('overlapping_cohort_periods');
  const grouped=snapshots.map(p=>{
    const organic=['organic_search','google_business_profile','organic_social'].map(c=>p.rows.find(r=>r.channel===c));
    const missing=['organic_search','google_business_profile','organic_social'].filter((_,i)=>!organic[i]);
    const coverageComplete=missing.length===0;
    const totals=Object.fromEntries(keys.map(k=>[k,coverageComplete?add(organic,k):null]));
    return {cohortStart:p.cohortStart,cohortEnd:p.cohortEnd,observedThrough:p.observedThrough,source:p.source,attributionModel:p.attributionModel,
      organic:{...totals,missingChannels:missing,leadToMember:pct(totals.newMembers,totals.leads)},channels:p.rows.map(r=>r.channel).sort()};
  });
  return {version:1,scope:'Deduplicated first-acquisition lead cohorts; nested funnel stages as of observedThrough. Only explicitly attributed organic search, Google Business Profile and organic social are combined. No inferred attribution.',rows,periods:grouped};
}
