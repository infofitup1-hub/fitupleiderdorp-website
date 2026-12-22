# Fit Up Growth Engine V5 — fase 1
Doel: meer gekwalificeerde organische leads in Leiderdorp, met zichtbaarheid als middel.
Deze eerste release is een alleen-lezen uitbreiding naast AutoSEO V4; geen bestaande
website-, deployment-, AutoSEO V3- of V4-bestanden worden gewijzigd.

## Wat werkt
- Ontdek alle URLs in sitemap en geneste sitemapindexen (standaard maximaal 200 pagina’s,
  20 sitemapdocumenten), same-origin, timeouts, beperkte paralleliteit, geen OAuth.
- Hergebruik V4 HTML-inspectie: titels, meta descriptions, H1, canonicals, noindex,
  herhaalde tekst. Detecteer duplicaten over de volledige bezochte sitemapset.
- Controleer interne HTML-links, kapotte 404/410-doelen, redirects, ontoegankelijke doelen
  en mogelijk niet intern gelinkte sitemaproutes. Niet-gemeten zaken zijn expliciet onbekend.
- Houd 18 voorgestelde lokale commerciële zoektermen en doelpagina’s bij. Controleer
  paginastatus en, indien lokaal een bestaand V4-exportbestand is opgegeven, de exact
  gemeten zoekterm/pagina-prestaties. Een ontbrekende term in het exportbestand is
  geen bewijs van nul zoekvolume of slechte ranking.
- Prioriteer controleerbare bevindingen in een JSON-rapport plus een offline HTML-dashboard
  met filterbare actielijst en duidelijke datadekking.
- Geen externe betaalde providers, geen automatische contentpublicatie en geen wijzigingen
  aan Google Bedrijfsprofiel.

## Uitvoeren
Vanaf de repository-root met Node 22:

    node --test .github/autoseo-v5-growth.test.mjs .github/autoseo-v5-rank.test.mjs .github/autoseo-v5-market.test.mjs .github/autoseo-v5-planner.test.mjs .github/autoseo-v5-funnel.test.mjs
    node .github/autoseo-v5-growth.mjs

Rapport: artifacts/growth-v5/growth-report.json
Dashboard: artifacts/growth-v5/dashboard.html

Voor bestaande V4-data, alleen lokaal (privédataset, niet committen of publiceren):

    GROWTH_V4_INPUT=artifacts/autoseo-v4/intelligence-input.json node .github/autoseo-v5-growth.mjs

De bestaande V4-export is beperkt tot de geëxporteerde zoekterm/pagina-rijen. Gemiddelde
GSC-positie per pagina is geen lokale Maps-rank; deze gegevens blijven strikt gescheiden.
GA4-conversies zijn nog niet organisch gefilterd en worden in V5 daarom niet gepresenteerd.

Optioneel: GROWTH_MAX_PAGES=200 (max 500), GROWTH_MAX_LINKS=150 (max 500),
GROWTH_OUTPUT_DIR. Uitgangscode 2 betekent onvolledige crawl/ontoegankelijke pagina’s;
rapporten blijven beschikbaar. Uitgangscode 1 is een fatale uitvoeringsfout.

De nieuwe Actions-workflow draait alleen tests bij een relevante PR; de live audit is
handmatig na opname van de workflow op de default branch. Geen schrijfrechten, secrets
of automatische deploy. Het audit-artifact in deze publieke repository bevat uitsluitend
publieke webdata; geen GSC/GA4-export. Private rapporten lokaal bewaren.

## Beperkingen
Statische HTML, geen JavaScript-rendering, geen robots-regel-evaluatie, geen afbeeldingen-
audit, geen Google-indexinspectie, geen geolokaliseerde rankings, geen concurrentie-
of backlinkprovider. Niet gevonden in statische linkstructuur betekent alleen kandidaat
voor controle, geen bewezen orphan URL. P0/P1/P2 zijn triageheuristieken, geen voorspelling.
De doelpagina’s en termen zijn een eerste zakelijke hypothese, niet bewezen zoekvolume.

