package fr.camping.amitie;

import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionHandler;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * Relais du camping : petit serveur HTTP (sur la tablette de l'accueil) et client (sur les telephones),
 * pour echanger des elements par le Wi-Fi du camping, sans internet ni compte.
 * Java pur : aucune dependance Android, compatible Java 8.
 */
public final class Relais {

    public static final int PORT_DEFAUT = 8765;
    public static final int PORT_DECOUVERTE = 8766;
    public static final int MAX_CORPS = 64 * 1024;
    public static final int MAX_ELEMENTS = 5000;
    private static final int MAX_LECTURE = 500;
    private static final int MAX_OCTETS_LECTURE = 1024 * 1024;
    private static final int DELAI_CLIENT_MS = 4000;
    private static final String QUESTION = "CAMPING-AMITIE?";
    private static final String REPONSE = "CAMPING-AMITIE!";
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final Charset LATIN1 = Charset.forName("ISO-8859-1");

    // ======================================================================
    //  Serveur
    // ======================================================================

    private static final class Element {
        final long seq;
        final String json;
        final String id; // texte JSON de l'identifiant, ou null
        Element(long seq, String json, String id) { this.seq = seq; this.json = json; this.id = id; }
    }

    private final Object verrou = new Object();
    private final ArrayList<Element> elements = new ArrayList<Element>();
    private final Map<String, Long> ids = new HashMap<String, Long>();
    private long derniereSeq = 0;
    private int lignesFichier = 0;
    private File fichier;
    private FileOutputStream sortie;

    private volatile boolean actif = false;
    private int portReel = PORT_DEFAUT;
    private ServerSocket serveur;
    private DatagramSocket decouverte;
    private ThreadPoolExecutor reserve;
    private Thread filAccueil;
    private Thread filDecouverte;

    public synchronized void demarrer(File dossier) throws IOException { demarrer(dossier, PORT_DEFAUT); }

    public synchronized void demarrer(File dossier, int port) throws IOException {
        if (actif) return;
        if (dossier == null) throw new IOException("Dossier manquant");
        if (!dossier.isDirectory() && !dossier.mkdirs()) throw new IOException("Dossier impossible a creer");
        synchronized (verrou) {
            fichier = new File(dossier, "relais.jsonl");
            charger();
        }
        ServerSocket ss = new ServerSocket();
        try {
            ss.setReuseAddress(true);
            ss.bind(new InetSocketAddress(port), 64);
        } catch (IOException e) {
            try { ss.close(); } catch (IOException e2) { }
            fermerFichier();
            throw e;
        }
        serveur = ss;
        portReel = ss.getLocalPort();
        reserve = new ThreadPoolExecutor(8, 8, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<Runnable>(64),
            new ThreadFactory() {
                public Thread newThread(Runnable r) {
                    Thread t = new Thread(r, "relais-requete");
                    t.setDaemon(true);
                    return t;
                }
            },
            new RejectedExecutionHandler() {
                public void rejectedExecution(Runnable r, ThreadPoolExecutor ex) {
                    // trop de monde : la connexion est simplement refusee
                    if (r instanceof Requete) ((Requete) r).fermer();
                }
            });
        actif = true;
        final ServerSocket ssFinal = ss;
        filAccueil = new Thread(new Runnable() {
            public void run() { boucleAccueil(ssFinal); }
        }, "relais-accueil");
        filAccueil.setDaemon(true);
        filAccueil.start();
        // la decouverte est facultative : si le port est pris, le relais marche quand meme (adresse a saisir)
        try {
            DatagramSocket ds = new DatagramSocket(null);
            ds.setReuseAddress(true);
            ds.bind(new InetSocketAddress(PORT_DECOUVERTE));
            decouverte = ds;
            final DatagramSocket dsFinal = ds;
            filDecouverte = new Thread(new Runnable() {
                public void run() { boucleDecouverte(dsFinal); }
            }, "relais-decouverte");
            filDecouverte.setDaemon(true);
            filDecouverte.start();
        } catch (IOException e) {
            decouverte = null;
        }
    }

    public synchronized void arreter() {
        if (!actif) return;
        actif = false;
        try { if (serveur != null) serveur.close(); } catch (IOException e) { }
        if (decouverte != null) decouverte.close();
        if (reserve != null) reserve.shutdownNow();
        try { if (filAccueil != null) filAccueil.join(1000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        try { if (filDecouverte != null) filDecouverte.join(1000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        fermerFichier();
        serveur = null;
        decouverte = null;
    }

    public boolean estActif() { return actif; }

    /** Port TCP reellement utilise. */
    public int port() { return portReel; }

    public int nombre() {
        synchronized (verrou) { return elements.size(); }
    }

    public long derniereSeq() {
        synchronized (verrou) { return derniereSeq; }
    }

    private void boucleAccueil(ServerSocket ss) {
        while (actif) {
            try {
                Socket s = ss.accept();
                try {
                    reserve.execute(new Requete(s));
                } catch (RuntimeException e) {
                    try { s.close(); } catch (IOException e2) { }
                }
            } catch (IOException e) {
                if (!actif) return;
            }
        }
    }

    private void boucleDecouverte(DatagramSocket ds) {
        byte[] tampon = new byte[256];
        while (actif) {
            try {
                DatagramPacket p = new DatagramPacket(tampon, tampon.length);
                ds.receive(p);
                String t = new String(p.getData(), 0, p.getLength(), UTF8).trim();
                if (QUESTION.equals(t)) {
                    byte[] rep = (REPONSE + portReel).getBytes(UTF8);
                    ds.send(new DatagramPacket(rep, rep.length, p.getAddress(), p.getPort()));
                }
            } catch (IOException e) {
                if (!actif) return;
            }
        }
    }

    // ---------- stockage ----------

    private void fermerFichier() {
        synchronized (verrou) {
            if (sortie != null) {
                try { sortie.close(); } catch (IOException e) { }
                sortie = null;
            }
        }
    }

    /** Recharge relais.jsonl (appele sous verrou). */
    private void charger() throws IOException {
        elements.clear();
        ids.clear();
        derniereSeq = 0;
        lignesFichier = 0;
        boolean propre = true;
        if (fichier.exists()) {
            BufferedReader lecteur = new BufferedReader(new InputStreamReader(new FileInputStream(fichier), UTF8));
            try {
                String ligne;
                while ((ligne = lecteur.readLine()) != null) {
                    if (ligne.trim().length() == 0) { propre = false; continue; }
                    try {
                        Analyse a = Analyse.objet(ligne);
                        long seq = Long.parseLong(a.haut.get("seq"));
                        String donnee = a.haut.get("donnee");
                        if (donnee == null) throw new IllegalArgumentException();
                        String id = null;
                        if (donnee.startsWith("{")) id = Analyse.objet(donnee).haut.get("id");
                        if ("null".equals(id)) id = null;
                        elements.add(new Element(seq, a.sortie.toString(), id));
                        if (seq > derniereSeq) derniereSeq = seq;
                        lignesFichier++;
                    } catch (RuntimeException e) {
                        propre = false; // ligne abimee : on l'ignore
                    }
                }
            } finally {
                lecteur.close();
            }
        }
        // les numeros doivent croitre : on retire les anomalies
        ArrayList<Element> gardes = new ArrayList<Element>();
        long dernier = 0;
        for (int i = 0; i < elements.size(); i++) {
            Element e = elements.get(i);
            if (e.seq > dernier) { gardes.add(e); dernier = e.seq; } else propre = false;
        }
        elements.clear();
        elements.addAll(gardes);
        while (elements.size() > MAX_ELEMENTS) { elements.remove(0); propre = false; }
        for (int i = 0; i < elements.size(); i++) {
            Element e = elements.get(i);
            if (e.id != null) ids.put(e.id, Long.valueOf(e.seq));
        }
        if (!propre || !finitParRetour(fichier)) reecrire();
        else {
            sortie = new FileOutputStream(fichier, true);
            lignesFichier = elements.size();
        }
    }

    private static boolean finitParRetour(File f) throws IOException {
        if (!f.exists() || f.length() == 0) return true;
        java.io.RandomAccessFile r = new java.io.RandomAccessFile(f, "r");
        try {
            r.seek(f.length() - 1);
            return r.read() == '\n';
        } finally {
            r.close();
        }
    }

    /** Reecrit tout le fichier avec les elements gardes (sous verrou). */
    private void reecrire() throws IOException {
        if (sortie != null) { try { sortie.close(); } catch (IOException e) { } sortie = null; }
        File tmp = new File(fichier.getParentFile(), "relais.jsonl.tmp");
        FileOutputStream f = new FileOutputStream(tmp, false);
        try {
            for (int i = 0; i < elements.size(); i++) {
                f.write((elements.get(i).json + "\n").getBytes(UTF8));
            }
        } finally {
            f.close();
        }
        if (fichier.exists() && !fichier.delete()) throw new IOException("Fichier du relais impossible a remplacer");
        if (!tmp.renameTo(fichier)) throw new IOException("Fichier du relais impossible a renommer");
        sortie = new FileOutputStream(fichier, true);
        lignesFichier = elements.size();
    }

    /** Enregistre un element ; renvoie son numero (le numero existant si l'identifiant est deja connu). */
    private long enregistrer(String donneeCompacte, String id) throws IOException {
        synchronized (verrou) {
            if (id != null) {
                Long existant = ids.get(id);
                if (existant != null) return existant.longValue();
            }
            long seq = derniereSeq + 1;
            String json = "{\"seq\":" + seq + ",\"recuLe\":" + System.currentTimeMillis() + ",\"donnee\":" + donneeCompacte + "}";
            if (sortie == null) throw new IOException("Relais arrete");
            sortie.write((json + "\n").getBytes(UTF8));
            sortie.flush();
            lignesFichier++;
            derniereSeq = seq;
            elements.add(new Element(seq, json, id));
            if (id != null) ids.put(id, Long.valueOf(seq));
            while (elements.size() > MAX_ELEMENTS) {
                Element vieux = elements.remove(0);
                if (vieux.id != null) {
                    Long s = ids.get(vieux.id);
                    if (s != null && s.longValue() == vieux.seq) ids.remove(vieux.id);
                }
            }
            if (lignesFichier > MAX_ELEMENTS + 1000) reecrire();
            return seq;
        }
    }

    private String lireDepuis(long depuis) {
        synchronized (verrou) {
            int bas = 0, haut = elements.size();
            while (bas < haut) { // premier element de numero > depuis
                int m = (bas + haut) >>> 1;
                if (elements.get(m).seq > depuis) haut = m; else bas = m + 1;
            }
            StringBuilder sb = new StringBuilder();
            int n = 0;
            long dernier = derniereSeq;
            int i = bas;
            for (; i < elements.size() && n < MAX_LECTURE; i++) {
                Element e = elements.get(i);
                if (n > 0 && sb.length() + e.json.length() > MAX_OCTETS_LECTURE) break;
                if (n > 0) sb.append(',');
                sb.append(e.json);
                n++;
            }
            if (i < elements.size()) dernier = elements.get(i - 1).seq; // reponse tronquee : on reprend a partir d'ici
            return "{\"seq\":" + dernier + ",\"elements\":[" + sb + "]}";
        }
    }

    // ---------- requetes HTTP ----------

    private final class Requete implements Runnable {
        private final Socket sock;
        Requete(Socket s) { this.sock = s; }
        void fermer() { try { sock.close(); } catch (IOException e) { } }
        public void run() {
            try {
                traiter(sock);
            } catch (Exception e) {
                // connexion coupee ou illisible : rien a faire
            } finally {
                fermer();
            }
        }
    }

    private void traiter(Socket sock) throws IOException {
        sock.setSoTimeout(5000);
        sock.setTcpNoDelay(true);
        InputStream in = new BufferedInputStream(sock.getInputStream());
        OutputStream out = sock.getOutputStream();
        String entete = lireEntete(in);
        if (entete == null) return;
        String[] lignes = entete.split("\r\n");
        String[] premiere = lignes[0].split(" ");
        if (premiere.length < 2) { repondre(out, 400, "{\"ok\":false,\"erreur\":\"Requete illisible\"}"); return; }
        String methode = premiere[0];
        String cible = premiere[1];
        Map<String, String> en = new HashMap<String, String>();
        for (int i = 1; i < lignes.length; i++) {
            int d = lignes[i].indexOf(':');
            if (d > 0) en.put(lignes[i].substring(0, d).trim().toLowerCase(java.util.Locale.ROOT), lignes[i].substring(d + 1).trim());
        }
        String chemin = cible;
        String requete = "";
        int q = cible.indexOf('?');
        if (q >= 0) { chemin = cible.substring(0, q); requete = cible.substring(q + 1); }

        if (chemin.equals("/ping")) {
            if (!methode.equals("GET")) { repondre(out, 405, "{\"ok\":false,\"erreur\":\"Methode non permise\"}"); return; }
            repondre(out, 200, "{\"ok\":true,\"nom\":\"relais-camping\",\"version\":1,\"seq\":" + derniereSeq() + "}");
        } else if (chemin.equals("/lire")) {
            if (!methode.equals("GET")) { repondre(out, 405, "{\"ok\":false,\"erreur\":\"Methode non permise\"}"); return; }
            long depuis = 0;
            for (String morceau : requete.split("&")) {
                if (morceau.startsWith("depuis=")) {
                    try { depuis = Long.parseLong(morceau.substring(7).trim()); } catch (NumberFormatException e) { depuis = 0; }
                }
            }
            repondre(out, 200, lireDepuis(depuis));
        } else if (chemin.equals("/envoyer")) {
            if (!methode.equals("POST")) { repondre(out, 405, "{\"ok\":false,\"erreur\":\"Methode non permise\"}"); return; }
            String cl = en.get("content-length");
            if (cl == null) { repondre(out, 411, "{\"ok\":false,\"erreur\":\"Taille manquante\"}"); return; }
            long longueur;
            try { longueur = Long.parseLong(cl); } catch (NumberFormatException e) { longueur = -1; }
            if (longueur < 0) { repondre(out, 400, "{\"ok\":false,\"erreur\":\"Taille illisible\"}"); return; }
            if (longueur > MAX_CORPS) {
                vider(in, longueur);
                repondre(out, 413, "{\"ok\":false,\"erreur\":\"Message trop gros\"}");
                return;
            }
            byte[] corps = new byte[(int) longueur];
            int lu = 0;
            while (lu < corps.length) {
                int n = in.read(corps, lu, corps.length - lu);
                if (n < 0) { repondre(out, 400, "{\"ok\":false,\"erreur\":\"Message incomplet\"}"); return; }
                lu += n;
            }
            Analyse a;
            try {
                a = Analyse.objet(new String(corps, UTF8));
            } catch (IllegalArgumentException e) {
                repondre(out, 400, "{\"ok\":false,\"erreur\":\"" + echapper(e.getMessage()) + "\"}");
                return;
            }
            String id = a.haut.get("id");
            if ("null".equals(id)) id = null;
            long seq;
            try {
                seq = enregistrer(a.sortie.toString(), id);
            } catch (IOException e) {
                repondre(out, 500, "{\"ok\":false,\"erreur\":\"Enregistrement impossible\"}");
                return;
            }
            repondre(out, 200, "{\"ok\":true,\"seq\":" + seq + "}");
        } else {
            repondre(out, 404, "{\"ok\":false,\"erreur\":\"Adresse inconnue\"}");
        }
    }

    /** Lit l'entete HTTP jusqu'a la ligne vide ; null si la connexion est vide. */
    private static String lireEntete(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int etat = 0; // avancement dans \r\n\r\n
        while (true) {
            int c = in.read();
            if (c < 0) return b.size() == 0 ? null : b.toString("ISO-8859-1");
            b.write(c);
            if (b.size() > 16 * 1024) throw new IOException("Entete trop long");
            if (c == '\r' && (etat == 0 || etat == 2)) etat++;
            else if (c == '\n' && (etat == 1 || etat == 3)) etat++;
            else etat = (c == '\r') ? 1 : 0;
            if (etat == 4) {
                String t = b.toString("ISO-8859-1");
                return t.substring(0, t.length() - 4);
            }
        }
    }

    /** Lit et jette un corps trop gros (jusqu'a 2 Mo) pour que le client recoive bien la reponse. */
    private static void vider(InputStream in, long longueur) {
        long reste = Math.min(longueur, 2L * 1024 * 1024);
        byte[] t = new byte[8192];
        try {
            while (reste > 0) {
                int n = in.read(t, 0, (int) Math.min(t.length, reste));
                if (n < 0) return;
                reste -= n;
            }
        } catch (IOException e) { }
    }

    private static String texteEtat(int code) {
        switch (code) {
            case 200: return "OK";
            case 400: return "Bad Request";
            case 404: return "Not Found";
            case 405: return "Method Not Allowed";
            case 411: return "Length Required";
            case 413: return "Payload Too Large";
            default: return "Internal Server Error";
        }
    }

    private static void repondre(OutputStream out, int code, String json) throws IOException {
        byte[] corps = json.getBytes(UTF8);
        String tete = "HTTP/1.1 " + code + " " + texteEtat(code) + "\r\n"
            + "Content-Type: application/json; charset=utf-8\r\n"
            + "Content-Length: " + corps.length + "\r\n"
            + "Cache-Control: no-store\r\n"
            + "Connection: close\r\n\r\n";
        out.write(tete.getBytes(LATIN1));
        out.write(corps);
        out.flush();
    }

    private static String echapper(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') sb.append('\\').append(c);
            else if (c < 0x20) sb.append(' ');
            else sb.append(c);
        }
        return sb.toString();
    }

    // ---------- petit analyseur JSON : verifie, compacte, releve les champs du premier niveau ----------

    static final class Analyse {
        private final String s;
        private int p = 0;
        final StringBuilder sortie = new StringBuilder();
        /** Champs du premier niveau : nom -> texte JSON compact de la valeur. */
        final Map<String, String> haut = new HashMap<String, String>();

        private Analyse(String s) { this.s = s; }

        static Analyse objet(String texte) {
            Analyse a = new Analyse(texte);
            a.blancs();
            if (a.p >= texte.length() || texte.charAt(a.p) != '{') throw new IllegalArgumentException("Le contenu doit etre un objet JSON");
            a.valeur(0);
            a.blancs();
            if (a.p != texte.length()) throw new IllegalArgumentException("Texte en trop apres l'objet JSON");
            return a;
        }

        private IllegalArgumentException erreur() { return new IllegalArgumentException("JSON invalide pres du caractere " + p); }

        private void blancs() {
            while (p < s.length()) {
                char c = s.charAt(p);
                if (c == ' ' || c == '\t' || c == '\n' || c == '\r') p++; else break;
            }
        }

        private char voir() {
            if (p >= s.length()) throw erreur();
            return s.charAt(p);
        }

        private void valeur(int profondeur) {
            if (profondeur > 64) throw new IllegalArgumentException("JSON trop imbrique");
            char c = voir();
            if (c == '{') objetInterne(profondeur);
            else if (c == '[') tableau(profondeur);
            else if (c == '"') chaine();
            else if (c == 't') mot("true");
            else if (c == 'f') mot("false");
            else if (c == 'n') mot("null");
            else nombre();
        }

        private void mot(String m) {
            if (!s.startsWith(m, p)) throw erreur();
            p += m.length();
            sortie.append(m);
        }

        private void nombre() {
            int debut = p;
            if (p < s.length() && s.charAt(p) == '-') p++;
            if (p >= s.length()) throw erreur();
            if (s.charAt(p) == '0') p++;
            else if (s.charAt(p) >= '1' && s.charAt(p) <= '9') { while (p < s.length() && s.charAt(p) >= '0' && s.charAt(p) <= '9') p++; }
            else throw erreur();
            if (p < s.length() && s.charAt(p) == '.') {
                p++;
                int d = p;
                while (p < s.length() && s.charAt(p) >= '0' && s.charAt(p) <= '9') p++;
                if (p == d) throw erreur();
            }
            if (p < s.length() && (s.charAt(p) == 'e' || s.charAt(p) == 'E')) {
                p++;
                if (p < s.length() && (s.charAt(p) == '+' || s.charAt(p) == '-')) p++;
                int d = p;
                while (p < s.length() && s.charAt(p) >= '0' && s.charAt(p) <= '9') p++;
                if (p == d) throw erreur();
            }
            sortie.append(s, debut, p);
        }

        /** Lit une chaine, la recopie telle quelle dans la sortie, et renvoie son contenu decode. */
        private String chaine() {
            int debut = p;
            StringBuilder v = new StringBuilder();
            p++; // guillemet ouvrant
            while (true) {
                if (p >= s.length()) throw erreur();
                char c = s.charAt(p);
                if (c == '"') { p++; break; }
                if (c < 0x20) throw erreur();
                if (c == '\\') {
                    p++;
                    if (p >= s.length()) throw erreur();
                    char e = s.charAt(p);
                    switch (e) {
                        case '"': v.append('"'); break;
                        case '\\': v.append('\\'); break;
                        case '/': v.append('/'); break;
                        case 'b': v.append('\b'); break;
                        case 'f': v.append('\f'); break;
                        case 'n': v.append('\n'); break;
                        case 'r': v.append('\r'); break;
                        case 't': v.append('\t'); break;
                        case 'u':
                            if (p + 4 >= s.length()) throw erreur();
                            int code = 0;
                            for (int k = 1; k <= 4; k++) {
                                int h = Character.digit(s.charAt(p + k), 16);
                                if (h < 0) throw erreur();
                                code = code * 16 + h;
                            }
                            v.append((char) code);
                            p += 4;
                            break;
                        default: throw erreur();
                    }
                    p++;
                } else {
                    v.append(c);
                    p++;
                }
            }
            sortie.append(s, debut, p);
            return v.toString();
        }

        private void tableau(int profondeur) {
            sortie.append('[');
            p++;
            blancs();
            if (voir() == ']') { p++; sortie.append(']'); return; }
            while (true) {
                blancs();
                valeur(profondeur + 1);
                blancs();
                char c = voir();
                p++;
                if (c == ',') sortie.append(',');
                else if (c == ']') { sortie.append(']'); return; }
                else { p--; throw erreur(); }
            }
        }

        private void objetInterne(int profondeur) {
            sortie.append('{');
            p++;
            blancs();
            if (voir() == '}') { p++; sortie.append('}'); return; }
            while (true) {
                blancs();
                if (voir() != '"') throw erreur();
                String cle = chaine();
                blancs();
                if (voir() != ':') throw erreur();
                p++;
                sortie.append(':');
                int debut = sortie.length();
                blancs();
                valeur(profondeur + 1);
                if (profondeur == 0 && !haut.containsKey(cle)) haut.put(cle, sortie.substring(debut));
                blancs();
                char c = voir();
                p++;
                if (c == ',') sortie.append(',');
                else if (c == '}') { sortie.append('}'); return; }
                else { p--; throw erreur(); }
            }
        }
    }

    // ======================================================================
    //  Client (methodes statiques)
    // ======================================================================

    public static String ping(String ip, int port) throws IOException {
        return appeler(ip, port, "GET", "/ping", null);
    }

    public static String lire(String ip, int port, long depuis) throws IOException {
        return appeler(ip, port, "GET", "/lire?depuis=" + depuis, null);
    }

    public static String envoyer(String ip, int port, String json) throws IOException {
        return appeler(ip, port, "POST", "/envoyer", json);
    }

    private static String appeler(String ip, int port, String methode, String chemin, String corps) throws IOException {
        long limite = System.currentTimeMillis() + 3L * DELAI_CLIENT_MS;
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress(ip, port), DELAI_CLIENT_MS);
            s.setSoTimeout(DELAI_CLIENT_MS);
            s.setTcpNoDelay(true);
            byte[] octets = corps == null ? new byte[0] : corps.getBytes(UTF8);
            StringBuilder tete = new StringBuilder();
            tete.append(methode).append(' ').append(chemin).append(" HTTP/1.1\r\n");
            tete.append("Host: ").append(ip).append(':').append(port).append("\r\n");
            tete.append("Connection: close\r\n");
            if (corps != null) {
                tete.append("Content-Type: application/json; charset=utf-8\r\n");
                tete.append("Content-Length: ").append(octets.length).append("\r\n");
            }
            tete.append("\r\n");
            OutputStream out = s.getOutputStream();
            out.write(tete.toString().getBytes(LATIN1));
            out.write(octets);
            out.flush();

            InputStream in = s.getInputStream();
            ByteArrayOutputStream tout = new ByteArrayOutputStream();
            byte[] t = new byte[8192];
            while (true) {
                int n = in.read(t);
                if (n < 0) break;
                tout.write(t, 0, n);
                if (tout.size() > 8 * 1024 * 1024) throw new IOException("Reponse trop grosse");
                if (System.currentTimeMillis() > limite) throw new IOException("Delai depasse");
            }
            byte[] rep = tout.toByteArray();
            int fin = -1;
            for (int i = 0; i + 3 < rep.length; i++) {
                if (rep[i] == '\r' && rep[i + 1] == '\n' && rep[i + 2] == '\r' && rep[i + 3] == '\n') { fin = i; break; }
            }
            if (fin < 0) throw new IOException("Reponse incomplete");
            String entete = new String(rep, 0, fin, LATIN1);
            String[] mots = entete.split("\r\n")[0].split(" ");
            int code;
            try { code = Integer.parseInt(mots[1]); } catch (RuntimeException e) { throw new IOException("Reponse illisible"); }
            String texte = new String(rep, fin + 4, rep.length - fin - 4, UTF8);
            if (code != 200) throw new IOException("Erreur " + code + " : " + texte);
            return texte;
        } finally {
            try { s.close(); } catch (IOException e) { }
        }
    }

    /** Cherche les relais du reseau (diffusion UDP) pendant dureeMs ; renvoie les adresses qui repondent. */
    public static List<String> decouvrir(int dureeMs) throws IOException {
        List<String> trouves = new ArrayList<String>();
        Set<String> cibles = new LinkedHashSet<String>();
        cibles.add("255.255.255.255");
        cibles.add("127.0.0.1");
        try {
            Enumeration<NetworkInterface> ifs = NetworkInterface.getNetworkInterfaces();
            while (ifs != null && ifs.hasMoreElements()) {
                NetworkInterface ni = ifs.nextElement();
                try {
                    if (!ni.isUp() || ni.isLoopback()) continue;
                } catch (IOException e) { continue; }
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    InetAddress b = ia.getBroadcast();
                    if (b instanceof Inet4Address) cibles.add(b.getHostAddress());
                }
            }
        } catch (IOException e) { }
        DatagramSocket ds = new DatagramSocket();
        try {
            ds.setBroadcast(true);
            byte[] question = QUESTION.getBytes(UTF8);
            long fin = System.currentTimeMillis() + Math.max(100, dureeMs);
            boolean secondEnvoi = false;
            long milieu = System.currentTimeMillis() + Math.max(100, dureeMs) / 2;
            byte[] tampon = new byte[256];
            boolean premier = true;
            while (true) {
                long maintenant = System.currentTimeMillis();
                if (maintenant >= fin) break;
                if (premier || (!secondEnvoi && maintenant >= milieu)) {
                    if (!premier) secondEnvoi = true;
                    premier = false;
                    for (String c : cibles) {
                        try {
                            ds.send(new DatagramPacket(question, question.length, InetAddress.getByName(c), PORT_DECOUVERTE));
                        } catch (IOException e) { }
                    }
                }
                ds.setSoTimeout((int) Math.max(1, Math.min(200, fin - maintenant)));
                try {
                    DatagramPacket p = new DatagramPacket(tampon, tampon.length);
                    ds.receive(p);
                    String t = new String(p.getData(), 0, p.getLength(), UTF8).trim();
                    if (t.startsWith(REPONSE)) {
                        String a = p.getAddress().getHostAddress();
                        if (!trouves.contains(a)) trouves.add(a);
                    }
                } catch (SocketTimeoutException e) { }
            }
        } finally {
            ds.close();
        }
        return trouves;
    }

    /** Adresses IPv4 privees de cet appareil (Wi-Fi, point d'acces...). */
    public static List<String> adressesLocales() {
        List<String> res = new ArrayList<String>();
        try {
            Enumeration<NetworkInterface> ifs = NetworkInterface.getNetworkInterfaces();
            if (ifs == null) return res;
            for (NetworkInterface ni : Collections.list(ifs)) {
                try {
                    if (!ni.isUp() || ni.isLoopback()) continue;
                } catch (IOException e) { continue; }
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress() && !res.contains(a.getHostAddress())) res.add(a.getHostAddress());
                }
            }
        } catch (IOException e) { }
        return res;
    }
}
