package com.rallypote.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.content.pm.PackageManager;
import android.location.Location;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * La page de rallypote.com et son lien avec le téléphone (public/natif.js).
 * Une seule pour toute l'application, et non une par écran : si la fenêtre est fermée ou réduite, le trajet et le groupe continuent.
 */
class Page {
    static final String SITE = BuildConfig.SITE;
    private static final Uri CHEZ = Uri.parse(SITE);
    @SuppressLint("StaticFieldLeak") private static Page seule; // contexte de l'application, jamais celui d'un écran (voir MutableContextWrapper)

    static Page prends(Context c) { if (seule != null && seule.sort) seule.fini(); if (seule == null) seule = new Page(c.getApplicationContext()); return seule; }
    static Page ouverte() { return seule; }

    final Context c; final Voix voix; final Musique musique; final Veille veille;
    private final MutableContextWrapper enveloppe; private final Handler main = new Handler(Looper.getMainLooper());
    WebView web; MainActivity ecran; // null : plus d'écran, mais la page vit
    boolean prete, panne, allume, micro, fond, mini, sort; private String lien; // lien touché avant que la page soit prête
    String titre = "Rallypote est allumé", texte = "Le GPS continue. Touche pour revenir."; boolean seul = true, aide; private boolean veutEcoute, veutVeille, veutGps;
    private ValueCallback<Uri[]> fichier;
    private Runnable arret; private boolean reprise; private final Runnable muette = this::enPanne; private long mort; private int morts;

    private Page(Context app) { c = app; enveloppe = new MutableContextWrapper(app); voix = new Voix(app, this); musique = new Musique(app, this); veille = new Veille(app, this); naitre(); }

    /** Tant que le trajet tourne, la page ne doit jamais se croire cachée : le navigateur ralentirait tout et couperait le micro. */
    private static class Vue extends WebView {
        Vue(Context c) { super(c); }
        @Override protected void onWindowVisibilityChanged(int v) { super.onWindowVisibilityChanged(RouteService.marche() ? View.VISIBLE : v); }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"}) private void naitre() {
        web = new Vue(enveloppe); prete = panne = false; web.setBackgroundColor(c.getColor(R.color.nuit)); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setGeolocationEnabled(false); s.setUserAgentString(s.getUserAgentString() + " RallypoteAndroid/" + BuildConfig.VERSION_CODE);
        police(); web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.addJavascriptInterface(this, "RallypoteNatif"); web.setWebViewClient(new Client()); web.setWebChromeClient(new Chrome());
        // Un fichier que la page n'a pas pu confier au pont (cas rare) : le navigateur sait faire.
        web.setDownloadListener((u, a, d, m, l) -> dehors(Uri.parse(u)));
        web.loadUrl(adresse()); main.removeCallbacks(muette); main.postDelayed(muette, 25_000);
    }
    /** Le site répond mal ou pas du tout : le dire, avec un bouton pour réessayer. */
    private void enPanne() { if (prete) return; panne = true; if (ecran != null) ecran.panne(true); }
    private String adresse() { return SITE + (reprise ? "?reprise=1" : "") + (lien == null ? "" : lien); }
    /** Les très grandes polices restent agrandies, sans faire déborder la carte. */
    void police() { if (web != null) web.getSettings().setTextZoom(Math.min(mini ? 100 : 130, Math.round(100 * c.getResources().getConfiguration().fontScale))); }

    /* La fenêtre vient et repart ; la page reste. */
    void accroche(MainActivity a, ViewGroup boite) {
        ecran = a; enveloppe.setBaseContext(a); if (web.getParent() != null) ((ViewGroup) web.getParent()).removeView(web);
        boite.addView(web, 0, new ViewGroup.LayoutParams(-1, -1)); garde(allume); if (panne) a.panne(true);
    }
    void decroche(MainActivity a) {
        if (ecran != a) return; ecran = null; if (fichier != null) { fichier.onReceiveValue(null); fichier = null; }
        if (web.getParent() != null) ((ViewGroup) web.getParent()).removeView(web); enveloppe.setBaseContext(c);
    }
    void surFond(boolean on) { if (fond == on) return; fond = on; if (on) veille.arrete(null); envoie("fond", "on", on); if (!on) { c.getSystemService(NotificationManager.class).cancel(RouteService.ALERTE); droits(); musique.etat(); if (panne) recharge(); if (veutGps && situe()) { if (RouteService.marche()) RouteService.reprends(); else suis(); } } }
    void surMini(boolean on) { if (mini == on) return; mini = on; police(); envoie("mini", "on", on); }
    void recharge() { panne = false; if (ecran != null) ecran.panne(false); web.loadUrl(adresse()); main.removeCallbacks(muette); main.postDelayed(muette, 25_000); }
    void ouvre(Uri u) {
        String f = u == null ? null : u.getEncodedFragment(); if (f == null || f.isEmpty() || f.length() > 200) return; lien = "#" + f;
        if (prete) { web.evaluateJavascript("location.hash=" + JSONObject.quote(lien), null); lien = null; } else recharge();
    }
    void dis(String t) { Toast.makeText(c, t, Toast.LENGTH_LONG).show(); }

