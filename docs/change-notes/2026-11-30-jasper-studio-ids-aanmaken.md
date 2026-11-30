# Nieuw project vanuit voorwaardelijke IDS herstellen

De nieuwe projectroute blokkeerde bij een geldige IDS waarvan alle eigenschappen aanvullende toepassingsvoorwaarden hebben. Gegroepeerde expliciete beoordeling maakt het werkblad bruikbaar; concrete naamkeuzes blijven afzonderlijk. Andere functies zijn op gebruikersverzoek uitgesteld.

```json
{
  "schema": 1,
  "change_id": "2026-11-30-jasper-studio-ids-aanmaken",
  "created_at": "2026-11-30T08:47:06.806572Z",
  "actor": "jasper",
  "kind": "task-update",
  "summary": "Herstel van geblokkeerde nieuwe projecten bij een geldige voorwaardelijke IDS; overige functie-uitbreidingen uitgesteld.",
  "depends_on": [
    "2026-11-27-jasper-studio-test-v1"
  ],
  "operations": [
    {
      "entity_id": "UDPS-T003",
      "entity_type": "task",
      "base_revision": "2026-11-27-jasper-studio-test-v1",
      "revision": "2026-11-30-jasper-studio-ids-aanmaken",
      "before": {
        "evidence": "Studio B geïmplementeerd in klikmodel v36 en afzonderlijke web/test-map; bestaande 47 webbestanden bytegelijk. 502 tests en syntax/assetcontrole geslaagd. Browserproeven bevestigen bedrijfsbasis/projectwijzigingen, JSON-heropening, echte IDS-worker/XSD/bronversievergelijking en TXT-/bibliotheekdownload. Publicatie van de testmap volgt via de bestaande Pages-workflow na samenvoegen.",
        "next_step": "Testversie onder /UDPS/test/ in de praktijk beoordelen. Bestaande hoofdapp behouden; live bSDD blijft afhankelijk van de bestaande CORS-grens. Revit-proef blijft vervallen."
      },
      "after": {
        "evidence": "Voorwaardelijke IDS-aanmaak hersteld met expliciete beoordeling per toepassingsgroep. 510 tests, syntax/assets en rootisolatie slagen. Native preview bevestigt werkelijk nieuw werkblad, JSON en herladen met representatief IDS; volledige bron blijft bewaard. Sites v37 bron 047e7865062dd8827c785183c2af07308ecd5738. GitHub-testsubmap voorbereid; Pages-publicatie na merge apart te bevestigen.",
        "next_step": "Nieuwe projectroute vanuit IDS onder /UDPS/test/ in de praktijk controleren. Vier naamkeuzes blijven expliciet; overige functionele uitbreidingen zijn op gebruikersverzoek nu niet belangrijk. Hoofdapp behouden."
      }
    }
  ],
  "evidence": [
    "Sites bron 047e7865062dd8827c785183c2af07308ecd5738, versie37 gepubliceerd met bestaand publiek bereik.",
    "npm run check en npm test:510 pass,0 fail,0 skipped;47 oorspronkelijke webbestanden bytegelijk.",
    "docs/studio-test.md: reproductie, expliciete bronbeoordeling en native previewbewijs. Publieke synthetische regressiefixture; privé-IDS en projectdownload niet gepubliceerd.",
    "GitHub Pages testmap wordt via de bestaande workflow na samenvoegen gepubliceerd en apart gecontroleerd. Geen wijzigingen aan de rootapp of andere uitgestelde functies."
  ]
}
```
