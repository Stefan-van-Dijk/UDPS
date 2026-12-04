# Gewone vinkjes en blijvende subregels

De tabel schakelt een bestaande parameter per IFC-entiteit direct aan of uit. Nieuwe subregels worden links toegevoegd en blijven zonder actieve exportkeuzes bestaan.

```json
{
  "schema": 1,
  "change_id": "2026-12-04-jasper-studio-vinkjes-subregels",
  "created_at": "2026-12-04T13:37:48.336877Z",
  "actor": "jasper",
  "kind": "task-update",
  "summary": "Gewone tabelvinkjes; subregels links toevoegen en ook met alle vinkjes uit behouden.",
  "depends_on": [
    "2026-11-30-jasper-studio-ids-aanmaken"
  ],
  "operations": [
    {
      "entity_id": "UDPS-T003",
      "entity_type": "task",
      "base_revision": "2026-11-30-jasper-studio-ids-aanmaken",
      "revision": "2026-12-04-jasper-studio-vinkjes-subregels",
      "before": {
        "evidence": "Voorwaardelijke IDS-aanmaak hersteld met expliciete beoordeling per toepassingsgroep. 510 tests, syntax/assets en rootisolatie slagen. Native preview bevestigt werkelijk nieuw werkblad, JSON en herladen met representatief IDS; volledige bron blijft bewaard. Sites v37 bron 047e7865062dd8827c785183c2af07308ecd5738. GitHub-testsubmap voorbereid; Pages-publicatie na merge apart te bevestigen.",
        "next_step": "Nieuwe projectroute vanuit IDS onder /UDPS/test/ in de praktijk controleren. Vier naamkeuzes blijven expliciet; overige functionele uitbreidingen zijn op gebruikersverzoek nu niet belangrijk. Hoofdapp behouden."
      },
      "after": {
        "evidence": "Studio v38: lege cellen zijn directe exportvinkjes; links nieuwe subregel met alle vinkjes uit. Onafhankelijke toepassingen behouden bestaande parameters, broncontext en stabiele IDs. Herhaald toevoegen na JSON save/open groeit zonder dubbele broncontext. 524 tests, syntax/assets en rootisolatie slagen; aparte code-review en echte desktopbediening op gepubliceerd klikmodel bevestigd. GitHub-publicatie na merge apart te controleren.",
        "next_step": "Gewone vinkjes en blijvende lege subregels in /UDPS/test/ in de praktijk beoordelen. Alleen expliciet verwijderen wist de regel; bestaande bronbeperkingen en exportconflictencontrole blijven gelden."
      }
    }
  ],
  "evidence": [
    "Sites v38 gepubliceerd, bron 0940544f19d5c241dfdf442df8a00bc330fd4fe8; bron/tests gesynchroniseerd met behoud van de 47 oorspronkelijke webbestanden.",
    "npm run check en npm test: 524 pass, 0 fail, 0 skipped; 14 nieuwe regressies. Afzonderlijke reviewblocker na save/open hersteld en hercontroleerd.",
    "Werkelijke desktopbrowser 1363x936: direct aanvinken, uitvinken, naam-only linker subregelroute, laatste vinkje uit en spatiebalk; uiteindelijke tabel bekeken. JSON-adapterrondes automatisch bewezen. Bestaande onleesbare cloudbrowseropslag verhindert een claim over native werkruimteherstel na reload.",
    "docs/studio-test.md bevat diagnosegrens, controlebewijs en publicatiegrens. Hoofdapp bytegelijk; geen andere functies uitgebreid."
  ]
}
```
