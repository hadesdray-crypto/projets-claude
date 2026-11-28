package fr.hadesdray.nexuspilote;

import android.os.Bundle;
import android.os.Handler;
import android.speech.tts.Voice;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AbsListView;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

public class VoiceActivity extends BaseActivity {
    private final List<Object> items = new ArrayList<>();
    private final Handler h = new Handler();
    private ListView lv;
    private BaseAdapter adapter;
    private TextView info;
    private SeekBar aigus;
    private SeekBar vitesse;
    private int sel = -1;
    private boolean defile = false;
    private int essais = 0;
    private Parole parole;

    private final Runnable lecture = new Runnable() {
        @Override
        public void run() {
            ecouter();
        }
    };

    @Override
    protected String titre() {
        return "Voix";
    }

    @Override
    protected boolean defilant() {
        return false;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        parole = Parole.get(this);
        Prefs p = new Prefs(this);

        info = Ui.texte(this, "Faites défiler la liste : chaque voix s'entend quand elle est au milieu. "
                + "Puis touchez « Valider cette voix ».", 16, Ui.DISCRET);
        contenu.addView(info);

        lv = new ListView(this);
        lv.setDivider(null);
        adapter = new BaseAdapter() {
            @Override
            public int getCount() {
                return items.size();
            }

            @Override
            public Object getItem(int i) {
                return items.get(i);
            }

            @Override
            public long getItemId(int i) {
                return i;
            }

            @Override
            public boolean isEnabled(int i) {
                return items.get(i) instanceof Voice;
            }

            @Override
            public View getView(int i, View v, ViewGroup parent) {
                Object o = items.get(i);
                if (o instanceof Voice) {
                    Voice vx = (Voice) o;
                    LinearLayout l = new LinearLayout(VoiceActivity.this);
                    l.setOrientation(LinearLayout.VERTICAL);
                    l.setPadding(Ui.dp(VoiceActivity.this, 14), Ui.dp(VoiceActivity.this, 10),
                            Ui.dp(VoiceActivity.this, 14), Ui.dp(VoiceActivity.this, 10));
                    l.setBackground(Ui.boite(VoiceActivity.this, i == sel ? Ui.BLEU : Ui.TUILE, 10));
                    l.addView(Ui.texte(VoiceActivity.this, vx.getLocale().getDisplayName(java.util.Locale.FRENCH)
                            + (i == sel ? "  (choisie)" : ""), 19, Ui.TEXTE));
                    l.addView(Ui.texte(VoiceActivity.this, vx.getName(), 14, i == sel ? Ui.TEXTE : Ui.DISCRET));
                    return l;
                }
                TextView t = Ui.texte(VoiceActivity.this, (String) o, 20, Ui.DISCRET);
                t.setPadding(Ui.dp(VoiceActivity.this, 8), Ui.dp(VoiceActivity.this, 14),
                        Ui.dp(VoiceActivity.this, 8), Ui.dp(VoiceActivity.this, 4));
                return t;
            }
        };
        lv.setAdapter(adapter);
        lv.setOnItemClickListener(new android.widget.AdapterView.OnItemClickListener() {
            @Override
            public void onItemClick(android.widget.AdapterView<?> a, View v, int pos, long id) {
                if (items.get(pos) instanceof Voice) {
                    sel = pos;
                    adapter.notifyDataSetChanged();
                    ecouter();
                }
            }
        });
        lv.setOnScrollListener(new AbsListView.OnScrollListener() {
            @Override
            public void onScrollStateChanged(AbsListView v, int s) {
                defile = s != SCROLL_STATE_IDLE;
            }

            @Override
            public void onScroll(AbsListView v, int first, int visible, int total) {
                if (!defile || visible == 0 || items.isEmpty()) {
                    return;
                }
                int mid = first + visible / 2;
                int p = -1;
                for (int d = 0; d < 3 && p < 0; d++) {
                    if (mid + d < items.size() && items.get(mid + d) instanceof Voice) {
                        p = mid + d;
                    } else if (mid - d >= 0 && items.get(mid - d) instanceof Voice) {
                        p = mid - d;
                    }
                }
                if (p >= 0 && p != sel) {
                    sel = p;
                    h.removeCallbacks(lecture);
                    h.postDelayed(lecture, 400);
                    lv.post(new Runnable() {
                        @Override
                        public void run() {
                            adapter.notifyDataSetChanged();
                        }
                    });
                }
            }
        });
        contenu.addView(lv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        // Curseurs
        contenu.addView(Ui.texte(this, "Graves  <---  voix  --->  Aigus", 16, Ui.DISCRET));
        aigus = new SeekBar(this);
        aigus.setMax(150);
        aigus.setProgress(Math.round((p.aigus() - 0.5f) * 100));
        contenu.addView(aigus);
        contenu.addView(Ui.texte(this, "Lente  <---  vitesse  --->  Rapide", 16, Ui.DISCRET));
        vitesse = new SeekBar(this);
        vitesse.setMax(150);
        vitesse.setProgress(Math.round((p.vitesse() - 0.5f) * 100));
        contenu.addView(vitesse);
        SeekBar.OnSeekBarChangeListener l = new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar s, int v, boolean user) {
            }

            @Override
            public void onStartTrackingTouch(SeekBar s) {
            }

            @Override
            public void onStopTrackingTouch(SeekBar s) {
                ecouter();
            }
        };
        aigus.setOnSeekBarChangeListener(l);
        vitesse.setOnSeekBarChangeListener(l);

