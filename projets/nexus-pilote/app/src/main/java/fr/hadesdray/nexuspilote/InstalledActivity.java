package fr.hadesdray.nexuspilote;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AdapterView;
import android.widget.BaseAdapter;
import android.widget.GridView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

public class InstalledActivity extends BaseActivity {
    private final List<ResolveInfo> applis = new ArrayList<>();
    private PackageManager pm;

    @Override
    protected String titre() {
        return "Applis installées";
    }

    @Override
    protected boolean defilant() {
        return false;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        pm = getPackageManager();
        Intent i = new Intent(Intent.ACTION_MAIN);
        i.addCategory(Intent.CATEGORY_LAUNCHER);
        applis.addAll(pm.queryIntentActivities(i, 0));
        Collections.sort(applis, new Comparator<ResolveInfo>() {
            @Override
            public int compare(ResolveInfo x, ResolveInfo y) {
                return x.loadLabel(pm).toString().compareToIgnoreCase(y.loadLabel(pm).toString());
            }
        });
        GridView g = new GridView(this);
        g.setNumColumns(GridView.AUTO_FIT);
        g.setColumnWidth(Ui.dp(this, 120));
        g.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
        g.setVerticalSpacing(Ui.dp(this, 10));
        g.setAdapter(new BaseAdapter() {
            @Override
            public int getCount() {
                return applis.size();
            }

            @Override
            public Object getItem(int p) {
                return applis.get(p);
            }

            @Override
            public long getItemId(int p) {
                return p;
            }

            @Override
            public View getView(int p, View v, ViewGroup parent) {
                ResolveInfo r = applis.get(p);
                LinearLayout l = new LinearLayout(InstalledActivity.this);
                l.setOrientation(LinearLayout.VERTICAL);
                l.setGravity(Gravity.CENTER_HORIZONTAL);
                l.setPadding(Ui.dp(InstalledActivity.this, 4), Ui.dp(InstalledActivity.this, 8),
                        Ui.dp(InstalledActivity.this, 4), Ui.dp(InstalledActivity.this, 8));
                ImageView im = new ImageView(InstalledActivity.this);
                im.setImageDrawable(r.loadIcon(pm));
                l.addView(im, new LinearLayout.LayoutParams(Ui.dp(InstalledActivity.this, 56),
                        Ui.dp(InstalledActivity.this, 56)));
                TextView t = Ui.texte(InstalledActivity.this, r.loadLabel(pm).toString(), 15, Ui.TEXTE);
                t.setGravity(Gravity.CENTER);
                t.setMaxLines(2);
                t.setEllipsize(android.text.TextUtils.TruncateAt.END);
                l.addView(t);
                return l;
            }
        });
        g.setOnItemClickListener(new AdapterView.OnItemClickListener() {
            @Override
            public void onItemClick(AdapterView<?> a, View v, int p, long id) {
                ResolveInfo r = applis.get(p);
                Parole.get(InstalledActivity.this).dire(r.loadLabel(pm).toString());
                try {
                    Intent l = new Intent(Intent.ACTION_MAIN);
                    l.addCategory(Intent.CATEGORY_LAUNCHER);
                    l.setClassName(r.activityInfo.packageName, r.activityInfo.name);
                    l.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(l);
                } catch (Exception e) {
                    Toast.makeText(InstalledActivity.this, "Impossible d'ouvrir cette appli.", Toast.LENGTH_SHORT).show();
                }
            }
        });
        contenu.addView(g, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
    }
}