## Volgende bouwfasen
1. Verifieer live V4-uitvoeringen en meet GSC/GA4-nulmeting met organische kanaalfilter.
2. Voeg een toegestane rankbron toe (locatie, tijd, apparaat en bron per meting).
3. Koppel Google Bedrijfsprofiel met read-only toegang en lokale concurrentieonderzoek.
4. Houd trends bij in private opslag; verbind leads met bron en uiteindelijk lidmaatschap.
5. Voeg goedkeuringswachtrij voor verbeteringen toe; niets automatisch live publiceren.

Geen positie 1-garantie. Success meten op organische intakes, proeflessen en nieuwe leden.

## Lokale rankhistorie — importmodule
De rankmodule accepteert JSON met echte metingen van een gekozen, toegestane bron:
een lijst snapshots met `source`, `query`, `market`, `device`, `platform`
(google_maps / google_organic / other_search), `resultDepth`, `observedAt` (ISO timestamp)
en `points` (lijst van id, latitude, longitude, status en rank).
Status: ranked (1..resultDepth), not_found (rank null), unavailable (rank null).
Coördinaten en posities moeten uit echte metingen komen; geen demo als productiedata.

    node .github/autoseo-v5-rank.mjs /pad/naar/private-rankmetingen.json

Output: local-rank-history.json met top-1/top-3 dekking, datum, bron, gridpunten en
trend uitsluitend over gepaarde beschikbare punten uit vergelijkbare grids. Een nieuwe
bron, platform, apparaat, markt, meetdiepte of grid start een aparte tijdreeks.
Met `GROWTH_RANK_INPUT=/pad/naar/private-rankmetingen.json` in de normale V5 audit
worden deze metingen ook in het dashboard weergegeven. Bewaar privé-exports lokaal.
Zonder metingen blijven de rankings onbekend; er is nog geen automatische rankprovider.


## Concurrentie-intelligence (V5.2)
Optioneel: GROWTH_MARKET=1 node .github/autoseo-v5-growth.mjs.
De handmatige publieke workflow gebruikt deze optie. De module vergelijkt 16
onderwerpclusters (titels, meta descriptions en H1–H3) op Fit Up en een expliciete
steekproef van zes openbare pagina’s bij vier lokale aanbieders:
EasyActive Leiderdorp, Personal Motion, Sportcentrum van Houdt en Bokshuis.
Bron-URLs gecontroleerd via publieke webzoekresultaten op 22 december 2026;
zie COMPETITORS voor de exacte URLs. Bokshuis-homepage bevat meerdere locaties.
Geen volledige concurrentiecrawl, geen Google-scraping, geen betaalde API.
Per domein wordt robots.txt gecontroleerd, met conservatieve fallback; redirects
worden niet gevolgd, verzoeken zijn achtereenvolgend en begrensd. Onbereikbare
of uitgesloten pagina’s worden als onbekend gemeld. Geziene onderwerpen bewijzen
geen zoekvolume, zoekpositie, dienstverlening per vestiging of omzetpotentie.
Een inhoudelijke kans wordt alleen gemeld als Fit Up-crawldekking volledig is,
er geen vermelding op de gemeten velden is en minimaal één concurrent deze wel heeft.
Controleer aanbod, zoekintentie en bestaande content vóór een wijziging.
Het dashboard en JSON-rapport tonen bron-URLs, dekking en datum; geen publicatie.


## SEO-contentwerkvoorraad (V5.3)
Bij elke audit worden de 18 zoektermen gegroepeerd naar bestaande doelpagina
(één opdracht per URL). De planner combineert technische blokkers, exact
gemeten GSC-query/pagina-rijen, overlap met andere URLs en V5.2 metadata-gaps.
Een bestaande pagina met gemiddelde GSC-positie 4–15 en minimaal 20
vertoningen in een bekende meetperiode wordt een verbeterkandidaat; deze drempels
zijn interne heuristieken, geen Google-normen. CTR = clicks / impressions × 100.
Onbekende metingen zijn geen nulmetingen en concurrentiesignalen bewijzen geen
zoekvraag. Een onvolledige crawl blokkeert inhoudelijke adviezen; overlap is
een aparte controle. Geen aanmaak of publicatie van nieuwe pagina’s.
Het dashboard en content-briefs.md bevatten concrete reviewopdrachten,
aanbodvalidatie, CTA, kwaliteitschecks en meetadvies. Maximaal drie kandidaten
worden per run voorgesteld voor wekelijkse beoordeling; geen automatische
planning, voortgangsregistratie of publicatie. Alle opdrachten vereisen review.

