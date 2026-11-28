package fr.hadesdray.nexuspilote;

import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

final class Ui {
    static final int BG = 0xFF111418;
    static final int TUILE = 0xFF1E2A38;
    static final int BLEU = 0xFF2563EB;
    static final int GRIS = 0xFF2B3340;
    static final int ROUGE = 0xFFB91C1C;
    static final int VERT = 0xFF15803D;
    static final int INACTIF = 0xFF262B33;
    static final int TEXTE = 0xFFF1F5F9;
    static final int DISCRET = 0xFF94A3B8;

    static float echelle = 1f;

    private Ui() {
    }

    static int dp(Context c, float v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    static GradientDrawable boite(Context c, int couleur, float rayon) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(couleur);
        g.setCornerRadius(dp(c, rayon));
        return g;
    }

    static int eclaircir(int couleur) {
        int r = Color.red(couleur), gr = Color.green(couleur), b = Color.blue(couleur);
        r = r + (255 - r) / 6;
        gr = gr + (255 - gr) / 6;
        b = b + (255 - b) / 6;
        return Color.rgb(r, gr, b);
    }

    static Drawable fond(Context c, int couleur) {
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[]{android.R.attr.state_pressed}, boite(c, eclaircir(couleur), 10));
        s.addState(new int[]{}, boite(c, couleur, 10));
        return s;
    }

    static TextView texte(Context c, String t, float sp, int couleur) {
        TextView v = new TextView(c);
        v.setText(t);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp * echelle);
        v.setTextColor(couleur);
        return v;
    }

    static Button bouton(Context c, String t, int couleur) {
        Button b = new Button(c);
        b.setText(t);
        b.setAllCaps(false);
        b.setTextColor(TEXTE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20 * echelle);
        b.setBackground(fond(c, couleur));
        b.setStateListAnimator(null);
        b.setMinHeight(dp(c, 60));
        b.setMinimumHeight(dp(c, 60));
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setPadding(dp(c, 12), dp(c, 8), dp(c, 12), dp(c, 8));
        return b;
    }

    static void desactiver(Context c, Button b, String t) {
        b.setText(t);
        b.setEnabled(false);
        b.setTextColor(DISCRET);
        b.setBackground(boite(c, INACTIF, 10));
    }

    static EditText champ(Context c, String indice, String desc) {
        EditText e = new EditText(c);
        e.setHint(indice);
        e.setContentDescription(desc);
        e.setHintTextColor(0xFF64748B);
        e.setTextColor(TEXTE);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20 * echelle);
        e.setBackground(boite(c, 0xFF1A2029, 10));
        e.setPadding(dp(c, 14), dp(c, 12), dp(c, 14), dp(c, 12));
        e.setInputType(InputType.TYPE_CLASS_TEXT);
        return e;
    }

    static LinearLayout.LayoutParams lp(Context c, int w, int h, float poids, int marge) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h, poids);
        int m = dp(c, marge);
        p.setMargins(m, m, m, m);
        return p;
    }

    static LinearLayout ligne(Context c, View... vues) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        for (View v : vues) {
            l.addView(v, lp(c, 0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f, 4));
        }
        return l;
    }
}