        Button ecoute = Ui.bouton(this, "Écouter", Ui.GRIS);
        ecoute.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                ecouter();
            }
        });
        Button taire = Ui.bouton(this, "Couper la voix", Ui.GRIS);
        taire.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                new Prefs(VoiceActivity.this).setVoixActive(false);
                parole.taire();
                Toast.makeText(VoiceActivity.this, "Voix coupée. Réactivez-la dans Réglages.",
                        Toast.LENGTH_LONG).show();
            }
        });
        contenu.addView(Ui.ligne(this, ecoute, taire));
        Button ok = Ui.bouton(this, "Valider cette voix", Ui.VERT);
        ok.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                valider();
            }
        });
        contenu.addView(ok, Ui.lp(this, ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, 0, 4));

        remplir();
    }

    private float valAigus() {
        return 0.5f + aigus.getProgress() / 100f;
    }

    private float valVitesse() {
        return 0.5f + vitesse.getProgress() / 100f;
    }

    private void remplir() {
        if (!parole.pret()) {
            essais++;
            if (essais < 12) {
                info.setText("Chargement des voix...");
                h.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        remplir();
                    }
                }, 500);
            } else {
                info.setText("Aucune voix disponible sur cette tablette. Les curseurs restent utilisables "
                        + "si un moteur de voix est installé plus tard.");
            }
            return;
        }
        boolean[] fr = {true};
        List<Voice> vs = parole.voix(fr);
        items.clear();
        boolean ajoutSans = false;
        boolean ajoutAvec = false;
        String courante = new Prefs(this).voix();
        for (Voice v : vs) {
            if (!v.isNetworkConnectionRequired() && !ajoutSans) {
                items.add("Sans connexion (marchent toujours)");
                ajoutSans = true;
            }
            if (v.isNetworkConnectionRequired() && !ajoutAvec) {
                items.add("Avec connexion (besoin d'internet)");
                ajoutAvec = true;
            }
            items.add(v);
            if (v.getName().equals(courante)) {
                sel = items.size() - 1;
            }
        }
        if (vs.isEmpty()) {
            info.setText("Aucune voix disponible sur cette tablette.");
        } else if (!fr[0]) {
            info.setText("Aucune voix française trouvée : toutes les voix sont listées. Faites défiler pour les entendre.");
        } else {
            info.setText("Faites défiler la liste : chaque voix s'entend quand elle est au milieu. "
                    + "Puis touchez « Valider cette voix ».");
        }
        adapter.notifyDataSetChanged();
    }

    private void ecouter() {
        if (sel >= 0 && sel < items.size() && items.get(sel) instanceof Voice) {
            parole.appliquer(((Voice) items.get(sel)).getName(), valAigus(), valVitesse());
        } else {
            parole.appliquer(new Prefs(this).voix(), valAigus(), valVitesse());
        }
        parole.parler("Bonjour, voici ma voix.");
    }

    private void valider() {
        Prefs p = new Prefs(this);
        if (sel >= 0 && sel < items.size() && items.get(sel) instanceof Voice) {
            p.setVoix(((Voice) items.get(sel)).getName());
        }
        p.setReglagesVoix(valAigus(), valVitesse());
        p.setVoixActive(true);
        parole.appliquerReglages();
        Toast.makeText(this, "Voix enregistrée.", Toast.LENGTH_SHORT).show();
        finish();
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (parole != null) {
            parole.taire();
            parole.appliquerReglages();
        }
        super.onDestroy();
    }
}
