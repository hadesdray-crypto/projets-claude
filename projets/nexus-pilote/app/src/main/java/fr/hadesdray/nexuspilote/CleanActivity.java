package fr.hadesdray.nexuspilote;

import android.app.ActivityManager;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.TextView;

import java.io.File;
import java.util.List;
import java.util.Locale;

public class CleanActivity extends BaseActivity {
    private TextView memoire;
    private TextView resultat;
    private Button go;

    @Override
    protected String titre() {
        return "Nettoyer";
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        memoire = Ui.texte(this, "", 22, Ui.TEXTE);
        contenu.addView(memoire, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 8));
        contenu.addView(Ui.texte(this, "Ferme les applis qui tournent en arrière-plan et vide le cache de Nexus Pilote.",
                17, Ui.DISCRET));
        go = Ui.bouton(this, "Nettoyer maintenant", Ui.BLEU);
        go.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                nettoyer();
            }
        });
        contenu.addView(go, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 10));
        resultat = Ui.texte(this, "", 20, Ui.TEXTE);
        contenu.addView(resultat, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 8));
        afficher();
    }

    private long libreMo() {
        ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mi);
        return mi.availMem / 1048576;
    }

    private long totalMo() {
        ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mi);
        return mi.totalMem / 1048576;
    }

    private void afficher() {
        memoire.setText(String.format(Locale.FRANCE, "Mémoire libre : %d Mo sur %d Mo", libreMo(), totalMo()));
    }

    private static long supprimer(File f) {
        long n = 0;
        if (f == null || !f.exists()) {
            return 0;
        }
        File[] fils = f.listFiles();
        if (fils != null) {
            for (File x : fils) {
                n += supprimer(x);
            }
        }
        n += f.length();
        f.delete();
        return n;
    }

    private void nettoyer() {
        go.setEnabled(false);
        resultat.setText("Nettoyage en cours...");
        final long avant = libreMo();
        new Thread(new Runnable() {
            @Override
            public void run() {
                int fermees = 0;
                try {
                    ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
                    List<ApplicationInfo> liste = getPackageManager().getInstalledApplications(0);
                    for (ApplicationInfo ai : liste) {
                        boolean systeme = (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                        if (!systeme && !ai.packageName.equals(getPackageName())) {
                            am.killBackgroundProcesses(ai.packageName);
                            fermees++;
                        }
                    }
                } catch (Exception e) {
                    // on continue avec le cache
                }
                long cache = supprimer(getCacheDir());
                File ext = getExternalCacheDir();
                if (ext != null) {
                    cache += supprimer(ext);
                }
                try {
                    Thread.sleep(1200);
                } catch (InterruptedException e) {
                    // ignore
                }
                final int nb = fermees;
                final long ko = cache / 1024;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        long apres = libreMo();
                        afficher();
                        resultat.setText(String.format(Locale.FRANCE,
                                "Avant : %d Mo libres\nAprès : %d Mo libres\nApplis fermées : %d\nCache vidé : %d Ko",
                                avant, apres, nb, ko));
                        go.setEnabled(true);
                    }
                });
            }
        }).start();
    }
}
