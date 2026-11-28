package fr.hadesdray.nexuspilote;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

final class Net {
    interface Progression {
        void maj(long fait, long total);
    }

    interface Annule {
        boolean oui();
    }

    private Net() {
    }

    private static HttpURLConnection ouvrir(String adresse) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(adresse).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        c.setRequestProperty("User-Agent", "NexusPilote");
        return c;
    }

    static String texte(String adresse) throws IOException {
        String u = adresse + (adresse.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis();
        HttpURLConnection c = ouvrir(u);
        try {
            int code = c.getResponseCode();
            if (code != 200) {
                throw new IOException("Erreur " + code);
            }
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            in.close();
            return out.toString("UTF-8");
        } finally {
            c.disconnect();
        }
    }

    static void telecharger(String adresse, File dest, Progression p, Annule stop) throws IOException {
        File dir = dest.getParentFile();
        if (dir != null) {
            dir.mkdirs();
        }
        HttpURLConnection c = ouvrir(adresse);
        try {
            int code = c.getResponseCode();
            if (code != 200) {
                throw new IOException("Erreur " + code);
            }
            long total = c.getContentLength();
            InputStream in = c.getInputStream();
            File tmp = new File(dest.getPath() + ".part");
            FileOutputStream out = new FileOutputStream(tmp);
            byte[] buf = new byte[32768];
            long fait = 0;
            long dernier = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                if (stop != null && stop.oui()) {
                    out.close();
                    in.close();
                    tmp.delete();
                    throw new IOException("Annulé");
                }
                out.write(buf, 0, n);
                fait += n;
                long now = System.currentTimeMillis();
                if (p != null && now - dernier > 150) {
                    dernier = now;
                    p.maj(fait, total);
                }
            }
            out.close();
            in.close();
            if (dest.exists()) {
                dest.delete();
            }
            if (!tmp.renameTo(dest)) {
                throw new IOException("Fichier non enregistré");
            }
            if (p != null) {
                p.maj(fait, total > 0 ? total : fait);
            }
        } finally {
            c.disconnect();
        }
    }
}
