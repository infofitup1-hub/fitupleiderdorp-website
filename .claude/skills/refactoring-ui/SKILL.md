---
name: refactoring-ui
description: Praktische ontwerpchecklist (hiërarchie, ruimte, typografie, kleur, diepte) in de FitUP-huisstijl. Gebruik bij elke visuele verfijning van een pagina of sectie op fitupleiderdorp.nl.
---

# Refactoring UI, toegepast op Fit Up

Eigen samenvatting van de bekende ontwerpprincipes (geen kopie van het boek), vertaald naar de vaste regels in CLAUDE.md. Werk per pagina of sectie, klein en met een checkpoint.

## Werkwijze
1. Bekijk de pagina op 390 en 1440 px (screenshot) voordat je iets verandert.
2. Noem de 3 grootste problemen (hiërarchie, ruimte, contrast), los die op, niet meer.
3. Verander zoveel mogelijk via tokens en centrale CSS (`seo.css`, homepage `:root`), niet per element.
4. Vergelijk voor/na (pixel-diff of screenshots) en meld elk ongepland verschil.
5. Geen nieuwe tekst of inhoud; alleen vorm. Tekstbeleid in CLAUDE.md blijft gelden.

## Principes
- **Hiërarchie.** Eén ding per blok is het belangrijkst: maak dat groter, zwaarder of contrastrijker en de rest rustiger (lichter of kleiner, nooit onleesbaar). Gebruik grootte, gewicht en kleur, niet alleen grootte.
- **Label vs. waarde.** Maak het label rustig en de waarde sterk; herhaal geen label dat de waarde al zegt.
- **Ruimte.** Begin ruim en haal weg. Gebruik een vaste schaal (4, 8, 16, 24, 32, 48, 64, 96 px). Ruimte binnen een groep is kleiner dan ruimte tussen groepen.
- **Typografie.** Vaste schaal voor tekstgroottes. Body minimaal 16px, regellengte 45-75 tekens, regelafstand ruim bij kleine tekst en strak bij grote koppen. Kleine vette hoofdletterlabels met letterspatiëring alleen voor korte labels.
- **Kleur.** Beperkt palet uit de tokens. Lime alleen als accent (CTA, cijfers, kleine lijnen). Maak hiërarchie met grijstinten uit de tokens, niet met extra kleuren. Contrast op foto's met een overlay, niet met grotere tekst.
- **Diepte.** Gebruik schaduw en randen spaarzaam: liever één subtiele rand (`rgba(0,0,0,.08)` licht, `rgba(255,255,255,.10)` donker) dan zware schaduw. Hover is een kleine verandering, geen grote sprong.
- **Kaarten en vlakken.** Minder kaarten: laat tekst vaker direct op het vlak staan. Waar een kaart nodig is: één radius (10px), één padding-schaal.
- **Knoppen.** Maximaal twee varianten: primair (lime, donkere tekst) en secundair (transparant, subtiele rand). Tertiaire acties zijn een tekstlink.
- **Afbeeldingen.** Echte Fit Up-foto's, passend bij het onderwerp, scherp in het getoonde formaat. Gebruik overlays voor tekst op foto's, geen decoratieve patronen of texturen.
- **Afwerking.** Kleine details tellen: uitgelijnde randen, gelijke hoogtes, geen verweesde woorden, consistente hover/focus.

## Controle voor oplevering
- Geen horizontale scroll op 390 px, geen tekst onder 16px (labels min. 12px).
- Eén duidelijke primaire actie per scherm.
- Kleurtokens en radii uit CLAUDE.md; geen nieuwe hex-waarden.
- Formulieren, scripts, tracking en SEO-markup ongewijzigd.
