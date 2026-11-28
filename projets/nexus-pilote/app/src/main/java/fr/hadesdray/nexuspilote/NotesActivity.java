package fr.hadesdray.nexuspilote;

import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.TreeSet;

public class NotesActivity extends BaseActivity {
    private static final int CODE_PHOTO = 21;
    private int tri = 0; // 0 date, 1 nom, 2 dossier
    private String filtreDossier = "";
    private EditText recherche;
    private Button boutonTri;
    private Button boutonDossier;
    private LinearLayout liste;

    @Override
    protected String titre() {
        return "Mes notes";
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Button nouvelle = Ui.bouton(this, "Nouvelle note", Ui.BLEU);
        nouvelle.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Intent i = new Intent(NotesActivity.this, NoteEditActivity.class);
                i.putExtra("dossier", filtreDossier);
                startActivity(i);
            }
        });
        Button photo = Ui.bouton(this, "Ajouter une photo", Ui.GRIS);
        photo.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                choisirPhoto();
            }
        });
        contenu.addView(Ui.ligne(this, nouvelle, photo));

        recherche = Ui.champ(this, "Rechercher une note", "champ-recherche");
        recherche.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b2, int c) {
            }

            public void onTextChanged(CharSequence s, int a, int b2, int c) {
            }

            public void afterTextChanged(Editable e) {
                afficher();
            }
        });
        contenu.addView(recherche, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));

        boutonTri = Ui.bouton(this, "", Ui.GRIS);
        boutonTri.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                tri = (tri + 1) % 3;
                afficher();
            }
        });
        boutonDossier = Ui.bouton(this, "", Ui.GRIS);
        boutonDossier.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                choisirDossier();
            }
        });
        contenu.addView(Ui.ligne(this, boutonTri, boutonDossier));

        Button export = Ui.bouton(this, "Tout partager ou exporter", Ui.GRIS);
        export.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                toutExporter();
            }
        });
        contenu.addView(export, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));

        liste = new LinearLayout(this);
        liste.setOrientation(LinearLayout.VERTICAL);
        contenu.addView(liste, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    @Override
    protected void onResume() {
        super.onResume();
        afficher();
    }

    private String nomTri() {
        return tri == 0 ? "date" : tri == 1 ? "nom" : "dossier";
    }

    private void afficher() {
        boutonTri.setText("Trier par : " + nomTri());
        boutonDossier.setText(filtreDossier.isEmpty() ? "Dossier : tous" : "Dossier : " + filtreDossier);
        liste.removeAllViews();
        final String q = recherche.getText().toString().trim().toLowerCase(Locale.FRANCE);
        List<NoteStore.Note> l = new ArrayList<>();
        for (NoteStore.Note n : NoteStore.toutes(this)) {
            if (!filtreDossier.isEmpty() && !filtreDossier.equals(n.dossier)) {
                continue;
            }
            if (!q.isEmpty() && !(n.titreAffiche().toLowerCase(Locale.FRANCE).contains(q)
                    || n.texte.toLowerCase(Locale.FRANCE).contains(q)
                    || n.dossier.toLowerCase(Locale.FRANCE).contains(q))) {
                continue;
            }
            l.add(n);
        }
        final int mode = tri;
        Collections.sort(l, new Comparator<NoteStore.Note>() {
            @Override
            public int compare(NoteStore.Note a, NoteStore.Note c) {
                if (mode == 0) {
                    return Long.compare(c.date, a.date);
                }
                if (mode == 1) {
                    return a.titreAffiche().compareToIgnoreCase(c.titreAffiche());
                }
                int d = a.dossier.compareToIgnoreCase(c.dossier);
                return d != 0 ? d : a.titreAffiche().compareToIgnoreCase(c.titreAffiche());
            }
        });
        if (l.isEmpty()) {
            liste.addView(Ui.texte(this, "Aucune note pour le moment. Touchez « Nouvelle note » pour en écrire une, "
                    + "ou collez-y un message copié depuis Claude ou Telegram.", 18, Ui.DISCRET));
            return;
        }
        for (final NoteStore.Note n : l) {
            LinearLayout carte = new LinearLayout(this);
            carte.setOrientation(LinearLayout.VERTICAL);
            carte.setBackground(Ui.fond(this, Ui.TUILE));
            carte.setPadding(Ui.dp(this, 14), Ui.dp(this, 10), Ui.dp(this, 14), Ui.dp(this, 10));
            TextView t = Ui.texte(this, n.titreAffiche(), 21, Ui.TEXTE);
            t.setTypeface(null, Typeface.BOLD);
            t.setMaxLines(2);
            carte.addView(t);
            String sous = (n.dossier.isEmpty() ? "Sans dossier" : n.dossier) + "  -  " + NoteStore.formatDate(n.date)
                    + (n.photo.isEmpty() ? "" : "  -  avec photo");
            carte.addView(Ui.texte(this, sous, 15, Ui.DISCRET));
            carte.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    Intent i = new Intent(NotesActivity.this, NoteEditActivity.class);
                    i.putExtra("id", n.id);
                    startActivity(i);
                }
            });
            liste.addView(carte, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));
        }
    }

    private void choisirDossier() {
        TreeSet<String> set = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        for (NoteStore.Note n : NoteStore.toutes(this)) {
            if (!n.dossier.isEmpty()) {
                set.add(n.dossier);
            }
        }
        final List<String> noms = new ArrayList<>(set);
        List<String> choix = new ArrayList<>();
        choix.add("Tous les dossiers");
        choix.addAll(noms);
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Choisir un dossier")
                .setItems(choix.toArray(new String[0]), new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int which) {
                        filtreDossier = which == 0 ? "" : noms.get(which - 1);
                        afficher();
                    }
                }).show();
    }

    private void choisirPhoto() {
        try {
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.setType("image/*");
            startActivityForResult(Intent.createChooser(i, "Choisir une photo"), CODE_PHOTO);
        } catch (Exception e) {
            Toast.makeText(this, "Aucune galerie trouvée sur cette tablette.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int code, int res, Intent data) {
        super.onActivityResult(code, res, data);
        if (code == CODE_PHOTO && res == RESULT_OK && data != null && data.getData() != null) {
            try {
                Uri u = data.getData();
                NoteStore.Note n = new NoteStore.Note();
                n.photo = NoteStore.importerPhoto(this, u);
                n.titre = "Photo du " + NoteStore.formatDate(n.date);
                n.dossier = filtreDossier;
                NoteStore.enregistrer(this, n);
                Toast.makeText(this, "Photo ajoutée aux notes.", Toast.LENGTH_SHORT).show();
                afficher();
            } catch (Exception e) {
                Toast.makeText(this, "Photo impossible à ajouter.", Toast.LENGTH_LONG).show();
            }
        }
    }

    private void toutExporter() {
        StringBuilder sb = new StringBuilder();
        for (NoteStore.Note n : NoteStore.toutes(this)) {
            sb.append("== ").append(n.titreAffiche()).append(" ==\n");
            sb.append("Dossier : ").append(n.dossier.isEmpty() ? "aucun" : n.dossier)
                    .append("  -  ").append(NoteStore.formatDate(n.date)).append("\n");
            sb.append(n.texte).append("\n\n");
        }
        if (sb.length() == 0) {
            Toast.makeText(this, "Rien à exporter pour le moment.", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("text/plain");
        i.putExtra(Intent.EXTRA_SUBJECT, "Mes notes");
        i.putExtra(Intent.EXTRA_TEXT, sb.toString());
        try {
            startActivity(Intent.createChooser(i, "Partager mes notes"));
        } catch (Exception e) {
            Toast.makeText(this, "Aucune application pour partager.", Toast.LENGTH_LONG).show();
        }
    }
}
