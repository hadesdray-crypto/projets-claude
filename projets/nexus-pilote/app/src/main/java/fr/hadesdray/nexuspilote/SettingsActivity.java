package fr.hadesdray.nexuspilote;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;

public class SettingsActivity extends BaseActivity {
    @Override
    protected String titre() {
        return "Réglages";
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        final Prefs p = new Prefs(this);

        Button voix = Ui.bouton(this, "Choisir la voix", Ui.TUILE);
        voix.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                startActivity(new Intent(SettingsActivity.this, VoiceActivity.class));
            }
        });
        add(voix);

        final Button onoff = Ui.bouton(this, p.voixActive() ? "Voix : activée (toucher pour couper)"
                : "Voix : coupée (toucher pour activer)", Ui.TUILE);
        onoff.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                boolean n = !p.voixActive();
                p.setVoixActive(n);
                if (!n) {
                    Parole.get(SettingsActivity.this).taire();
                }
                onoff.setText(n ? "Voix : activée (toucher pour couper)" : "Voix : coupée (toucher pour activer)");
            }
        });
        add(onoff);

        contenu.addView(Ui.texte(this, "Taille du texte", 20, Ui.DISCRET));
        float t = p.taille();
        Button petit = taille("Petit", 0.85f, t);
        Button normal = taille("Normal", 1f, t);
        Button grand = taille("Grand", 1.25f, t);
        contenu.addView(Ui.ligne(this, petit, normal, grand));

        Button maj = Ui.bouton(this, "Mises à jour", Ui.TUILE);
        maj.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                startActivity(new Intent(SettingsActivity.this, UpdateActivity.class));
            }
        });
        add(maj);
    }

    private void add(Button b) {
        contenu.addView(b, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 6));
    }

    private Button taille(String nom, final float valeur, float courante) {
        Button b = Ui.bouton(this, nom, Math.abs(valeur - courante) < 0.01f ? Ui.BLEU : Ui.GRIS);
        b.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                new Prefs(SettingsActivity.this).setTaille(valeur);
                recreate();
            }
        });
        return b;
    }
}
