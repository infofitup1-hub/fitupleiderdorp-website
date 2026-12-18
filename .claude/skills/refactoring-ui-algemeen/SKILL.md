---
name: refactoring-ui-algemeen
description: Algemene ontwerpchecklist voor het verfijnen van webpagina's en interfaces (hiërarchie, ruimte, typografie, kleur, diepte, knoppen, afbeeldingen). Gebruik bij elke visuele verbetering van een pagina of sectie, in elk project.
---

# Refactoring UI (algemene versie)

Eigen samenvatting van bekende ontwerpprincipes, geen kopie van een boek. Pas de vaste waarden (kleuren, radii, groottes) aan het designsysteem van het project aan. Heeft het project een CLAUDE.md of tokens, volg die dan eerst.

## Werkwijze
1. Bekijk de pagina op mobiel (390 px) en desktop (1440 px) voordat je iets verandert.
2. Noem de 3 grootste problemen (hiërarchie, ruimte, contrast) en los alleen die op.
3. Verander via tokens of centrale CSS, niet per element.
4. Vergelijk voor en na (screenshots of pixel-diff) en meld elk ongepland verschil.
5. Verander vorm, niet inhoud. Nieuwe tekst of claims alleen na akkoord.
6. Werk in kleine stappen met een checkpoint, zeker bij veel pagina's.

## Principes
- **Hiërarchie.** Per blok is één ding het belangrijkst: maak dat groter, zwaarder of contrastrijker en de rest rustiger (lichter of kleiner, nooit onleesbaar). Gebruik grootte, gewicht en kleur samen.
- **Label en waarde.** Maak het label rustig en de waarde sterk. Herhaal geen label dat de waarde al zegt.
- **Ruimte.** Begin ruim en haal weg. Gebruik een vaste schaal (4, 8, 16, 24, 32, 48, 64, 96 px). Ruimte binnen een groep is kleiner dan ruimte tussen groepen.
- **Typografie.** Een vaste schaal voor tekstgroottes. Body minimaal 16px, regellengte 45 tot 75 tekens, ruime regelafstand bij lopende tekst en strakke bij grote koppen. Letterspatiëring en hoofdletters alleen voor korte labels.
- **Kleur.** Beperkt palet. Eén accentkleur voor acties en kleine details. Maak hiërarchie met grijstinten in plaats van extra kleuren. Op foto's: een overlay voor contrast, geen grotere tekst.
- **Diepte.** Schaduw en randen spaarzaam. Liever één subtiele rand dan een zware schaduw. Hover is een kleine verandering, geen grote sprong.
- **Kaarten en vlakken.** Minder kaarten: laat tekst vaker direct op het vlak staan. Waar een kaart nodig is: één radius en één paddingschaal.
- **Rasters.** Het aantal items moet in de kolommen passen (4 items in 2×2, niet 3+1). Houd gelijke hoogtes en uitlijning aan.
- **Knoppen.** Maximaal twee varianten: primair en secundair. Een derde actie is een tekstlink. Eén duidelijke primaire actie per scherm.
- **Afbeeldingen.** Echte, scherpe foto's die bij het onderwerp passen, in het formaat waarin ze getoond worden. Geen decoratieve patronen of texturen.
- **Afwerking.** Uitgelijnde randen, geen verweesde woorden, consistente hover- en focusstijlen, geen horizontale scroll op mobiel.

## Controle voor oplevering
- Geen horizontale scroll op 390 px; geen informatietekst onder 16px.
- Eén duidelijke primaire actie per scherm.
- Alleen kleuren en radii uit het designsysteem; geen nieuwe hex-waarden.
- Formulieren, scripts, tracking en SEO-markup ongewijzigd.
- Voor en na vergeleken en elk verschil benoemd.
