/** Evidence-based edit brief generator; never creates or publishes pages. */
import { createHash } from 'node:crypto';
const normPath = p => String(p??'').replace(/\/index\.html$/,'/').replace(/\/+$/,'') || '/';
const cleanPath = p => typeof p==='string' && /^\/(?!\/)[a-z0-9/_-]*$/i.test(p);
const comparable = t => t.measurementStatus==='observed' && t.targetObservedPage &&
  Number.isInteger(t.targetObservedPage.impressions) && t.targetObservedPage.impressions>0 &&
  Number.isFinite(t.targetObservedPage.averagePosition) && t.targetObservedPage.averagePosition>=1;
const topicsFor={
  fitness:['fitness'],sportschool:['fitness'],gym:['fitness'],'24/7 fitness':['24/7 fitness'],
  'personal training':['personal training'],'personal trainer':['personal training'],
  'small group':['small group training'],groepslessen:['groepslessen'],boksen:['boksen'],
  kickboksen:['kickboksen'],judo:['judo'],jeugdsport:['jeugdsport'],hyrox:['hyrox'],
  krachttraining:['krachttraining'],voedingscoach:['voedingscoaching']
};
const factsFor={
  fitness:'Controleer actuele toegang, begeleiding, apparatuur en lidmaatschappen.',
  sportschool:'Controleer actuele faciliteiten, bereikbaarheid en toegang.',
  gym:'Controleer actuele faciliteiten en trainingsmogelijkheden.',
  '24/7 fitness':'Verifieer QR-toegang, toegangstijden en bemande uren afzonderlijk.',
  'personal training':'Verifieer trainerprofielen, intake, trainingsvorm en tarieven.',
  'personal trainer':'Verifieer trainerprofielen en individuele begeleiding.',
  'small group':'Verifieer groepsgrootte, beschikbare momenten en actuele voorwaarden.',
  groepslessen:'Verifieer lesaanbod, rooster, reserveringsregels en niveau.',
  boksen:'Verifieer technieklessen, niveaus, benodigdheden en beschikbaarheid.',
  kickboksen:'Verifieer doelgroep, leeftijden, lesvorm en startdatum.',
  judo:'Verifieer trainer, leeftijden, locatie en aanmelding.',
  jeugdsport:'Verifieer leeftijdsgroepen, lesrooster, veiligheid en actuele aanmelding.',
  hyrox:'Verifieer lesvorm, materiaal, niveau en eventuele officiële affiliatie; claim die niet zonder bewijs.',
  'vrouwen fitness':'Verifieer daadwerkelijk aanbod; claim geen exclusieve vrouwenruimte zonder bewijs.',
  'fitness 40+':'Verifieer doelgroepbegeleiding; vermijd medische of resultaatgaranties.',
  krachttraining:'Verifieer apparatuur, begeleiding en trainingsmogelijkheden.',
  voedingscoach:'Verifieer kwalificaties, methode en aanbod; vermijd gezondheidsbeloftes.',
  bedrijfsfitness:'Verifieer daadwerkelijk beschikbaar aanbod en voorwaarden.'
};
export function buildContentPlan({audit,baseline,market=null,actions=[]}){
  const groups=new Map();
  for(const t of baseline.targets){
    if(!cleanPath(t.targetPath))continue;
    const key=normPath(t.targetPath);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(t);
  }
  const plan=[];
  for(const [path,targets] of groups){
    const targetPath=targets[0].targetPath;
    const id='brief-'+createHash('sha256').update(path).digest('hex').slice(0,12);
    const page=audit.pages.find(p=>normPath(p.path)===path);
    const pageBlockers=actions.filter(a=>a.priority==='P0'&&(a.target===page?.url||normPath(a.target)===path));
    const mapping=targets.filter(t=>t.bestObservedPage?.path&&normPath(t.bestObservedPage.path)!==path);
    const observations=targets.filter(comparable).map(t=>{
      const r=t.targetObservedPage;
      const ctr=Number.isInteger(r.clicks)&&r.clicks>=0&&r.clicks<=r.impressions?r.clicks/r.impressions*100:null;
      return {query:t.query,path,impressions:r.impressions,clicks:ctr===null?null:r.clicks,ctrPercent:ctr===null?null:Number(ctr.toFixed(2)),averagePosition:r.averagePosition,period:baseline.period??null};
    });
    const near=observations.filter(o=>o.averagePosition>=4&&o.averagePosition<=15&&o.impressions>=20&&o.period?.startDate&&o.period?.endDate);
    const relevantTopics=new Set(targets.flatMap(t=>topicsFor[t.service]??[]));
    const gaps=(market?.rows??[]).filter(r=>r.status==='metadata_gap_candidate'&&relevantTopics.has(r.topic)).map(r=>({topic:r.topic,sources:r.competitors.flatMap(c=>c.hits.map(h=>({name:c.name,url:h.url,fields:h.fields,scopeNote:c.scopeNote??null})))})).filter(r=>r.sources.length);
    let status='research',priority='P3',reason='Nog geen gevalideerde kandidaat met voldoende bewijs; onderzoek zoekintentie en aanbod.';
    if(!audit.scope.complete||targets.some(t=>t.status==='target_not_verified'||t.status==='target_unavailable')){
      status='blocked';priority='P0';reason='Auditdekking of doelpagina niet betrouwbaar; herhaal technische audit.';
    }else if(targets.some(t=>t.status!=='target_present')||pageBlockers.length){
      status='blocked';priority='P1';reason='Verifieer doelpagina, indexeerbaarheid en bestaande alternatieven vóór een inhoudelijke wijziging. Niet automatisch een nieuwe pagina maken.';
    }else if(mapping.length){
      status='mapping_review';priority='P1';reason='Een andere pagina heeft meer gemeten vertoningen voor minimaal één zoekterm; controleer overlap voordat je inhoud aanpast.';
    }else if(near.length){
      status='edit_candidate';priority='P1';reason='Exacte zoekterm op doelpagina in GSC-export: gemiddelde positie 4–15 en minimaal 20 vertoningen in de opgegeven periode.';
    }else if(gaps.length){
      status='content_review';priority='P2';reason='Een concurrent noemt een relevant onderwerp in gemeten metadata/koppen; controleer eerst of Fit Up dit aanbiedt en of het inhoudelijk ontbreekt.';
    }
    const checks=[
      ...new Set(targets.map(t=>factsFor[t.service]??'Verifieer aanbod en beschikbare bedrijfsinformatie.')),
      'Beantwoord de werkelijke vraag van de lokale bezoeker; geen keyword stuffing, gekopieerde content of locatievarianten zonder eigen waarde.',
      'Controleer bestaande pagina’s en interne links; behoud een duidelijke primaire doelpagina.',
      'Gebruik alleen gecontroleerde prijzen, roosters, echte clubfoto’s en claims; voeg geen fictieve reviews of garanties toe.',
      'Kies een passende bestaande CTA en controleer de werkelijke bestemming en formulierwerking.',
      'Laat een mens de feitelijke juistheid, relevantie en wijzigingen goedkeuren vóór publicatie.'
    ];
    plan.push({id,path:targetPath,queries:targets.map(t=>t.query),services:targets.map(t=>t.service),priority,status,reason,
      evidence:{gsc:observations,nearWinQueries:near.map(o=>o.query),mapping:mapping.map(t=>({query:t.query,otherPath:t.bestObservedPage.path,impressions:t.bestObservedPage.impressions})),marketGaps:gaps,blockers:pageBlockers.map(a=>a.reason)},
      brief:{objective:'Verbeter één bestaande doelpagina voor geïnteresseerde bezoekers in Leiderdorp.',checks,
        proposedSections:['Heldere uitleg van het aanbod','Voor wie en hoe starten','Praktische vragen en voorwaarden','Relevante, bestaande vervolgstap'],
        approvalRequired:true,publication:'not_authorized',
        measurement:'Leg publicatiedatum vast; vergelijk gelijke GSC-perioden vóór en na wijziging. Rapporteer ook organische intakes indien beschikbaar; schrijf verschillen niet automatisch toe aan de wijziging.'}
    });
  }
  plan.sort((a,b)=>a.priority.localeCompare(b.priority)||b.evidence.nearWinQueries.length-a.evidence.nearWinQueries.length||a.path.localeCompare(b.path));
  return {version:1,policy:'Handmatige beoordeling; geen automatische publicatie. 20 vertoningen en posities 4–15 zijn interne triagedrempels, geen Google-normen. Geen prognoses.',items:plan,weeklyReview:plan.filter(x=>['mapping_review','edit_candidate','content_review'].includes(x.status)).slice(0,3).map(x=>x.id)};
}
const md=s=>String(s??'').replace(/[\r\n]+/g,' ').replace(/[<>]/g,c=>c==='<'?'&lt;':'&gt;');
export function renderContentBriefs(plan){
  return ['# Fit Up – SEO contentwerkvoorraad','',plan.policy,'',...plan.items.flatMap(x=>[
    '## '+md(x.path),'', '**'+x.priority+' · '+x.status+' · '+x.id+'**','',md(x.reason),
    '', 'Zoektermen: '+x.queries.map(md).join(', '),'',
    ...x.evidence.gsc.map(o=>'- GSC: '+md(o.query)+' | '+o.impressions+' vertoningen | gemiddelde positie '+o.averagePosition+' | CTR '+(o.ctrPercent===null?'onbekend':o.ctrPercent+'%')),
    ...x.evidence.mapping.map(o=>'- Andere gevonden doelpagina: '+md(o.otherPath)+' ('+md(o.query)+')'),
    ...x.evidence.marketGaps.flatMap(g=>g.sources.map(s=>'- Concurrentiesignaal: '+md(g.topic)+' — '+md(s.url)+(s.scopeNote?' ('+md(s.scopeNote)+')':''))),
    '',...x.brief.checks.map(c=>'- [ ] '+md(c)),'',
    'Meting: '+md(x.brief.measurement),'','Publicatie: niet geautoriseerd.',''
  ])].join('\n');
}
