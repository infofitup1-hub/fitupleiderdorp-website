# CLAUDE.md — Fit Up Leiderdorp (productiesite)

Bestaande productiesite. Geen redesign vanaf nul: SEO, routes, content, formulieren, tracking en conversieflow blijven behouden. Niets live deployen zonder expliciet akkoord. Grote visuele wijzigingen incrementeel met checkpoint, niet in één keer over veel pagina's.

## Vaste designrichting (geldt voor ALLE pagina's)

Premium boutique fitness: krachtig maar rustig, echte FitUP-fotografie, cinematic waar passend, asymmetrische/editorial composities waar logisch, minder generieke grids/cards, geen AI-template-uitstraling. Mobiel heeft dezelfde premium kwaliteit als desktop.

### Kleurtokens (doel-waarden)
| Token | Waarde |
|---|---|
| Primary black | `#080A09` |
| Soft black | `#101311` |
| Graphite | `#191D1A` |
| Warm white | `#F4F5F1` |
| Secondary text (donker) | `#A7ADA8` |
| Dark text | `#121512` |
| Muted text (licht vlak) | `#606660` |
| FitUP lime | `#B7F229` |
| Lime hover | `#9EDB20` |

### Achtergronden
- Donkere vlakken: egaal zwart/off-black uit bovenstaande tokens. Geen prints, patronen, grain, decoratieve textures of willekeurige zwarttinten.
- Lichte secties: warm white (`#F4F5F1`) in plaats van hard wit waar passend.

### Lime
Alleen als gecontroleerd accent: CTA's, highlights, kleine lijnen, cijfers, badges, actieve states. Nooit dominante paginakleur, geen grote lime vlakken.

### Typografie
Krachtige editorial hiërarchie, consistente H1/H2/H3/body-stijlen. Body en informatieve tekst minimaal 16px. Geen kleine-lettertjeslook.

### Buttons (max. twee hoofdvarianten sitebreed)
1. Primary: lime + donkere tekst (hover `#9EDB20`).
2. Secondary: transparant/donker + witte tekst + subtiele border.

### Borders / radii
- Donkere border: `rgba(255,255,255,0.10)`; lichte border: `rgba(0,0,0,0.08)`.
- Consistente radii, geen overdreven SaaS/rounded-card look.

