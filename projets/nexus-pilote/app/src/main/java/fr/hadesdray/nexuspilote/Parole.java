package fr.hadesdray.nexuspilote;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Voix de synthese Android, partagee par tous les ecrans. */
final class Parole implements TextToSpeech.OnInitListener {
    private static Parole inst;

    static synchronized Parole get(Context c) {
        if (inst == null) {
            inst = new Parole(c.getApplicationContext());
        }
        return inst;
    }

    private final Context ctx;
    private TextToSpeech tts;
    private volatile boolean pret;

    private Parole(Context c) {
        ctx = c;
        try {
            tts = new TextToSpeech(c, this);
        } catch (Throwable t) {
            tts = null;
        }
    }

    @Override
    public void onInit(int status) {
        pret = status == TextToSpeech.SUCCESS && tts != null;
        if (pret) {
            appliquerReglages();
        }
    }

    boolean pret() {
        return pret;
    }

    void appliquerReglages() {
        Prefs p = new Prefs(ctx);
        appliquer(p.voix(), p.aigus(), p.vitesse());
    }

    void appliquer(String nom, float aigus, float vitesse) {
        if (!pret) {
            return;
        }
        try {
            boolean trouve = false;
            if (nom != null && !nom.isEmpty()) {
                Set<Voice> vs = tts.getVoices();
                if (vs != null) {
                    for (Voice v : vs) {
                        if (v.getName().equals(nom)) {
                            tts.setVoice(v);
                            trouve = true;
                            break;
                        }
                    }
                }
            }
            if (!trouve) {
                tts.setLanguage(Locale.FRANCE);
            }
            tts.setPitch(aigus);
            tts.setSpeechRate(vitesse);
        } catch (Throwable t) {
            // moteur de voix absent ou capricieux : on ne plante pas
        }
    }

    /** Lit le texte seulement si la voix est active. */
    void dire(String texte) {
        if (new Prefs(ctx).voixActive()) {
            parler(texte);
        }
    }

    void parler(String texte) {
        if (!pret) {
            return;
        }
        try {
            tts.speak(texte, TextToSpeech.QUEUE_FLUSH, null, "np");
        } catch (Throwable t) {
            // ignore
        }
    }

    void taire() {
        try {
            if (tts != null) {
                tts.stop();
            }
        } catch (Throwable t) {
            // ignore
        }
    }

    /** Voix francaises (sinon toutes), sans connexion d'abord. */
    List<Voice> voix(boolean[] francaisSeulement) {
        List<Voice> res = new ArrayList<>();
        if (!pret) {
            return res;
        }
        try {
            Set<Voice> vs = tts.getVoices();
            if (vs == null) {
                return res;
            }
            for (Voice v : vs) {
                if ("fr".equals(v.getLocale().getLanguage())) {
                    res.add(v);
                }
            }
            if (res.isEmpty()) {
                res.addAll(vs);
                francaisSeulement[0] = false;
            } else {
                francaisSeulement[0] = true;
            }
            Collections.sort(res, new Comparator<Voice>() {
                @Override
                public int compare(Voice a, Voice b) {
                    int ca = a.isNetworkConnectionRequired() ? 1 : 0;
                    int cb = b.isNetworkConnectionRequired() ? 1 : 0;
                    if (ca != cb) {
                        return ca - cb;
                    }
                    int l = a.getLocale().toString().compareTo(b.getLocale().toString());
                    return l != 0 ? l : a.getName().compareTo(b.getName());
                }
            });
        } catch (Throwable t) {
            // ignore
        }
        return res;
    }
}
