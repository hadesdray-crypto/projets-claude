package fr.hadesdray.nexuspilote;

import android.content.Context;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Carnet local : un fichier JSON et un dossier de photos, rien n'est envoye ailleurs. */
final class NoteStore {
    static class Note {
        String id = UUID.randomUUID().toString();
        String titre = "";
        String texte = "";
        String dossier = "";
        String photo = "";
        long date = System.currentTimeMillis();

        String titreAffiche() {
            if (!titre.trim().isEmpty()) {
                return titre.trim();
            }
            String t = texte.trim();
            if (!t.isEmpty()) {
                return t.length() > 40 ? t.substring(0, 40) + "..." : t;
            }
            return "Sans titre";
        }
    }

    private NoteStore() {
    }

    static String formatDate(long d) {
        return new SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.FRANCE).format(new Date(d));
    }

    private static File fichier(Context c) {
        return new File(c.getFilesDir(), "notes.json");
    }

    static File photo(Context c, String nom) {
        return new File(new File(c.getFilesDir(), "photos"), nom);
    }

    static synchronized List<Note> toutes(Context c) {
        List<Note> res = new ArrayList<>();
        File f = fichier(c);
        if (!f.exists()) {
            return res;
        }
        try {
            InputStream in = new FileInputStream(f);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            in.close();
            JSONArray a = new JSONArray(out.toString("UTF-8"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Note n2 = new Note();
                n2.id = o.getString("id");
                n2.titre = o.optString("titre", "");
                n2.texte = o.optString("texte", "");
                n2.dossier = o.optString("dossier", "");
                n2.photo = o.optString("photo", "");
                n2.date = o.optLong("date", 0);
                res.add(n2);
            }
        } catch (Exception e) {
            // fichier abime : liste vide
        }
        return res;
    }

    private static void ecrire(Context c, List<Note> notes) throws Exception {
        JSONArray a = new JSONArray();
        for (Note n : notes) {
            JSONObject o = new JSONObject();
            o.put("id", n.id);
            o.put("titre", n.titre);
            o.put("texte", n.texte);
            o.put("dossier", n.dossier);
            o.put("photo", n.photo);
            o.put("date", n.date);
            a.put(o);
        }
        File tmp = new File(c.getFilesDir(), "notes.json.tmp");
        OutputStream out = new FileOutputStream(tmp);
        out.write(a.toString().getBytes("UTF-8"));
        out.close();
        File f = fichier(c);
        if (f.exists()) {
            f.delete();
        }
        tmp.renameTo(f);
    }

    static synchronized Note trouver(Context c, String id) {
        for (Note n : toutes(c)) {
            if (n.id.equals(id)) {
                return n;
            }
        }
        return null;
    }

    static synchronized void enregistrer(Context c, Note note) throws Exception {
        List<Note> l = toutes(c);
        boolean remplace = false;
        for (int i = 0; i < l.size(); i++) {
            if (l.get(i).id.equals(note.id)) {
                l.set(i, note);
                remplace = true;
                break;
            }
        }
        if (!remplace) {
            l.add(note);
        }
        ecrire(c, l);
    }

    static synchronized void supprimer(Context c, String id) throws Exception {
        List<Note> l = toutes(c);
        for (int i = 0; i < l.size(); i++) {
            if (l.get(i).id.equals(id)) {
                Note n = l.remove(i);
                if (!n.photo.isEmpty()) {
                    photo(c, n.photo).delete();
                }
                break;
            }
        }
        ecrire(c, l);
    }

    static String importerPhoto(Context c, Uri u) throws IOException {
        File dir = new File(c.getFilesDir(), "photos");
        dir.mkdirs();
        String nom = "p" + System.currentTimeMillis() + ".jpg";
        InputStream in = c.getContentResolver().openInputStream(u);
        if (in == null) {
            throw new IOException("Photo illisible");
        }
        OutputStream out = new FileOutputStream(new File(dir, nom));
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
        }
        out.close();
        in.close();
        return nom;
    }
}