## Technische context
- Statische HTML op Netlify. Pagina-CSS grotendeels inline per pagina; gedeeld: `assets/css/seo.css` (landingspagina's, bevat het `:root`-designsysteem), `assets/css/conversion-layer.css`, `assets/css/style.css` (klein). Homepage `index.html` heeft een eigen inline `:root`.
- Fonts: Barlow Condensed (koppen), DM Sans (body).
- Nieuwe tokens/wijzigingen eerst centraal (seo.css `:root` + homepage `:root`), daarna pagina's laten verwijzen naar tokens in plaats van hardcoded hex.

## Implementatiestatus designsysteem (Fase 1, sep 2026)
- Tokens staan als `--color-*`, `--border-*`, `--radius-*` in `index.html` `:root` en in `assets/css/seo.css` (onderaan, blok "DESIGN SYSTEM v2"). Afgeleide tokens buiten de vaste set: `--color-white-warm-alt: #ECEEE8` (afwisselende lichte sectie, zodat kaarten in warm white zichtbaar blijven), `--color-lime-ink: #4a5900` (leesbare limetint voor tekst op licht), `--border-dark-strong: rgba(255,255,255,.24)` (secundaire buttons), `--radius-btn: 6px`, `--radius-card: 10px`.
- Homepage: volledig omgezet (legacy variabelen zijn aliassen naar de tokens).
- `seo.css` is gedeeld door ~33 pagina's. Het v2-blok werkt alleen op `<body class="ds2">`; alleen `/personal-training-leiderdorp/` heeft die class. Sitebrede uitrol = class op alle pagina's + `.ds2`-prefixen opruimen.
- Bewust behouden: WhatsApp-groen (#25D366), semantisch groen/rood van check/kruis-icoontjes, `#d92d20` foutrood.
- Fase 2: `conversion-layer.css` (widget staat uit: `enabled:false`) en `style.css` omgezet naar tokens met fallbacks.
- Gemigreerd (class `ds2` op body): `/personal-training-leiderdorp/`, `/small-group-personal-training-leiderdorp/`, `/nieuws/` (via seo.css v2-blok), `/tarieven/` en `/trainingsaanbod/groepslessen/` (eigen inline CSS: tokens in `:root` + blok "DS2 harmonisatie" onderaan de laatste `<style>`).
- Tarieven: alle kaarten `.tc` met `<details open>`; de "Meer informatie"-summary is verborgen zodat alle kenmerken standaard zichtbaar zijn.
- Pagina's met eigen CSS migreren = `:root` legacy-variabelen aliassen naar tokens + regex-mapping van oude kleuren/radii + harmonisatieblok (buttons, nav, footer, 16px-tekst).
- Lokaal 404 op `/.netlify/functions/schedule` is normaal (statische dev-server draait geen Netlify Functions).
- Fase 3: 8 pure-seo.css pagina's op `ds2` (sportschool, fitnessclub, fitness-40-plus, vrouwen-fitness, hyrox-training, afvallen, personal-trainer, fitness-voor-beginners). Alle ds2-pagina's laden `seo.css?v=20260927`; bij elke seo.css-wijziging één nieuwe versie voor alle ds2-pagina's tegelijk.
- Inline `style=""`-attributen op pagina's (promokaart 'Lees ook', Google-regel, lokale alinea) zijn per pagina naar tokens/16px gezet.
- Fase 4A: 6 pure seo.css-pagina's op `ds2` (spiermassa, krachttraining, PT Leiden/Oegstgeest/Voorschoten, voedingscoach). Bewust overgeslagen: personal-trainer-alphen-aan-den-rijn, sportschool-zoeterwoude, beste-personal-trainer-leiderdorp (50-65 inline design-styles, o.a. lime vlakken en eigen buttons) plus alle pagina's met eigen `<style>`.
- Fase 4B: 6 artikelpagina's (afvallen-na-40, afvallen-tijdens-overgang, hyrox-voorbereiding-schema, kosten-personal-trainer, krachttraining-vrouwen-40-plus, spieropbouw-na-40) op `ds2`. Inline design-styles vervangen door `.art-*`-klassen in de lokale `<style>` (tokens); lichte artikelbody, donkere hero/kaarten, geen lime vlakken. Ontbrekende Google Fonts-link toegevoegd (deze pagina's renderden in Arial) en nav krijgt een vaste donkere achtergrond (geen scroll-script op deze pagina's).
- Fase 4C: personal-trainer-alphen-aan-den-rijn, sportschool-zoeterwoude en beste-personal-trainer-leiderdorp op `ds2`: inline design-styles (68-79 per pagina) naar `.art-*`-klassen in een lokale `<style>` (tokens); donkere pagina (body zwart), lime banen vervangen door graphite/soft-black, kaartgrid met 14px gap en 10px radius, Google Fonts-link toegevoegd.
- Fase 4D: bedankt, intake/bedankt, bedrijfsfitness en veteranenkorting op `ds2` (lokale `<style>` naar tokens/16px). bedankt en intake/bedankt waren onleesbaar (witte achtergrond met lichte tekst) en zijn nu donker (`.thank-wrap` zwart). Let op: `fiscfree`-logo op bedrijfsfitness is wit en dus laag zichtbaar op de lichte kaart (bestaand assetprobleem, niet aangepast).
- Fase 4E: /trainingsadvies/ op `ds2` (was ongecommit/ongelinkt; nu in de repo). Scripts en formulier ongewijzigd; door JS gegenereerde inline stijlen (knoppen 12-13px, `strong` #fff) worden via `!important` CSS-overrides op `.ds2 .calc-result`/`.advies-mail` geharmoniseerd.
- Fase 4F: /calorie-calculator/ op `ds2` (styling only; berekening en script ongewijzigd). Lime kcal-vlak vervangen door graphite kaart met lime getal; macrokleuren oranje (#ff8c2e) en blauw (#2ec4ff) bewust behouden als datavisualisatie.
- Fase 4G: /intake/ (5-stappen Netlify-formulier, noindex) op `ds2`; alleen CSS. Formulier, hidden fields, action (/intake/bedankt/), scripts en tracking byte-identiek. Inputs/keuzekaarten 16px en 48px hoog.
- Fase 4H: /gratis-intake/ op `ds2` (geen `<form>`: Virtuagym-widget, WhatsApp/mail/bel-kanalen). Scripts, tracking (fbq Lead), links en widget-tag identiek. WhatsApp-groen (#25D366) bewust behouden. Alle seo.css-pagina's staan hiermee op ds2.
- Fase 5A: /over-fit-up/ en /privacybeleid/ (eigen CSS) op `ds2`: legacy-variabelen naar tokens, oude lime/zwart weg, 16px-tekst, 10px kaarten. Over-fit-up: teamkaarten op mobiel horizontaal (foto links), footer-tekst was donker-op-donker en is licht gemaakt. Privacybeleid bewust rustig gehouden (alleen kleur/typografie/spacing).
- Fase 5B: /trainingsaanbod/, personal-training, sgpt-small-group-personal-training en 24-7-fitness (eigen CSS) op `ds2`: :root naar tokens, oude lime/zwart weg, 16px-informatietekst, 10px kaarten. Grote lime vlakken (12-weken-band, uitgelichte tarief-kaart `.tarief-card.hot`) zijn graphite met lime rand/knop; footer-tekst licht gemaakt. `/trainingsaanbod/small-group-pt/` is alleen een redirect (meta refresh + JS + 301 in _redirects) en is ongewijzigd.
- Fase 5C: /online-coaching/ (eigen CSS, echt formulier) op `ds2`: tokens, 16px-tekst, inputs 16px/48px, formulier/scripts/tracking byte-identiek. Homepage gecontroleerd: alleen radii (`.wa-float` pill en `.lite`-foto) en kleine tekst (accordion 16px, verlopen wa-notice 14px) gelijkgetrokken; overige `#000`/`#fff` zijn mask-image en WhatsApp-merkknop. /contact/ is redirect (meta refresh + 301 naar /gratis-intake/), ongewijzigd. Alle echte pagina's zijn nu gemigreerd.
- Final QA (sep 2026): alle content-/toolpagina's op ds2 of tokens. `ds2` bewust BEHOUDEN in seo.css: `_seo_engine.js` en `.github/autoblog.js` (AutoSEO-workflow, wekelijks) genereren nog pagina's met `<body>` zonder ds2 en oude kleuren; pas na aanpassing van de generators kan de legacy-laag (seo.css regels 1-265) en het `.ds2`-prefix weg. `ad-landing.html` (noindex advertentiepagina) en `/404.html` waren niet gemigreerd: 404 is opgeschoond, ad-landing staat nog op oude kleuren (apart traject). Opgeschoond: ongebruikte `.try-*`, `.photo-placeholder`, zwart-gradients in online-coaching/personal-training.
- Ad-landing: /ad-landing.html (noindex advertentiepagina met Make-webhook-formulier) op tokens/ds2-klasse: alleen CSS en inline stijlen; formulier, scripts, Meta Pixel (PageView, InitiateCheckout, Lead met eventID) en webhook byte-identiek. Voor/na-balken graphite i.p.v. lime; JS-foutmelding `#form-error` via CSS-override leesbaar (rood 16px).
- Generator-alignment (sep 2026): `.github/autoblog.js` (weekblog, template: body `ds2`, fonts + seo.css?v=20260927, `BLOG_CSS`-tokenblok met `.art-*`/`.blog-*`, geen inline lime/zwart) en `_seo_engine.js` (`<body class="ds2">`, seo.css?v=20260927) genereren nu direct in het huidige designsysteem. `.github/autoseo.js` genereert geen sitepagina's (alleen e-mailrapport via Brevo + title-fixes); niet aangepast. `_seo_engine.js` is een tijdelijke build-engine (PAYN wordt extern gedefinieerd, niet in de workflow gebruikt). Nog niet gedaan: legacy-laag in seo.css (regels 1-265) en `.ds2`-prefix verwijderen; kan pas na een Netlify-preview-check.

## Tekstbeleid (AutoSEO / GEO)
Eigenaar wil zo min mogelijk tekst, zakelijk en zonder marketingtaal. AutoSEO of een AI-sessie voegt alleen tekst toe als het onderwerp nog niet op de pagina staat (titel, H1, hero, bestaande secties) én het aantoonbaar helpt voor SEO of GEO. Controleer altijd eerst met `isRedundantAddition(html, tekst)` uit `.github/autoseo-v4-technical.mjs` (`redundant: true` = niet toevoegen); de technische scan meldt bestaande dubbele tekst als `redundant_text`: dan liever verwijderen dan aanvullen. Geen losse "wat is Fit Up"-blokken naast een hero die hetzelfde zegt. Lange productinfo hoort achter "Klik hier voor meer info".

## Opruiming seo.css (dec 2026)
`assets/css/seo.css`: het `.ds2`-prefix is verwijderd en de legacy-variabelen in `:root` verwijzen nu direct naar de `--color-*`/`--radius-*` tokens (het aparte `.ds2 {}`-variabelenblok is weg). Alle seo.css-pagina's laden `seo.css?v=20261219`; bij elke wijziging één nieuwe versie voor alle pagina's. De `class="ds2"` op `<body>` blijft staan, want lokale paginastijlen gebruiken die nog. Visuele regressietest (39 pagina's x 2 breedtes, pixel-diff voor/na): enige verschil is dat de primaire CTA-knop in `.cta-block` nu donkere tekst heeft (was wit op lime) conform de knopregel. De legacy-regels (regels 1-265) zijn bewust niet verwijderd: ze worden deels nog gebruikt en zijn niet individueel geverifieerd.

## 1-op-4 voorop (dec 2026)
- Small group personal training (1-op-4) is de uitgelichte keuze, 1-op-1 staat ernaast. Label "Onze favoriet" voor de trainingsvorm; "Meest gekozen" alleen bij het pakket 1x per week.
- Eén pagina: `/small-group-personal-training-leiderdorp/`. `/trainingsaanbod/sgpt-small-group-personal-training/` is een 301 daarheen (bestand blijft staan met noindex + canonical). Link nooit meer naar de oude URL.
- Uitgelicht op: homepage (sectie `#een-op-vier` onder de hero), `/trainingsaanbod/` (`.svc-fav`), `/tarieven/` (`#small-group`, `.tc-fav`) en bovenaan het menu.

## Virtuagym V3 (dec 2026)
- `.github/virtuagym-v3.mjs`: V3-client, technisch alleen-lezen (alles behalve GET wordt geweigerd). `.github/virtuagym-funnel.mjs`: telt lead -> intake -> lid en geeft alleen aantallen terug. Test: `node --test .github/virtuagym-v3.test.mjs`. Meting: `NODE_USE_ENV_PROXY=1 node .github/virtuagym-funnel.mjs`.
- Het Client Secret staat als netwerkgeheim in de Claude-omgeving `fitupleiderdorp-website` (Basic-auth op iam.services.virtuagym.com), nooit in de repo. Buiten die omgeving: `VIRTUAGYM_V3_CLIENT_SECRET`.
- Live vastgesteld: `event_type=appointment` filtert niet (filter zelf op activiteitnaam); herhaalde events delen hun `event_id` (sleutel = id + starttijd); leads zijn volledig strings met tijden in seconden.
- V1 (rooster, BuddyCheck) en de intakewidget blijven ongewijzigd in gebruik. Schrijfacties naar Virtuagym pas na akkoord van de eigenaar.
