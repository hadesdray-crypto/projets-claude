package fr.hadesdray.nexuspilote;

import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.TextView;

public class UpdateActivity extends BaseActivity {
    private TextView etat;
    private Button verif;

    @Override
    protected String titre() {
        return "Mises à jour";
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        contenu.addView(Ui.texte(this, "Version actuelle : " + BuildConfig.VERSION_NAME
                + " (numéro " + BuildConfig.VERSION_CODE + ")", 22, Ui.TEXTE));
        verif = Ui.bouton(this, "Vérifier maintenant", Ui.BLEU);
        verif.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                verifier();
            }
        });
        contenu.addView(verif, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 10));
        etat = Ui.texte(this, "", 19, Ui.DISCRET);
        contenu.addView(etat);

        // Entree pour tester la fenetre de mise a jour sans reseau
        int fauxCode = getIntent().getIntExtra("test_code", 0);
        if (fauxCode > 0) {
            MiseAJour.Info i = new MiseAJour.Info();
            i.code = fauxCode;
            i.nom = "test";
            i.apk = "https://invalid.example/nexus-pilote.apk";
            String ch = getIntent().getStringExtra("test_changements");
            if (ch != null) {
                for (String s : ch.split("\\|")) {
                    i.changements.add(s);
                }
            }
            MiseAJour.fenetre(this, i);
        }
    }

    private void verifier() {
        verif.setEnabled(false);
        etat.setText("Vérification en cours...");
        new Thread(new Runnable() {
            @Override
            public void run() {
                String msg;
                MiseAJour.Info trouvee = null;
                try {
                    MiseAJour.Info i = MiseAJour.lire();
                    if (MiseAJour.plusRecente(i)) {
                        trouvee = i;
                        msg = "Une nouvelle version existe : " + i.nom;
                    } else {
                        msg = "Vous avez déjà la dernière version.";
                    }
                } catch (Exception e) {
                    msg = "Impossible de vérifier : pas de connexion, ou aucune version publiée.";
                }
                final String m = msg;
                final MiseAJour.Info t = trouvee;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        etat.setText(m);
                        verif.setEnabled(true);
                        if (t != null && !isFinishing()) {
                            MiseAJour.fenetre(UpdateActivity.this, t);
                        }
                    }
                });
            }
        }).start();
    }
}
