package fr.hadesdray.nexuspilote;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;

final class Installer {
    private Installer() {
    }

    static void installer(Activity a, File apk) {
        try {
            Uri u = FileProvider.getUriForFile(a, a.getPackageName() + ".fichiers", apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(u, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, true);
            a.startActivity(i);
        } catch (Exception e) {
            Toast.makeText(a, "Installation impossible : " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }
}
