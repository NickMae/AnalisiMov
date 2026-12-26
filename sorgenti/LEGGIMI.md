# AnalisiMov

App personale di spese e investimenti: PWA locale, IndexedDB, Excel "Lista Operazioni" Intesa, screenshot Portafoglio e movimenti Fineco, backup cifrato.
I dati nei test sono inventati; solo la struttura dei file riprende quella reale.

- `npm ci`
- `npm run typecheck`
- `npm run build`: crea `dist`, da pubblicare come sito statico
- `mkdir -p test/tmp && python3 test/fixtures.py test/tmp` (richiede openpyxl), poi `npm test`
- `npm run e2e`: richiede Playwright con Chromium (`CHROMIUM=percorso`); con `DA=dist-0.10.0 A=dist-0.10.1` prova la versione attuale e l'aggiornamento

Dipendenze incluse nell'app: react, react-dom, dexie, fflate, tesseract.js.
In `public/ocr` ci sono motore e lingua italiana di Tesseract, serviti dall'app stessa.
