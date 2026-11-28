package fr.hadesdray.nexuspilote;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.widget.Toast;

final class Signalement {
    /** A COMPLETER : adresse qui recevra les signalements d'erreur (laisser tel quel tant que non fournie). */
    static final String ADRESSE_SIGNALEMENT = "À COMPLÉTER";

    private Signalement() {
    }

    static void signaler(Activity a, String ecran) {
        String corps = "Écran : " + ecran
                + "\nVersion : " + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")"
                + "\nModèle : " + Build.MANUFACTURER + " " + Build.MODEL
                + "\nAndroid : " + Build.VERSION.RELEASE
                + "\n\nCe qui ne va pas :\n";
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("text/plain");
        i.putExtra(Intent.EXTRA_SUBJECT, "Erreur Nexus Pilote - " + ecran);
        i.putExtra(Intent.EXTRA_TEXT, corps);
        if (!ADRESSE_SIGNALEMENT.startsWith("À COMPLÉTER")) {
            i.putExtra(Intent.EXTRA_EMAIL, new String[]{ADRESSE_SIGNALEMENT});
        }
        try {
            a.startActivity(Intent.createChooser(i, "Signaler une erreur"));
        } catch (Exception e) {
            Toast.makeText(a, "Aucune application pour envoyer le message.", Toast.LENGTH_LONG).show();
        }
    }
}
