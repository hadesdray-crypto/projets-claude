package fr.hadesdray.nexuspilote;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Toast;

public class MainActivity extends BaseActivity {
    private static final String FIREFOX = "org.mozilla.firefox";
    private static final String CHROME = "com.android.chrome";
    private static final String TELEGRAM = "org.telegram.messenger.web";
    private static boolean majVerifiee = false;

    @Override
    protected String titre() {
        return "Nexus Pilote";
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Parole.get(this);

        tuiles("Internet", "Claude", new Runnable() {
            public void run() {
                ouvrirInternet();
            }
        }, new Runnable() {
            public void run() {
                ouvrirClaude();
            }
        });
        tuiles("Parler à mon robot", "Mes applis", new Runnable() {
            public void run() {
                ouvrirRobot();
            }
        }, new Runnable() {
            public void run() {
                startActivity(new Intent(MainActivity.this, AppsActivity.class));
            }
        });
        tuiles("Applis installées", "Mes notes", new Runnable() {
            public void run() {
                startActivity(new Intent(MainActivity.this, InstalledActivity.class));
            }
        }, new Runnable() {
            public void run() {
                startActivity(new Intent(MainActivity.this, NotesActivity.class));
            }
        });
        tuiles("Nettoyer", "Réglages", new Runnable() {
            public void run() {
                startActivity(new Intent(MainActivity.this, CleanActivity.class));
            }
        }, new Runnable() {
            public void run() {
                startActivity(new Intent(MainActivity.this, SettingsActivity.class));
            }
        });

        Button accueil = Ui.bouton(this, "Faire de Nexus Pilote l'écran d'accueil", Ui.GRIS);
        accueil.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                reglageAccueil();
            }
        });
        contenu.addView(accueil, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 6));
        contenu.addView(Ui.texte(this, "Version " + BuildConfig.VERSION_NAME, 14, Ui.DISCRET));

        Prefs p = new Prefs(this);
        if (!p.premierLancementFait()) {
            p.setPremierLancementFait();
            if (Build.VERSION.SDK_INT >= 23
                    && checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}, 1);
                return;
            }
        }
        verifierMaj();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        verifierMaj();
    }

    private void verifierMaj() {
        if (majVerifiee) {
            return;
        }
        majVerifiee = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    final MiseAJour.Info i = MiseAJour.lire();
                    if (MiseAJour.plusRecente(i)) {
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                if (!isFinishing()) {
                                    MiseAJour.fenetre(MainActivity.this, i);
                                }
                            }
                        });
                    }
                } catch (Exception e) {
                    // pas de connexion ou pas encore de version publiee : on ne dit rien
                }
            }
        }).start();
    }

    private void tuiles(final String a, final String b, final Runnable ra, final Runnable rb) {
        LinearLayout l = Ui.ligne(this, tuile(a, ra), tuile(b, rb));
        contenu.addView(l, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    private Button tuile(final String nom, final Runnable action) {
        Button t = Ui.bouton(this, nom, Ui.TUILE);
        t.setTextSize(24 * Ui.echelle);
        t.setMinHeight(Ui.dp(this, 118));
        t.setMinimumHeight(Ui.dp(this, 118));
        t.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Parole.get(MainActivity.this).dire(nom);
                action.run();
            }
        });
        return t;
    }

    private boolean installee(String paquet) {
        try {
            getPackageManager().getPackageInfo(paquet, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private void ouvrirInternet() {
        Intent i = getPackageManager().getLaunchIntentForPackage(CHROME);
        if (i == null) {
            i = getPackageManager().getLaunchIntentForPackage(FIREFOX);
        }
        try {
            if (i == null) {
                i = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER);
            }
            startActivity(i);
        } catch (Exception e) {
            Toast.makeText(this, "Aucun navigateur trouvé. Installez un navigateur.", Toast.LENGTH_LONG).show();
        }
    }

    private void ouvrirClaude() {
        Uri u = Uri.parse("https://claude.ai/new");
        String[] cascade = {CHROME, FIREFOX, null};
        for (String paquet : cascade) {
            if (paquet != null && !installee(paquet)) {
                continue;
            }
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, u);
                if (paquet != null) {
                    i.setPackage(paquet);
                }
                startActivity(i);
                return;
            } catch (Exception e) {
                // on passe au suivant
            }
        }
        Toast.makeText(this, "Aucun navigateur trouvé pour ouvrir Claude. Installez un navigateur.",
                Toast.LENGTH_LONG).show();
    }

    private void ouvrirRobot() {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("tg://resolve?domain=monrobotmaison_bot"));
            if (installee(TELEGRAM)) {
                i.setPackage(TELEGRAM);
            }
            startActivity(i);
            return;
        } catch (Exception e) {
            // essai suivant
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://t.me/monrobotmaison_bot")));
        } catch (Exception e) {
            Toast.makeText(this, "Telegram n'est pas installé sur cette tablette.", Toast.LENGTH_LONG).show();
        }
    }

    private void reglageAccueil() {
        try {
            startActivity(new Intent(Settings.ACTION_HOME_SETTINGS));
        } catch (Exception e) {
            try {
                Intent h = new Intent(Intent.ACTION_MAIN);
                h.addCategory(Intent.CATEGORY_HOME);
                startActivity(h);
            } catch (Exception e2) {
                Toast.makeText(this, "Réglage introuvable : ouvrez Réglages Android, puis Applications.",
                        Toast.LENGTH_LONG).show();
            }
        }
    }
}
