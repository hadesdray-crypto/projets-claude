package fr.hadesdray.nexuspilote;

import android.content.Context;
import android.content.SharedPreferences;

final class Prefs {
    private final SharedPreferences sp;

    Prefs(Context c) {
        sp = c.getApplicationContext().getSharedPreferences("nexus_pilote", Context.MODE_PRIVATE);
    }

    boolean voixActive() {
        return sp.getBoolean("voix_active", true);
    }

    void setVoixActive(boolean b) {
        sp.edit().putBoolean("voix_active", b).apply();
    }

    String voix() {
        return sp.getString("voix", "");
    }

    void setVoix(String v) {
        sp.edit().putString("voix", v).apply();
    }

    float aigus() {
        return sp.getFloat("aigus", 1f);
    }

    float vitesse() {
        return sp.getFloat("vitesse", 1f);
    }

    void setReglagesVoix(float aigus, float vitesse) {
        sp.edit().putFloat("aigus", aigus).putFloat("vitesse", vitesse).apply();
    }

    float taille() {
        return sp.getFloat("taille", 1f);
    }

    void setTaille(float t) {
        sp.edit().putFloat("taille", t).apply();
    }

    boolean premierLancementFait() {
        return sp.getBoolean("premier_lancement_fait", false);
    }

    void setPremierLancementFait() {
        sp.edit().putBoolean("premier_lancement_fait", true).apply();
    }
}
