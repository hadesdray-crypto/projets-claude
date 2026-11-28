package fr.hadesdray.nexuspilote;

import android.app.Activity;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

abstract class BaseActivity extends Activity {
    protected LinearLayout contenu;

    protected abstract String titre();

    protected boolean defilant() {
        return true;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Ui.echelle = new Prefs(this).taille();
        LinearLayout racine = new LinearLayout(this);
        racine.setOrientation(LinearLayout.VERTICAL);
        racine.setBackgroundColor(Ui.BG);

        LinearLayout entete = new LinearLayout(this);
        entete.setOrientation(LinearLayout.HORIZONTAL);
        entete.setGravity(Gravity.CENTER_VERTICAL);
        entete.setPadding(Ui.dp(this, 16), Ui.dp(this, 8), Ui.dp(this, 12), Ui.dp(this, 4));
        TextView t = Ui.texte(this, titre(), 26, Ui.TEXTE);
        t.setTypeface(null, Typeface.BOLD);
        entete.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button q = Ui.bouton(this, "?", Ui.GRIS);
        q.setTextSize(16);
        q.setMinHeight(0);
        q.setMinimumHeight(0);
        q.setPadding(0, 0, 0, 0);
        q.setContentDescription("Signaler une erreur");
        q.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Signalement.signaler(BaseActivity.this, titre());
            }
        });
        entete.addView(q, new LinearLayout.LayoutParams(Ui.dp(this, 40), Ui.dp(this, 40)));
        racine.addView(entete, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        contenu = new LinearLayout(this);
        contenu.setOrientation(LinearLayout.VERTICAL);
        contenu.setPadding(Ui.dp(this, 12), Ui.dp(this, 4), Ui.dp(this, 12), Ui.dp(this, 12));
        if (defilant()) {
            ScrollView sv = new ScrollView(this);
            sv.setFillViewport(true);
            sv.addView(contenu, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT));
            racine.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        } else {
            racine.addView(contenu, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        }
        setContentView(racine);
    }
}
