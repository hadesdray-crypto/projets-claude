package fr.hadesdray.nexuspilote;

import android.app.Activity;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

final class MiseAJour {
    static final String URL_VERSION =
            "https://raw.githubusercontent.com/hadesdray-crypto/projets-claude/main/projets/nexus-pilote/sortie/version.json";

    static class Info {
        int code;
        String nom = "";
        String apk = "";
        List<String> changements = new ArrayList<>();
    }

    private MiseAJour() {
    }

    static Info lire() throws Exception {
        return analyser(Net.texte(URL_VERSION));
    }

    static Info analyser(String json) throws Exception {
        JSONObject o = new JSONObject(json);
        Info i = new Info();
        i.code = o.getInt("code");
        i.nom = o.optString("nom", "");
        i.apk = o.getString("apk");
        JSONArray a = o.optJSONArray("changements");
        if (a != null) {
            for (int k = 0; k < a.length(); k++) {
                i.changements.add(a.getString(k));
            }
        }
        return i;
    }

    static boolean plusRecente(Info i) {
        return i != null && i.code > BuildConfig.VERSION_CODE;
    }

    static void fenetre(Activity a, Info i) {
        Telechargement.montrer(a, "Nouvelle version " + i.nom, i.changements, i.apk,
                "nexus-pilote.apk", "Mettre à jour");
    }
}
