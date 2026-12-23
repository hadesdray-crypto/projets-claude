package fr.camping.amitie

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.provider.Settings
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import android.net.wifi.WifiManager
import android.view.WindowManager
import java.net.HttpURLConnection
import java.net.URL
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.util.Base64
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import java.util.Locale

// Appli du camping : affiche l'appli web (toujours à jour), avec photo, vidéo et partage vers les réseaux.
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var rappelFichiers: ValueCallback<Array<Uri>>? = null
    private var photoPrise: Uri? = null
    private val CHOIX = 41
    private var apkEnAttente: File? = null
    private val verrouRelais = Any()
    private var relais: Relais? = null
    private var verrouMulticast: WifiManager.MulticastLock? = null
    // voix de la mouette : la voix du téléphone (le navigateur intégré d'Android n'en a pas)
    private var voix: TextToSpeech? = null
    @Volatile private var voixEtat = "attente" // attente, oui, non
    private var phraseEnAttente: String? = null
    private var demandeMicro: PermissionRequest? = null
    private val MICRO = 8

    override fun onCreate(etat: Bundle?) {
        super.onCreate(etat)
        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#f6f6f8"))
        // Android 15 et plus : l'appli s'affiche sous les barres du système.
        // On garde une marge égale aux barres (haut, bas, encoche) : aucun bouton n'est caché.
        val cadre = FrameLayout(this)
        cadre.setBackgroundColor(Color.WHITE)
        cadre.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(cadre)
        ViewCompat.setOnApplyWindowInsetsListener(cadre) { v, ins ->
            val types = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or
                (if (Build.VERSION.SDK_INT >= 35) WindowInsetsCompat.Type.ime() else 0)
            val b = ins.getInsets(types)
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }
        val barres = WindowCompat.getInsetsController(window, cadre)
        barres.isAppearanceLightStatusBars = true
        barres.isAppearanceLightNavigationBars = true
        // accès demandé une seule fois, au premier lancement
        val prefs = getSharedPreferences("camping", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("acces_demandes", false) && Build.VERSION.SDK_INT >= 23) {
            prefs.edit().putBoolean("acces_demandes", true).apply()
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
                requestPermissions(arrayOf(Manifest.permission.CAMERA), 7)
        }
        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        s.cacheMode = WebSettings.LOAD_DEFAULT
        s.mediaPlaybackRequiresUserGesture = false
        s.allowFileAccess = false
        preparerVoix()
        web.addJavascriptInterface(Pont(), "AppCamping")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url
                if (u.toString().startsWith("https://hadesdray-crypto.github.io/projets-claude/")) return false
                // réseaux sociaux, téléphone, courriel : ouverts dans l'appli correspondante
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (e: Exception) { }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            // micro : seulement pour les pages de l'appli, et demandé seulement quand on appuie sur « Encourager à la voix »
            override fun onPermissionRequest(d: PermissionRequest) {
                runOnUiThread {
                    val sonSeul = d.resources.size == 1 && d.resources[0] == PermissionRequest.RESOURCE_AUDIO_CAPTURE
                    if (!sonSeul || d.origin.host != "hadesdray-crypto.github.io") { d.deny(); return@runOnUiThread }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        d.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    } else {
                        demandeMicro?.deny()
                        demandeMicro = d
                        requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MICRO)
                    }
                }
            }
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                rappelFichiers?.onReceiveValue(null)
                rappelFichiers = cb
                val types = p.acceptTypes.joinToString(",")
                val intention: Intent
                if (p.isCaptureEnabled && types.contains("image") && checkSelfPermissionOk()) {
                    val f = File(File(cacheDir, "partage").apply { mkdirs() }, "photo-" + System.currentTimeMillis() + ".jpg")
                    photoPrise = FileProvider.getUriForFile(this@MainActivity, packageName + ".fichiers", f)
                    intention = Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photoPrise)
                        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                } else {
                    photoPrise = null
                    intention = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    val mimes = p.acceptTypes.filter { it.isNotBlank() }.flatMap { it.split(",") }.map { it.trim() }.filter { it.isNotEmpty() }
                    if (mimes.isNotEmpty()) intention.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toTypedArray())
                }
                return try { startActivityForResult(intention, CHOIX); true } catch (e: Exception) { rappelFichiers = null; false }
            }
        }
        if (etat != null) web.restoreState(etat) else web.loadUrl(BuildConfig.ADRESSE)
        // mise à jour : on efface les anciens fichiers téléchargés, puis on regarde s'il existe une nouvelle version
        File(cacheDir, "maj").listFiles()?.forEach { it.delete() }
        web.postDelayed({ verifierMaj(false) }, 4000)
    }

    // ---------- voix ----------
    private fun preparerVoix() {
        voix = TextToSpeech(applicationContext) { resultat ->
            runOnUiThread {
                val v = voix
                if (resultat != TextToSpeech.SUCCESS || v == null) { voixEtat = "non"; phraseEnAttente = null; return@runOnUiThread }
                var langue = v.setLanguage(Locale.FRANCE)
                if (langue < TextToSpeech.LANG_AVAILABLE) langue = v.setLanguage(Locale.FRENCH)
                if (langue < TextToSpeech.LANG_AVAILABLE) { voixEtat = "non"; phraseEnAttente = null; return@runOnUiThread }
                v.setPitch(1.15f)
                v.setSpeechRate(0.98f)
                voixEtat = "oui"
                val phrase = phraseEnAttente
                phraseEnAttente = null
                if (phrase != null) dire(phrase)
            }
        }
    }
    private fun dire(texte: String) { voix?.speak(texte.take(3500), TextToSpeech.QUEUE_FLUSH, null, "mouette") }

    override fun onRequestPermissionsResult(code: Int, noms: Array<out String>, resultats: IntArray) {
        super.onRequestPermissionsResult(code, noms, resultats)
        if (code != MICRO) return
        val d = demandeMicro
        demandeMicro = null
        if (d == null) return
        if (resultats.isNotEmpty() && resultats[0] == PackageManager.PERMISSION_GRANTED) d.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else d.deny()
    }

    override fun onPause() {
        phraseEnAttente = null
        voix?.stop()
        super.onPause()
    }

    // ---------- mise à jour de l'appli, directement depuis l'appli ----------
    private fun versionLocale(): Long {
        val i = packageManager.getPackageInfo(packageName, 0)
        return if (Build.VERSION.SDK_INT >= 28) i.longVersionCode else @Suppress("DEPRECATION") i.versionCode.toLong()
    }
    private fun nomVersion(): String = packageManager.getPackageInfo(packageName, 0).versionName ?: ""

    fun verifierMaj(manuel: Boolean) {
        Thread {
            try {
                val c = URL(BuildConfig.MAJ + "?t=" + System.currentTimeMillis()).openConnection() as HttpURLConnection
                c.connectTimeout = 15000; c.readTimeout = 15000; c.useCaches = false
                val j = JSONObject(c.inputStream.bufferedReader().readText())
                val code = j.getLong("versionCode")
                if (code > versionLocale()) {
                    val liste = j.optJSONArray("changements")
                    val texte = StringBuilder()
                    if (liste != null) for (k in 0 until liste.length()) texte.append("• ").append(liste.getString(k)).append("\n")
                    val adresse = URL(URL(BuildConfig.MAJ), j.getString("apk")).toString()
                    runOnUiThread { proposerMaj(j.optString("versionName", code.toString()), texte.toString(), adresse, code) }
                } else if (manuel) runOnUiThread { Toast.makeText(this, "L'appli est à jour (version " + nomVersion() + ").", Toast.LENGTH_LONG).show() }
            } catch (e: Exception) {
                if (manuel) runOnUiThread { Toast.makeText(this, "Pas de connexion : vérification impossible pour le moment.", Toast.LENGTH_LONG).show() }
            }
        }.start()
    }

    private fun proposerMaj(nom: String, changements: String, adresse: String, code: Long) {
        if (isFinishing) return
        AlertDialog.Builder(this)
            .setTitle("Nouvelle version " + nom)
            .setMessage("Ce qui change :\n\n" + changements + "\nVos données sont gardées.")
            .setPositiveButton("Mettre à jour") { _, _ -> telecharger(adresse, code) }
            .setNegativeButton("Plus tard", null)
            .show()
    }

    private fun telecharger(adresse: String, code: Long) {
        val barre = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100 }
        val txt = TextView(this).apply { text = "Téléchargement… 0 %"; textSize = 18f }
        val boite = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(60, 40, 60, 20); addView(txt); addView(barre) }
        val d = AlertDialog.Builder(this).setTitle("Mise à jour").setView(boite).setCancelable(false).show()
        Thread {
            try {
                val dossier = File(cacheDir, "maj").apply { mkdirs() }
                dossier.listFiles()?.forEach { it.delete() }
                val f = File(dossier, "camping-$code.apk")
                val c = URL(adresse).openConnection() as HttpURLConnection
                c.connectTimeout = 20000; c.readTimeout = 30000
                val total = c.contentLengthLong
                c.inputStream.use { ent -> f.outputStream().use { sor ->
                    val tampon = ByteArray(32768); var lu = 0L; var n: Int
                    while (ent.read(tampon).also { n = it } > 0) {
                        sor.write(tampon, 0, n); lu += n
                        if (total > 0) { val pc = (lu * 100 / total).toInt(); runOnUiThread { barre.progress = pc; txt.text = "Téléchargement… $pc %" } }
                    }
                } }
                runOnUiThread { d.dismiss(); installer(f) }
            } catch (e: Exception) {
                runOnUiThread { d.dismiss(); Toast.makeText(this, "Téléchargement interrompu. Réessayez avec une connexion.", Toast.LENGTH_LONG).show() }
            }
        }.start()
    }

    private fun installer(f: File) {
        if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
            apkEnAttente = f
            AlertDialog.Builder(this).setTitle("Une seule fois")
                .setMessage("Android demande d'autoriser cette appli à installer ses mises à jour. Activez « Autoriser », puis revenez : l'installation continue toute seule.")
                .setPositiveButton("Continuer") { _, _ ->
                    try { startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) } catch (e: Exception) { }
                }.setNegativeButton("Annuler", null).show()
            return
        }
        apkEnAttente = null
        val uri = FileProvider.getUriForFile(this, packageName + ".fichiers", f)
        val i = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        try { startActivity(i) } catch (e: Exception) { Toast.makeText(this, "Installation impossible sur ce téléphone.", Toast.LENGTH_LONG).show() }
    }

    override fun onResume() {
        super.onResume()
        val f = apkEnAttente
        if (f != null && f.exists() && (Build.VERSION.SDK_INT < 26 || packageManager.canRequestPackageInstalls())) installer(f)
        // le relais du personnel repart tout seul s'il était allumé
        if (BuildConfig.PERSONNEL && getSharedPreferences("camping", Context.MODE_PRIVATE).getBoolean("relais_actif", false)) {
            Thread { demarrerRelais() }.start()
        }
    }

    override fun onDestroy() {
        arreterRelais(false)
        voix?.shutdown()
        voix = null
        super.onDestroy()
    }

    // ---------- relais du camping (tablette de l'accueil) ----------
    // Rend null si tout va bien, sinon une phrase d'explication.
    private fun demarrerRelais(): String? {
        if (!BuildConfig.PERSONNEL) return "Le relais existe seulement dans l'appli du personnel."
        synchronized(verrouRelais) {
            val deja = relais
            if (deja == null || !deja.estActif()) {
                try {
                    val r = Relais()
                    r.demarrer(File(filesDir, "relais"), 8765)
                    relais = r
                } catch (e: Exception) {
                    return "Le relais n'a pas pu démarrer : " + (e.message ?: "erreur inconnue")
                }
            }
            if (verrouMulticast == null) {
                try {
                    val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
                    val v = wm.createMulticastLock("relais-camping")
                    v.setReferenceCounted(false)
                    v.acquire()
                    verrouMulticast = v
                } catch (e: Exception) { }
            }
        }
        getSharedPreferences("camping", Context.MODE_PRIVATE).edit().putBoolean("relais_actif", true).apply()
        runOnUiThread { window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
        return null
    }

    // oublier = true : l'utilisateur a éteint le relais, il ne redémarrera pas tout seul
    private fun arreterRelais(oublier: Boolean) {
        synchronized(verrouRelais) {
            relais?.arreter()
            relais = null
            val v = verrouMulticast
            if (v != null && v.isHeld) { try { v.release() } catch (e: Exception) { } }
            verrouMulticast = null
        }
        if (oublier) getSharedPreferences("camping", Context.MODE_PRIVATE).edit().putBoolean("relais_actif", false).apply()
        runOnUiThread { window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }

    private fun etatRelais(erreur: String?): String {
        val o = JSONObject()
        val r = relais
        val actif = r != null && r.estActif()
        o.put("actif", actif)
        val liste = JSONArray()
        for (a in Relais.adressesLocales()) liste.put(a)
        o.put("adresses", liste)
        o.put("port", if (r != null) r.port() else 8765)
        o.put("nombre", if (r != null) r.nombre() else 0)
        if (erreur != null) o.put("erreur", erreur)
        return o.toString()
    }

    // Travail réseau en arrière-plan ; le résultat revient à la page par Relais._retour(cle, texte, ok)
    private fun enArriere(cle: String, travail: () -> String) {
        Thread {
            var texte = ""
            var ok = false
            try {
                texte = travail()
                ok = true
            } catch (e: Exception) {
                texte = e.message ?: "erreur"
            }
            val js = "window.Relais && Relais._retour(" + JSONObject.quote(cle) + "," + JSONObject.quote(texte) + "," + ok + ")"
            runOnUiThread { web.evaluateJavascript(js, null) }
        }.start()
    }

    private fun adresseValide(ip: String): Boolean = Regex("^[0-9]{1,3}(\\.[0-9]{1,3}){3}$").matches(ip)

    private fun checkSelfPermissionOk() = Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    @Deprecated("API Activity")
    override fun onActivityResult(code: Int, resultat: Int, data: Intent?) {
        super.onActivityResult(code, resultat, data)
        if (code != CHOIX) return
        var res: Array<Uri>? = null
        if (resultat == RESULT_OK) {
            val prise = photoPrise
            res = if (prise != null) arrayOf(prise) else data?.data?.let { arrayOf(it) }
        }
        rappelFichiers?.onReceiveValue(res)
        rappelFichiers = null
    }

    override fun onSaveInstanceState(sortie: Bundle) { super.onSaveInstanceState(sortie); web.saveState(sortie) }

    // la flèche retour d'Android revient en arrière dans l'appli
    @Deprecated("API Activity")
    override fun onBackPressed() { if (web.canGoBack()) web.goBack() else super.onBackPressed() }

    inner class Pont {
        @JavascriptInterface
        fun partager(base64: String, type: String, nom: String, texte: String) {
            val dossier = File(cacheDir, "partage").apply { mkdirs() }
            dossier.listFiles()?.forEach { if (it.name != nom) it.delete() }
            val f = File(dossier, nom.replace(Regex("[^A-Za-z0-9._-]"), "_"))
            f.writeBytes(Base64.decode(base64, Base64.DEFAULT))
            val uri = FileProvider.getUriForFile(this@MainActivity, packageName + ".fichiers", f)
            copier(texte)
            val i = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, texte)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            i.clipData = ClipData.newRawUri("", uri)
            runOnUiThread { startActivity(Intent.createChooser(i, "Publier sur…")) }
        }
        @JavascriptInterface
        fun partagerTexte(texte: String) {
            val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texte)
            runOnUiThread { startActivity(Intent.createChooser(i, "Envoyer avec…")) }
        }
        @JavascriptInterface
        fun parler(texte: String) { runOnUiThread { if (voixEtat == "oui") dire(texte) else if (voixEtat == "attente") phraseEnAttente = texte } }
        @JavascriptInterface
        fun taire() { runOnUiThread { phraseEnAttente = null; voix?.stop() } }
        @JavascriptInterface
        fun voixPrete(): String = voixEtat
        @JavascriptInterface
        fun versionApk(): String = nomVersion() + " (" + versionLocale() + ")"
        @JavascriptInterface
        fun verifierMiseAJourApk() { runOnUiThread { verifierMaj(true) } }
        @JavascriptInterface
        fun relaisDemarrer(): String {
            val erreur = demarrerRelais()
            return etatRelais(erreur)
        }
        @JavascriptInterface
        fun relaisArreter(): String {
            arreterRelais(true)
            return etatRelais(null)
        }
        @JavascriptInterface
        fun relaisEtat(): String = etatRelais(null)
        @JavascriptInterface
        fun relaisDecouvrir(cle: String) {
            enArriere(cle) {
                val liste = JSONArray()
                for (a in Relais.decouvrir(2500)) liste.put(a)
                liste.toString()
            }
        }
        @JavascriptInterface
        fun relaisPing(cle: String, ip: String) {
            enArriere(cle) {
                if (!adresseValide(ip)) throw IllegalArgumentException("adresse invalide")
                Relais.ping(ip, 8765)
            }
        }
        @JavascriptInterface
        fun relaisLire(cle: String, ip: String, depuis: Double) {
            enArriere(cle) {
                if (!adresseValide(ip)) throw IllegalArgumentException("adresse invalide")
                Relais.lire(ip, 8765, depuis.toLong())
            }
        }
        @JavascriptInterface
        fun relaisEnvoyer(cle: String, ip: String, json: String) {
            enArriere(cle) {
                if (!adresseValide(ip)) throw IllegalArgumentException("adresse invalide")
                Relais.envoyer(ip, 8765, json)
            }
        }
        @JavascriptInterface
        fun copier(texte: String) {
            runOnUiThread { (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("message", texte)) }
        }
    }
}
