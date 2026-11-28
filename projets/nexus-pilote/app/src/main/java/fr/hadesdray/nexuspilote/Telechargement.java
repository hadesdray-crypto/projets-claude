package fr.hadesdray.nexuspilote;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.graphics.Typeface;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;
import java.util.List;
import java.util.Locale;

/** Fenetre qui telecharge un APK avec barre de progression puis lance l'installation. */
final class Telechargement {
    private Telechargement() {
    }

    static void montrer(final Activity a, String titre, List<String> lignes, final String url,
                        final String nomFichier, final String libelleAction) {
        AlertDialog.Builder b = new AlertDialog.Builder(a, android.R.style.Theme_Material_Dialog_Alert);
        LinearLayout v = new LinearLayout(a);
        v.setOrientation(LinearLayout.VERTICAL);
        v.setPadding(Ui.dp(a, 20), Ui.dp(a, 16), Ui.dp(a, 20), Ui.dp(a, 12));

        TextView t = Ui.texte(a, titre, 22, Ui.TEXTE);
        t.setTypeface(null, Typeface.BOLD);
        v.addView(t);

        if (lignes != null && !lignes.isEmpty()) {
            TextView s = Ui.texte(a, "Ce qui change :", 16, Ui.DISCRET);
            s.setPadding(0, Ui.dp(a, 8), 0, Ui.dp(a, 4));
            v.addView(s);
            ScrollView sv = new ScrollView(a);
            LinearLayout l = new LinearLayout(a);
            l.setOrientation(LinearLayout.VERTICAL);
            for (String ligne : lignes) {
                TextView x = Ui.texte(a, "- " + ligne, 18, Ui.TEXTE);
                x.setPadding(0, Ui.dp(a, 3), 0, Ui.dp(a, 3));
                l.addView(x);
            }
            sv.addView(l);
            v.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(a, 200)));
        }

        final ProgressBar pb = new ProgressBar(a, null, android.R.attr.progressBarStyleHorizontal);
        pb.setMax(100);
        pb.setVisibility(View.GONE);
        v.addView(pb, Ui.lp(a, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 0, 8));
        final TextView etat = Ui.texte(a, "", 16, Ui.DISCRET);
        etat.setVisibility(View.GONE);
        v.addView(etat);

        final Button go = Ui.bouton(a, libelleAction, Ui.BLEU);
        final Button non = Ui.bouton(a, "Fermer", Ui.GRIS);
        LinearLayout bas = Ui.ligne(a, non, go);
        v.addView(bas, Ui.lp(a, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));

        b.setView(v);
        final AlertDialog d = b.create();
        final boolean[] annule = {false};
        d.setOnDismissListener(new DialogInterface.OnDismissListener() {
            @Override
            public void onDismiss(DialogInterface dialog) {
                annule[0] = true;
            }
        });
        non.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View x) {
                d.dismiss();
            }
        });
        go.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View x) {
                go.setEnabled(false);
                pb.setVisibility(View.VISIBLE);
                pb.setProgress(0);
                etat.setVisibility(View.VISIBLE);
                etat.setText("Téléchargement en cours...");
                final File f = new File(new File(a.getCacheDir(), "apk"), nomFichier);
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            Net.telecharger(url, f, new Net.Progression() {
                                @Override
                                public void maj(final long fait, final long total) {
                                    a.runOnUiThread(new Runnable() {
                                        @Override
                                        public void run() {
                                            if (total > 0) {
                                                pb.setIndeterminate(false);
                                                pb.setProgress((int) (fait * 100 / total));
                                                etat.setText(String.format(Locale.FRANCE,
                                                        "Téléchargement : %d %%  (%.1f sur %.1f Mo)",
                                                        fait * 100 / total, fait / 1048576.0, total / 1048576.0));
                                            } else {
                                                pb.setIndeterminate(true);
                                                etat.setText(String.format(Locale.FRANCE,
                                                        "Téléchargement : %.1f Mo", fait / 1048576.0));
                                            }
                                        }
                                    });
                                }
                            }, new Net.Annule() {
                                @Override
                                public boolean oui() {
                                    return annule[0];
                                }
                            });
                            a.runOnUiThread(new Runnable() {
                                @Override
                                public void run() {
                                    if (annule[0] || a.isFinishing()) {
                                        return;
                                    }
                                    pb.setProgress(100);
                                    etat.setText("Téléchargé. L'installation démarre...");
                                    go.setText("Installer de nouveau");
                                    go.setEnabled(true);
                                    Installer.installer(a, f);
                                }
                            });
                        } catch (final Exception e) {
                            a.runOnUiThread(new Runnable() {
                                @Override
                                public void run() {
                                    if (annule[0] || a.isFinishing()) {
                                        return;
                                    }
                                    pb.setVisibility(View.GONE);
                                    etat.setText("Échec : " + e.getMessage() + ". Vérifiez la connexion puis réessayez.");
                                    go.setText("Réessayer");
                                    go.setEnabled(true);
                                }
                            });
                        }
                    }
                }).start();
            }
        });
        d.show();
    }
}