Referenties (geraadpleegd 22-12-2026):
- Google Search Central, Helpful, reliable, people-first content:
  https://developers.google.com/search/docs/fundamentals/creating-helpful-content
- Google Search Console Help, What are impressions, position, and clicks:
  https://support.google.com/webmasters/answer/7042828


## Organische acquisitiecohorten (V5.4)
Optioneel, **alleen lokaal**: GROWTH_FUNNEL_INPUT=/pad/naar/private-cohorten.json
node .github/autoseo-v5-growth.mjs (op één regel).
Gebruik een JSON-object met version: 1 en cohorts: lijst van unieke records.
Verplichte velden per record: cohortStart, cohortEnd en observedThrough (YYYY-MM-DD),
channel (organic_search, google_business_profile, organic_social, referral, direct,
paid of unknown), source (korte broncode), attributionModel (korte methodecode),
leads, bookedIntakes, attendedIntakes, newMembers (niet-negatieve gehele aantallen
of null als onbekend). Dezelfde lead telt eenmaal in één first-acquisition kanaal.
Gebruik geneste stappen van de oorspronkelijke leadcohort, niet losse totalen per
kalendermaand: deze funnel geldt voor het pad lead → intake → bezoek → lid.
Lidmaatschappen buiten dit pad worden hier niet als conversie meegeteld. Nul alleen
als echt gemeten. Organisch totaal vereist expliciete waarnemingen voor alle drie
organische kanalen en alle betrokken aantallen. Geen extrapolatie.
Overlappende periodes, dubbele kanaalrecords, onvergelijkbare bron/methode/peildatum
en onlogische aantallen worden geweigerd. Lead-to-member = nieuwe leden / leads × 100.
Geen individuele klantgegevens, geen automatische koppeling met CRM of Virtuagym.
Bron en methode moeten vooraf gecontroleerd zijn; software kan de bron niet valideren.
Bewaar input én rapport met privédata uitsluitend lokaal; nooit als GitHub artifact.


## Automatische publieke audit (V5.5 workflow)
De workflow draait ook voor PRs uit dezelfde repository en, na opname op de
default branch, elke maandag om 05:15 UTC (06:15 CET / 07:15 CEST). De testjob
moet eerst slagen. Geen fork-PR crawls, geen tokens of privé-export, geen
schrijfrechten, geen publicatie van wijzigingen; parallelle runs op dezelfde
ref/event worden geannuleerd. Het publieke audit-artifact blijft 14 dagen
beschikbaar, ook bij onvolledige crawl. Dit artifact bevat alleen openbare
website-informatie; niet importeren van GSC/CRM in deze workflow.
Het online dashboard ondersteunt import van het JSON-artifact; automatische
overdracht naar het dashboard is nog niet ingericht. De website en bestaande
V4-workflows worden niet aangepast.


## V5.6: veilige herstelvoorstellen
De werkvoorraad krijgt een repair-plan.json. Herhaalde tekst blijft altijd een
review-signaal, niet een verwijderopdracht. Uit de nulmeting bleken vier
tekstsignalen nuttige pakket-, voorwaarden- of FAQ-herhalingen. In twee pagina’s
stond wel een inconsistente PT-periode: per maand versus vier weken.
De routine controleert de exacte tekst, controleert bevestigende ankers in de
huidige broncode, bewaart SHA-256 van de bron, en stelt alleen expliciet bekende
vervangingen voor. Brondrift, gewijzigde aantallen of ongeldige JSON-LD blokkeren
het voorstel. Links en eurobedragen blijven ongewijzigd. De source checker werkt
alleen voor de twee expliciet gecontroleerde HTML-paden; hij is geen universele
automatische reparatie-engine en mag niets live publiceren. De PR met de concrete
correctie staat los van deze tool (PR #70).
