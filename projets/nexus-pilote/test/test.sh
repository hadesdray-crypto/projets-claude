#!/bin/bash
# Test sur emulateur Android 7.1 : installe l'APK, parcourt chaque ecran, prend des captures, cherche les plantages.
cd "$(dirname "$0")/../../.." || exit 1
DIR=projets/nexus-pilote/test
OUT=projets/nexus-pilote/captures
APK=${1:-projets/nexus-pilote/app/build/outputs/apk/release/app-release.apk}
PKG=fr.hadesdray.nexuspilote
mkdir -p "$OUT"
rm -f "$OUT"/*.png

adb wait-for-device
adb shell input keyevent 82 >/dev/null 2>&1
adb install -r -g "$APK" || { echo "INSTALLATION ECHOUEE"; exit 1; }
adb logcat -c

shot() { sleep 1.5; adb exec-out screencap -p > "$OUT/$1.png"; echo "capture $1 $(stat -c %s "$OUT/$1.png") octets"; }
tap() { python3 "$DIR/tap.py" "$@" || FAIL=1; }
back() { adb shell input keyevent 4; sleep 1; }
accueil() { adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 2; }
FAIL=0

accueil; sleep 2
shot 01_accueil

tap "Mes applis"; sleep 6
shot 02_mes_applis
back

tap "Applis installées"; sleep 2
shot 03_applis_installees
back

tap "Nettoyer"; sleep 1
shot 04_nettoyer_avant
tap "Nettoyer maintenant"; sleep 4
shot 05_nettoyer_apres
back

tap "Mes notes"; sleep 1
shot 06_notes_vide
tap "Nouvelle note"; sleep 1
tap "champ-titre"; adb shell input text "Ma%spremiere%snote"
tap "champ-dossier"; adb shell input text "Claude"
tap "champ-texte"; adb shell input text "Message%scopie%sdepuis%sClaude%s:%sbonjour%stout%sle%smonde"
adb shell input keyevent 111 2>/dev/null
shot 07_note_edition
tap "Enregistrer"; sleep 1
tap "Nouvelle note"; sleep 1
tap "champ-titre"; adb shell input text "Alpha"
tap "champ-dossier"; adb shell input text "Idees"
tap "champ-texte"; adb shell input text "Deuxieme%snote%sa%sranger"
tap "Enregistrer"; sleep 1
shot 08_notes_liste
tap "Trier par : date"; sleep 1
shot 09_notes_tri_nom
tap "Trier par : nom"; sleep 1
shot 10_notes_tri_dossier
tap "champ-recherche"; adb shell input text "Alpha"
sleep 1
shot 11_notes_recherche
adb shell input keyevent 111 2>/dev/null
tap "Alpha" first; sleep 1
shot 12_note_ouverte
tap "Supprimer"; sleep 1
shot 13_confirmation_suppression
tap "Annuler"; sleep 1
back
back

accueil
tap "Réglages"; sleep 1
shot 14_reglages
tap "Choisir la voix"; sleep 3
shot 15_voix
back
tap "Mises à jour"; sleep 1
shot 16_mises_a_jour
tap "Vérifier maintenant"; sleep 5
shot 17_verification
adb shell "am start -n $PKG/.UpdateActivity --ei test_code 99999 --es test_changements 'Premier changement visible|Deuxieme changement avec une phrase un peu plus longue pour voir le retour a la ligne|Troisieme changement'" >/dev/null
sleep 2
shot 18_fenetre_mise_a_jour

# plantages
adb logcat -d > "$OUT/logcat.txt" 2>&1
if grep -q "FATAL EXCEPTION" "$OUT/logcat.txt"; then
  echo "PLANTAGE DETECTE"; grep -A12 "FATAL EXCEPTION" "$OUT/logcat.txt" | head -60; FAIL=1
fi
if grep -q "ANR in $PKG" "$OUT/logcat.txt"; then echo "ANR"; FAIL=1; fi
# on ne publie pas le journal complet
rm -f "$OUT/logcat.txt"
if [ "$FAIL" != "0" ]; then echo "TEST ECHOUE"; exit 1; fi
echo "TEST OK"
