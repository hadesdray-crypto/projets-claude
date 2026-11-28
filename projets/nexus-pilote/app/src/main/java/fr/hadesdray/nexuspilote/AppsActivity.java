package fr.hadesdray.nexuspilote;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Build;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public class AppsActivity extends BaseActivity {
    static final String URL_CATALOGUE =
            "https://raw.githubusercontent.com/hadesdray-crypto/projets-claude/main/projets/nexus-pilote/catalogue.json";

    private static class Appli {
        String nom, description, paquet, apk, versionNom, versionUrl;
        int version, androidMin;
    }

    private final List<Appli> catalogue = new ArrayList<>();
    private LinearLayout zone;
    private TextView etat;

    @Override
    protected String titre() {
        return "Mes applis";
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        etat = Ui.texte(this, "", 19, Ui.DISCRET);
        contenu.addView(etat);
        zone = new LinearLayout(this);
        zone.setOrientation(LinearLayout.VERTICAL);
        contenu.addView(zone, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        charger();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!catalogue.isEmpty()) {
            afficher();
        }
    }

    private void charger() {
        etat.setText("Chargement de la liste...");
        zone.removeAllViews();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONArray arr = new JSONObject(Net.texte(URL_CATALOGUE)).getJSONArray("applis");
                    final List<Appli> liste = new ArrayList<>();
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject o = arr.getJSONObject(i);
                        Appli a = new Appli();
                        a.nom = o.getString("nom");
                        a.description = o.optString("description", "");
                        a.paquet = o.getString("paquet");
                        a.apk = o.getString("apk");
                        a.version = o.optInt("version", 1);
                        a.versionNom = o.optString("versionNom", String.valueOf(a.version));
                        a.androidMin = o.optInt("androidMin", 21);
                        a.versionUrl = o.optString("versionUrl", "");
                        if (!a.versionUrl.isEmpty()) {
                            try {
                                MiseAJour.Info inf = MiseAJour.analyser(Net.texte(a.versionUrl));
                                a.version = inf.code;
                                a.versionNom = inf.nom;
                                if (!inf.apk.isEmpty()) {
                                    a.apk = inf.apk;
                                }
                            } catch (Exception e) {
                                // on garde la version du catalogue
                            }
                        }
                        liste.add(a);
                    }
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            catalogue.clear();
                            catalogue.addAll(liste);
                            etat.setText(liste.isEmpty() ? "La liste est vide." : "");
                            afficher();
                        }
                    });
                } catch (Exception e) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            etat.setText("Impossible de charger la liste. Vérifiez la connexion Wi-Fi.");
                            Button r = Ui.bouton(AppsActivity.this, "Réessayer", Ui.BLEU);
                            r.setOnClickListener(new View.OnClickListener() {
                                @Override
                                public void onClick(View v) {
                                    charger();
                                }
                            });
                            zone.addView(r, Ui.lp(AppsActivity.this, ViewGroup.LayoutParams.MATCH_PARENT,
                                    ViewGroup.LayoutParams.WRAP_CONTENT, 0, 6));
                        }
                    });
                }
            }
        }).start();
    }

    private static String nomAndroid(int api) {
        switch (api) {
            case 21: return "5.0";
            case 22: return "5.1";
            case 23: return "6.0";
            case 24: return "7.0";
            case 25: return "7.1";
            case 26: return "8.0";
            case 27: return "8.1";
            case 28: return "9";
            case 29: return "10";
            case 30: return "11";
            case 31: return "12";
            case 33: return "13";
            case 34: return "14";
            default: return "API " + api;
        }
    }

    private int versionInstallee(String paquet) {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(paquet, 0);
            return pi.versionCode;
        } catch (Exception e) {
            return -1;
        }
    }

    private void afficher() {
        zone.removeAllViews();
        for (final Appli a : catalogue) {
            LinearLayout carte = new LinearLayout(this);
            carte.setOrientation(LinearLayout.VERTICAL);
            carte.setBackground(Ui.boite(this, Ui.TUILE, 12));
            carte.setPadding(Ui.dp(this, 14), Ui.dp(this, 12), Ui.dp(this, 14), Ui.dp(this, 12));

            TextView n = Ui.texte(this, a.nom, 24, Ui.TEXTE);
            n.setTypeface(null, Typeface.BOLD);
            carte.addView(n);
            carte.addView(Ui.texte(this, a.description, 17, Ui.TEXTE));
            carte.addView(Ui.texte(this, "Version " + a.versionNom + "  -  Android " + nomAndroid(a.androidMin)
                    + " minimum", 15, Ui.DISCRET));

            final int inst = versionInstallee(a.paquet);
            Button action;
            if (a.androidMin > Build.VERSION.SDK_INT) {
                action = Ui.bouton(this, "", Ui.INACTIF);
                Ui.desactiver(this, action, "Trop récente pour cette tablette");
                carte.addView(action, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));
            } else {
                boolean maj = inst >= 0 && inst < a.version;
                if (inst < 0 || maj) {
                    action = Ui.bouton(this, inst < 0 ? "Installer" : "Mettre à jour", Ui.BLEU);
                    action.setOnClickListener(new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            Telechargement.montrer(AppsActivity.this, a.nom, null, a.apk,
                                    a.paquet + ".apk", inst < 0 ? "Installer" : "Mettre à jour");
                        }
                    });
                    carte.addView(action, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));
                }
                if (inst >= 0) {
                    Button ouvrir = Ui.bouton(this, "Ouvrir", maj ? Ui.GRIS : Ui.VERT);
                    ouvrir.setOnClickListener(new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            Intent i = getPackageManager().getLaunchIntentForPackage(a.paquet);
                            if (i != null) {
                                startActivity(i);
                            } else {
                                Toast.makeText(AppsActivity.this, "Impossible d'ouvrir cette appli.",
                                        Toast.LENGTH_SHORT).show();
                            }
                        }
                    });
                    carte.addView(ouvrir, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));
                }
            }
            zone.addView(carte, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 0, 6));
        }
    }
}
