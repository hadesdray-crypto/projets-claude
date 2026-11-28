package fr.hadesdray.nexuspilote;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;

public class NoteEditActivity extends BaseActivity {
    private static final int CODE_PHOTO = 22;
    private NoteStore.Note note;
    private boolean existe;
    private boolean fini;
    private EditText titre;
    private EditText dossier;
    private EditText texte;
    private ImageView vignette;

    @Override
    protected String titre() {
        return "Note";
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        String id = getIntent().getStringExtra("id");
        NoteStore.Note n = id == null ? null : NoteStore.trouver(this, id);
        existe = n != null;
        note = n != null ? n : new NoteStore.Note();
        if (!existe) {
            String d = getIntent().getStringExtra("dossier");
            note.dossier = d == null ? "" : d;
        }

        Button enreg = Ui.bouton(this, "Enregistrer", Ui.BLEU);
        enreg.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (enregistrer()) {
                    Toast.makeText(NoteEditActivity.this, "Note enregistrée.", Toast.LENGTH_SHORT).show();
                    fini = true;
                    finish();
                }
            }
        });
        Button part = Ui.bouton(this, "Partager", Ui.GRIS);
        part.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                partager();
            }
        });
        Button supp = Ui.bouton(this, "Supprimer", Ui.ROUGE);
        supp.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                confirmerSuppression();
            }
        });
        contenu.addView(Ui.ligne(this, enreg, part, supp));

        titre = Ui.champ(this, "Titre (pour renommer, changez-le ici)", "champ-titre");
        titre.setText(note.titre);
        contenu.addView(titre, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));

        dossier = Ui.champ(this, "Dossier (ex. Claude, Idées)", "champ-dossier");
        dossier.setText(note.dossier);
        Button choix = Ui.bouton(this, "Dossiers", Ui.GRIS);
        choix.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                choisirDossier();
            }
        });
        LinearLayout ld = new LinearLayout(this);
        ld.setGravity(Gravity.CENTER_VERTICAL);
        ld.addView(dossier, Ui.lp(this, 0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f, 4));
        ld.addView(choix, Ui.lp(this, ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));
        contenu.addView(ld);

        Button coller = Ui.bouton(this, "Coller", Ui.GRIS);
        coller.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                coller();
            }
        });
        Button photo = Ui.bouton(this, existe && !note.photo.isEmpty() ? "Changer la photo" : "Ajouter une photo", Ui.GRIS);
        photo.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.setType("image/*");
                    startActivityForResult(Intent.createChooser(i, "Choisir une photo"), CODE_PHOTO);
                } catch (Exception e) {
                    Toast.makeText(NoteEditActivity.this, "Aucune galerie trouvée.", Toast.LENGTH_LONG).show();
                }
            }
        });
        contenu.addView(Ui.ligne(this, coller, photo));

        texte = Ui.champ(this, "Écrivez ou collez ici", "champ-texte");
        texte.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        texte.setGravity(Gravity.TOP | Gravity.START);
        texte.setMinLines(7);
        texte.setText(note.texte);
        contenu.addView(texte, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));

        vignette = new ImageView(this);
        vignette.setAdjustViewBounds(true);
        contenu.addView(vignette, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));
        montrerPhoto();
    }

    private void montrerPhoto() {
        if (note.photo.isEmpty()) {
            vignette.setVisibility(View.GONE);
            return;
        }
        try {
            File f = NoteStore.photo(this, note.photo);
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getPath(), o);
            int s = 1;
            while (o.outWidth / s > 1000) {
                s *= 2;
            }
            o = new BitmapFactory.Options();
            o.inSampleSize = s;
            Bitmap bm = BitmapFactory.decodeFile(f.getPath(), o);
            if (bm != null) {
                vignette.setImageBitmap(bm);
                vignette.setVisibility(View.VISIBLE);
            }
        } catch (Throwable t) {
            vignette.setVisibility(View.GONE);
        }
    }

    private boolean enregistrer() {
        String t = titre.getText().toString();
        String x = texte.getText().toString();
        String d = dossier.getText().toString().trim();
        if (!existe && t.trim().isEmpty() && x.trim().isEmpty() && note.photo.isEmpty()) {
            return true; // rien a garder
        }
        note.titre = t;
        note.texte = x;
        note.dossier = d;
        if (!existe) {
            note.date = System.currentTimeMillis();
        }
        try {
            NoteStore.enregistrer(this, note);
            existe = true;
            return true;
        } catch (Exception e) {
            Toast.makeText(this, "Enregistrement impossible : " + e.getMessage(), Toast.LENGTH_LONG).show();
            return false;
        }
    }

    @Override
    public void onBackPressed() {
        if (!fini) {
            enregistrer();
            fini = true;
        }
        super.onBackPressed();
    }

    private void coller() {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm == null || !cm.hasPrimaryClip() || cm.getPrimaryClip().getItemCount() == 0) {
            Toast.makeText(this, "Rien à coller : copiez d'abord un texte.", Toast.LENGTH_SHORT).show();
            return;
        }
        CharSequence c = cm.getPrimaryClip().getItemAt(0).coerceToText(this);
        if (c == null || c.length() == 0) {
            Toast.makeText(this, "Rien à coller : copiez d'abord un texte.", Toast.LENGTH_SHORT).show();
            return;
        }
        int pos = Math.max(0, texte.getSelectionStart());
        texte.getText().insert(pos, c);
    }

    private void choisirDossier() {
        TreeSet<String> set = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        for (NoteStore.Note n : NoteStore.toutes(this)) {
            if (!n.dossier.isEmpty()) {
                set.add(n.dossier);
            }
        }
        if (set.isEmpty()) {
            Toast.makeText(this, "Aucun dossier pour le moment : écrivez un nom dans la case.", Toast.LENGTH_SHORT).show();
            return;
        }
        final List<String> noms = new ArrayList<>(set);
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Choisir un dossier")
                .setItems(noms.toArray(new String[0]), new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int which) {
                        dossier.setText(noms.get(which));
                    }
                }).show();
    }

    private void confirmerSuppression() {
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Supprimer cette note ?")
                .setMessage("Elle sera effacée définitivement de la tablette.")
                .setNegativeButton("Annuler", null)
                .setPositiveButton("Oui, supprimer", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        try {
                            if (existe) {
                                NoteStore.supprimer(NoteEditActivity.this, note.id);
                            }
                        } catch (Exception e) {
                            Toast.makeText(NoteEditActivity.this, "Suppression impossible.", Toast.LENGTH_LONG).show();
                            return;
                        }
                        fini = true;
                        finish();
                    }
                }).show();
    }

    private void partager() {
        String t = titre.getText().toString().trim();
        String corps = (t.isEmpty() ? "" : t + "\n\n") + texte.getText().toString();
        Intent i = new Intent(Intent.ACTION_SEND);
        i.putExtra(Intent.EXTRA_SUBJECT, t.isEmpty() ? "Note" : t);
        i.putExtra(Intent.EXTRA_TEXT, corps);
        if (!note.photo.isEmpty() && NoteStore.photo(this, note.photo).exists()) {
            Uri u = FileProvider.getUriForFile(this, getPackageName() + ".fichiers",
                    NoteStore.photo(this, note.photo));
            i.setType("image/jpeg");
            i.putExtra(Intent.EXTRA_STREAM, u);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } else {
            i.setType("text/plain");
        }
        try {
            startActivity(Intent.createChooser(i, "Partager la note"));
        } catch (Exception e) {
            Toast.makeText(this, "Aucune application pour partager.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int code, int res, Intent data) {
        super.onActivityResult(code, res, data);
        if (code == CODE_PHOTO && res == RESULT_OK && data != null && data.getData() != null) {
            try {
                String nouv = NoteStore.importerPhoto(this, data.getData());
                if (!note.photo.isEmpty()) {
                    NoteStore.photo(this, note.photo).delete();
                }
                note.photo = nouv;
                montrerPhoto();
            } catch (Exception e) {
                Toast.makeText(this, "Photo impossible à ajouter.", Toast.LENGTH_LONG).show();
            }
        }
    }
}