    /* Vers la page. */
    void envoie(JSONObject o) { if (prete && web != null) web.evaluateJavascript("globalThis.natifRecoit?.(" + o + ")", null); }
    void envoie(String e, Object... kv) { try { JSONObject o = new JSONObject().put("e", e); for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); envoie(o); } catch (JSONException x) { Log.w("Rallypote", x); } }
    void position(Location l) {
        try {
            JSONObject o = new JSONObject().put("e", "fix").put("lat", l.getLatitude()).put("lon", l.getLongitude()).put("acc", l.hasAccuracy() ? l.getAccuracy() : 100)
                .put("at", System.currentTimeMillis() - (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1_000_000);
            if (l.hasSpeed()) o.put("v", l.getSpeed()); if (l.hasBearing() && l.getSpeed() > .5f) o.put("cap", l.getBearing());
            envoie(o);
        } catch (JSONException e) { Log.w("Rallypote", e); }
    }

    /* Droits. */
    boolean a(String droit) { return c.checkSelfPermission(droit) == PackageManager.PERMISSION_GRANTED; }
    boolean situe() { return a(Manifest.permission.ACCESS_FINE_LOCATION) || a(Manifest.permission.ACCESS_COARSE_LOCATION); }
    void droits() { envoie("droits", "gps", etatDroit(situe(), "gps"), "micro", etatDroit(a(Manifest.permission.RECORD_AUDIO), "micro")); }
    private String etatDroit(boolean oui, String cle) { return oui ? "granted" : c.getSharedPreferences("droits", 0).getBoolean(cle, false) ? "denied" : "prompt"; }
    private void demande(String cle, String[] droits, Runnable apres) {
        if (ecran == null) { apres.run(); return; }
        c.getSharedPreferences("droits", 0).edit().putBoolean(cle, true).apply(); ecran.demande(droits, () -> { droits(); apres.run(); });
    }

    /* Depuis la page. */
    @JavascriptInterface public void dire(String json) { main.post(() -> { try { if (web != null && web.getUrl() != null && chezNous(Uri.parse(web.getUrl()))) recoit(new JSONObject(json)); } catch (JSONException | RuntimeException e) { Log.w("Rallypote", e); } }); }

    private void recoit(JSONObject m) throws JSONException {
        boolean on = m.optBoolean("on"); Context d = ecran != null ? ecran : c;
        switch (m.getString("t")) {
            case "pret": prete = true; panne = reprise = aide = veutGps = false; lien = null; main.removeCallbacks(muette); allume = micro = false; garde(false); droits(); musique.etat(); veille.arrete(null); veille.etat(); envoie("mini", "on", mini); envoie("fond", "on", fond); if (ecran != null) ecran.panne(false); break;
            case "gps": gps(on); break;
            case "ecran": garde(on); break;
            case "micro": micro = on; RouteService.rafraichis(c); break;
            case "dis": voix.dis(m.getInt("id"), m.getString("texte"), (float) m.optDouble("volume", 1)); break;
            case "taire": voix.taire(); break;
            case "ecoute": veutEcoute = on; if (on && !a(Manifest.permission.RECORD_AUDIO)) demande("micro", new String[]{Manifest.permission.RECORD_AUDIO}, () -> { if (!veutEcoute) return; if (a(Manifest.permission.RECORD_AUDIO)) veille.arrete(() -> voix.ecoute(veutEcoute)); else envoie("sourd", "erreur", "not-allowed"); }); else if (on) veille.arrete(() -> voix.ecoute(veutEcoute)); else voix.ecoute(false); break;
            case "veille": { String nom = m.optString("nom"); veutVeille = on; if (!on) veille.arrete(null); else if (a(Manifest.permission.RECORD_AUDIO)) veille.ecoute(true, nom); else demande("micro", new String[]{Manifest.permission.RECORD_AUDIO}, () -> { if (veutVeille && !fond) veille.ecoute(true, nom); }); break; }
            case "modele": switch (m.getString("fait")) { case "charge": veille.telecharge(); break; case "efface": veille.oublie(); break; default: veille.etat(); } break;
            case "baisse": voix.baisse(on); break;
            case "musique": switch (m.getString("fait")) { case "etat": musique.etat(); break; case "ouvre": musique.ouvre(m.getString("app"), d); break; default: musique.fait(m.getString("fait")); } break;
            case "partage": lance(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TITLE, m.optString("titre")).putExtra(Intent.EXTRA_TEXT, m.getString("texte")), null)); break;
            case "copie": copie(m.getString("texte")); break;
            case "fichier": fichier(m); break;
            case "etat": titre = m.getString("titre"); texte = m.getString("texte"); seul = m.optBoolean("seul"); aide = m.optBoolean("aide"); RouteService.rafraichis(c); break;
            case "reste": if (arret != null) main.removeCallbacks(arret); arret = null; dis(m.getString("texte")); break;
            case "alerte": if (fond) alerte(m.getString("titre"), m.optString("texte")); break;
            case "reglages": lance(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", c.getPackageName(), null))); break;
            case "reduire": if (ecran != null) ecran.reduis(); break;
            // La page s'éteint : la fenêtre part tout de suite, la page finit de prévenir le groupe derrière.
            case "sors": { sort = true; delai(); MainActivity a = ecran; if (a != null) { decroche(a); a.finishAndRemoveTask(); } break; }
            case "fini": fini(); break;
            default: Log.w("Rallypote", "message inconnu"); // site plus récent que l'application
        }
    }

    private void gps(boolean on) {
        veutGps = on;
        if (!on) { RouteService.arrete(c); return; }
        if (situe()) { suis(); notifier(); return; }
        String[] l = android.os.Build.VERSION.SDK_INT >= 33 ? new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.POST_NOTIFICATIONS} : new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
        demande("gps", l, () -> { if (situe()) suis(); else envoie("gpsnon", "refus", true); });
    }
    /** Notification refusée : sans elle, plus de bouton « Éteindre » hors de l'application. On l'explique et on redemande, une seule fois. */
    private void notifier() {
        android.content.SharedPreferences s = c.getSharedPreferences("droits", 0); if (android.os.Build.VERSION.SDK_INT < 33 || ecran == null || a(Manifest.permission.POST_NOTIFICATIONS) || s.getBoolean("notif2", false)) return;
        s.edit().putBoolean("notif2", true).apply();
        new android.app.AlertDialog.Builder(ecran).setTitle("Garder « Éteindre » à portée ?").setMessage("Quand Rallypote est réduit, sa notification montre qu’il tourne et permet de l’éteindre. Android a besoin de ton accord pour l’afficher.")
            .setPositiveButton("D’accord", (d, w) -> demande("notif", new String[]{Manifest.permission.POST_NOTIFICATIONS}, () -> RouteService.rafraichis(c))).setNegativeButton("Non merci", null).show();
    }
    private void suis() { if (!RouteService.demarre(c)) envoie("gpsnon", "refus", false); }
    private void garde(boolean on) { allume = on; if (ecran != null) ecran.allume(on); }

    /** La clé secrète du compte ne doit pas s'afficher dans l'aperçu du presse-papiers. */
    private void copie(String t) {
        ClipData d = ClipData.newPlainText("Rallypote", t); if (t.matches("[\\w-]{22,64}")) { PersistableBundle b = new PersistableBundle(); b.putBoolean("android.content.extra.IS_SENSITIVE", true); d.getDescription().setExtras(b); }
        c.getSystemService(ClipboardManager.class).setPrimaryClip(d);
    }
    private void fichier(JSONObject m) throws JSONException {
        byte[] o = Base64.decode(m.getString("data"), Base64.DEFAULT); String nom = m.optString("nom"), mime = m.optString("mime", "application/octet-stream");
        try { if (m.optString("but").equals("garder") && Fichiers.garder(c, nom, mime, o)) dis("Enregistré dans Téléchargements"); else lance(Intent.createChooser(Fichiers.partager(c, nom, mime, o), null)); }
        catch (java.io.IOException | RuntimeException e) { Log.w("Rallypote", e); dis("Ce fichier n’a pas pu être enregistré."); }
    }
    /** Ouvre une autre application sans passer par la carte réduite. */
    private void lance(Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NO_USER_ACTION); if (ecran == null) i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (ecran != null) ecran.ailleurs();
        try { (ecran != null ? ecran : c).startActivity(i); } catch (ActivityNotFoundException | SecurityException e) { if (ecran != null) ecran.ici(); dis("Aucune application ne sait faire ça."); }
    }
    private void dehors(Uri u) {
        String s = String.valueOf(u.getScheme()).toLowerCase(Locale.ROOT);
        switch (s) { case "http": case "https": lance(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); break; case "tel": lance(new Intent(Intent.ACTION_DIAL, u)); break; case "sms": case "smsto": case "mailto": lance(new Intent(Intent.ACTION_SENDTO, u)); break; case "geo": lance(new Intent(Intent.ACTION_VIEW, u)); break; default: }
    }
    private void alerte(String t, String x) {
        Notification n = new Notification.Builder(c, Rallypote.ALERTES).setSmallIcon(R.drawable.ic_route).setColor(c.getColor(R.color.rose)).setContentTitle(t).setContentText(x).setAutoCancel(true).setCategory(Notification.CATEGORY_NAVIGATION).setContentIntent(revenir(c)).build();
        c.getSystemService(NotificationManager.class).notify(RouteService.ALERTE, n);
    }
    static PendingIntent revenir(Context c) { return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE); }

    /** « Éteindre » : la page quitte d'abord le groupe proprement ; si elle ne répond pas, on ferme quand même. */
    void eteindre() { if (!prete) { fini(); return; } if (arret != null) return; delai(); envoie("eteindre"); }
    private void delai() { if (arret != null) main.removeCallbacks(arret); arret = this::fini; c.getSystemService(android.os.PowerManager.class).newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "rallypote:fin").acquire(6000); main.postDelayed(arret, 4000); }
    void fini() {
        if (arret != null) main.removeCallbacks(arret); arret = null; RouteService.arrete(c); c.getSystemService(NotificationManager.class).cancel(RouteService.ALERTE);
        voix.fini(); veille.fini(); musique.fini(); MainActivity a = ecran; if (a != null) decroche(a); if (web != null) { prete = false; web.destroy(); web = null; } if (seule == this) seule = null; if (a != null) a.finishAndRemoveTask();
    }

    void choisis(ValueCallback<Uri[]> r, Intent i) { if (fichier != null) fichier.onReceiveValue(null); fichier = r; if (ecran == null || !ecran.fichier(i.addFlags(Intent.FLAG_ACTIVITY_NO_USER_ACTION))) { r.onReceiveValue(null); fichier = null; } }
    void choisi(Uri[] l) { if (fichier != null) fichier.onReceiveValue(l); fichier = null; }

    static boolean chezNous(Uri u) { return String.valueOf(CHEZ.getScheme()).equals(u.getScheme()) && String.valueOf(CHEZ.getHost()).equals(u.getHost()) && (u.getPort() == CHEZ.getPort() || u.getPort() == 443 && CHEZ.getPort() == -1); }

    private class Client extends WebViewClient {
        /** Seul l'accueil vit ici : le pont ne doit jamais être donné à une autre page. */
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { Uri u = r.getUrl(); if (chezNous(u) && "/".equals(u.getPath())) return false; dehors(u); return true; }
        @Override public void onPageStarted(WebView v, String u, android.graphics.Bitmap b) { prete = false; }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) enPanne(); }
        @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { if (r.isForMainFrame()) enPanne(); }
        @Override public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) { h.cancel(); enPanne(); }
        /** Le moteur de la page a été arrêté par Android (mémoire) : on en refait une, le groupe se retrouve tout seul. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v != web) return true; MainActivity a = ecran; if (a != null) decroche(a); veille.arrete(null); voix.ecoute(false); voix.taire(); voix.baisse(false); web = null; v.destroy(); reprise = RouteService.marche();
            long t = SystemClock.elapsedRealtime(); morts = t - mort < 60_000 ? morts + 1 : 1; mort = t; if (morts > 3) { fini(); if (a != null) a.finishAndRemoveTask(); return true; } // il replante sans arrêt : on s'arrête là
            naitre(); if (a != null) a.raccroche(); return true;
        }
    }
    private class Chrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest r) {
            String[] veut = r.getResources(); if (!chezNous(r.getOrigin()) || veut.length != 1 || !veut[0].equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) { r.deny(); return; }
            Runnable f = () -> { if (a(Manifest.permission.RECORD_AUDIO)) { micro = true; RouteService.rafraichis(c); veille.arrete(() -> r.grant(veut)); } else r.deny(); };
            if (a(Manifest.permission.RECORD_AUDIO)) f.run(); else demande("micro", new String[]{Manifest.permission.RECORD_AUDIO}, f);
        }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> r, FileChooserParams p) { choisis(r, p.createIntent()); return true; }
    }
}
