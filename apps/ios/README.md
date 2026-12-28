# Anyloc iOS

App iPhone sideloadée qui lit la position depuis l'API Anyloc (`GET /api/device/location`).

## Statut

**v0.2** : UI SwiftUI + recherche de ville + sync API. Installation via Anyloc Setup (`Anyloc.ipa`).
Le spoofing GPS système reste à finaliser dans `LocationSpoofService.swift`.

## Prérequis

- macOS + Xcode 15+
- iPhone iOS 17+ en mode développeur
- Token appareil généré depuis le dashboard web
- [xcodegen](https://github.com/yonaskolb/XcodeGen) (optionnel) : `brew install xcodegen`

## Générer le projet Xcode

```bash
cd apps/ios
xcodegen generate
open Anyloc.xcodeproj
```

Sans xcodegen : crée un projet iOS App dans Xcode et ajoute les fichiers sous `Anyloc/`.

## Fabriquer et signer l'app

1. **Actions → Build iOS IPA**, depuis `main` : fabrique l'app sans signature et la met dans la release `ios-base`.
2. Ce workflow lance ensuite **iOS ad hoc re-sign**, qui la signe pour tous les iPhone enregistrés et l'envoie dans le stockage privé.

L'app contient une extension VPN (`AnylocTunnel`), signée avec son propre profil. Au premier passage, la signature crée l'identifiant `io.anyloc.app.tunnel` et active « Network Extensions » sur les deux identifiants Apple.

En local, `./scripts/build-ios-ipa.sh` crée `apps/ios/dist/Anyloc.ipa`, à signer avec `scripts/resign-ios-adhoc.sh`.

## Configuration dans l'app

- URL API : `https://anyloc.io` (ou ton URL locale)
- Token : `anyloc_...` depuis le dashboard

## Renouvellement (LocalDevVPN)

Sans compte Apple Developer payant, la signature gratuite dure ~7 jours.

1. À la première install USB, Anyloc bureau envoie le pairing au serveur.
2. Sur l'iPhone : **Profil → Renouveler** (ou bannière orange en haut).
3. Installe **LocalDevVPN** (App Store), connecte le Wi-Fi, appuie sur **Connect**.
4. Reviens dans Anyloc → **Renouveler**, puis relance l'app.

Si l'app ne s'ouvre plus : réinstalle une fois via Anyloc bureau (USB).
