# README.CURSOR.md

Cursor sur kio2-admin. Pas de skill verify, pas de doctor, pas de pstack.

L'admin est Angular / Ionic (vendeur, logistique, opération). Les services viennent de `kng2-core`. L'API est `karibou-api`. Le build par défaut appelle `http://localhost:4000`.

Prudence de code : `.cursor/rules/CLAUDE.mdc`, sur demande. Notes de version WhatsApp : `.cursor/rules/whatsapp-release-notes.mdc`.

Un spec, quand il en faut un :

```bash
NODE_OPTIONS=--openssl-legacy-provider npx ng test --watch=false --browsers=ChromeHeadless --include=<src/app/….spec.ts>
```

Jamais `npm test`. Jamais `127.0.0.1` dans la barre d'adresse. Node 22 (`.nvmrc`).
