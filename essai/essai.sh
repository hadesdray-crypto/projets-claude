set -x
P=fr.camping.amitie.personnel; C=fr.camping.amitie
adb install projets/10/apk/Camping-AN-Personnel.apk; adb install projets/10/apk/Camping-Amitie-Nature.apk
adb install -r essai/Camping-AN-Personnel.apk; adb install -r essai/Camping-Amitie-Nature.apk
adb shell dumpsys package $P | grep versionName; adb shell dumpsys package $C | grep versionName
adb shell pm list packages | grep -i tts
for A in $P $C; do
 adb logcat -c; adb shell monkey -p $A -c android.intent.category.LAUNCHER 1; sleep 45
 PID=$(adb shell pidof $A | tr -d '\r'); echo "PID $A $PID"
 adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
 python3 essai/voix.py; adb exec-out screencap -p > sortie/$A.png
 adb logcat -d | grep -iE "FATAL|AndroidRuntime|TextToSpeech|speech" | tail -25
 adb shell am force-stop $A
done
