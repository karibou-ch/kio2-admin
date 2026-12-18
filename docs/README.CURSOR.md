# README.CURSOR.md

Cursor sur kio2-admin. Tu donnes un but et une preuve. L'agent suit `verify.mdc`.

L'admin est Angular / Ionic (vendeur, logistique, opération). Les services viennent de `kng2-core`. L'API est `karibou-api`. Ce dépôt n'héberge pas Edgar.

## 0. Une fois

```
/add-plugin pstack
/setup-pstack
```

La preuve est `.cursor/skills/verify-kio2-admin/`. Doctor : `.cursor/skills/verify-kio2-admin/scripts/doctor.sh`.

Il n'y a pas de carte `features/` : la carte Edgar ne décrit pas cet admin. Le driver est le spec à côté de la page, ou l'écran sur `:4200`.

## 1. Chaque chat

1. But + preuve.
2. « Fini » sans le spec nommé, ou sans le flux cliqué quand le changement est un écran, n'est pas fini.

## 2. Quoi taper

| Situation | Commande |
| --- | --- |
| Page vendeur, logistique ou admin | `/poteto-mode <but>. preuve = verify.mdc + verify-this` |
| Bug | le spec de la page, rouge d'abord |
| Question, ne pas coder | le dire. Ne pas éditer. |
| Service partagé | le correctif est dans `kng2-core` |
| Route HTTP | la preuve est le mocha de `karibou-api` |
| Note de version WhatsApp | `.cursor/rules/whatsapp-release-notes.mdc` |

## 3. Preuve

| Driver | Commande | Fini quand |
| --- | --- | --- |
| Spec | `NODE_OPTIONS=--openssl-legacy-provider npx ng test --watch=false --browsers=ChromeHeadless --include=<src/app/….spec.ts>` | ce `it` passe, exit 0 |
| Écran | `npm start` (`ng serve`) si `:4200` est libre, puis `http://localhost:4200/` | le flux est cliqué, et `localhost:4000` répond déjà |

Jamais `npm test`. Jamais `ionic serve` comme preuve. Jamais `127.0.0.1`. Node 22 (`.nvmrc`). Doctor avant Karma.
