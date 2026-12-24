package com.rallypote.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.app.RemoteAction;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;
import java.util.ArrayList;
import java.util.List;

/** La fenêtre : elle montre la page, en grand ou en petite carte par-dessus les autres applications. */
public class MainActivity extends Activity {
    private FrameLayout boite; private View panne; private static Runnable apresDroits; private static final List<Runnable> file = new ArrayList<>(); /* gardés si la fenêtre est refaite pendant la question */ private static final int DROITS = 1, FICHIER = 2;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (sansVue()) { // appareil sans moteur web : on l'explique au lieu de se fermer
            TextView t = new TextView(this); t.setText("Rallypote a besoin d’« Android System WebView ».\nTouche ici pour l’installer ou l’activer."); t.setTextSize(19); t.setTextColor(0xffffffff); t.setGravity(Gravity.CENTER); t.setPadding(64, 64, 64, 64);
            t.setOnClickListener(v -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview"))); } catch (ActivityNotFoundException e) { /* pas de magasin */ } }); setContentView(t); return;
        }
        boite = new FrameLayout(this); boite.setBackgroundColor(getColor(R.color.nuit)); setContentView(boite);
        // La page s'arrête au bord des barres du téléphone, de l'encoche et du clavier.
        if (Build.VERSION.SDK_INT >= 30) { getWindow().setDecorFitsSystemWindows(false); boite.setOnApplyWindowInsetsListener((v, w) -> { Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()); if (enPetit()) i = Insets.NONE; v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsets.CONSUMED; }); }
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::retour);
        raccroche(); if (b == null) lien(getIntent());
    }
    private static boolean sansVue() { return WebView.getCurrentWebViewPackage() == null; }
    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); Page p = Page.ouverte(); if (p != null) p.police(); }
    void raccroche() { Page.prends(this).accroche(this, boite); reduction(); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); if (boite == null) return; page(); lien(i); }
    private void lien(Intent i) { if (Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null && Page.chezNous(i.getData())) page().ouvre(i.getData()); }
    /** La page peut avoir été éteinte pendant que cette fenêtre existait encore. */
    private Page page() { Page p = Page.prends(this); if (p.ecran != this) { p.accroche(this, boite); reduction(); } return p; }

    @Override protected void onStart() { super.onStart(); if (!isFinishing() && boite != null) page().surFond(false); }
    @Override protected void onStop() { super.onStop(); Page p = Page.ouverte(); if (p != null && p.ecran == this) p.surFond(true); }
    @Override protected void onDestroy() { if (isFinishing() && apresDroits != null) { Runnable f = apresDroits; apresDroits = null; file.clear(); f.run(); } Page p = Page.ouverte(); if (p != null && p.ecran == this) { p.decroche(this); if (!RouteService.marche() && isFinishing()) p.fini(); } super.onDestroy(); }

    void allume(boolean on) { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }

    /* Android 12 et avant : onBackPressed. Après : le rappel posé dans onCreate. */
    /* Retour : c'est la page qui sait quoi fermer ; à la carte, elle demande à réduire. */
    private void retour() { if (boite == null) { finish(); return; } Page p = page(); if (p.prete) p.envoie("retour"); else moveTaskToBack(true); }
    @SuppressLint("GestureBackNavigation") @SuppressWarnings("deprecation") @Override public void onBackPressed() { retour(); }

    /* Carte réduite. */
    private boolean peut() { return getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE); }
    private boolean enPetit() { return isInPictureInPictureMode(); }
    private PictureInPictureParams petit() {
        Page p = Page.prends(this); List<RemoteAction> l = new ArrayList<>();
        l.add(new RemoteAction(Icon.createWithResource(this, R.drawable.ic_off), "Éteindre", "Éteindre Rallypote", RouteService.action(this, RouteService.ETEINDRE)));
        l.add(new RemoteAction(Icon.createWithResource(this, R.drawable.ic_musique), p.joue ? "Pause" : "Lecture", p.joue ? "Mettre la musique en pause" : "Lancer la musique", RouteService.action(this, RouteService.MUSIQUE)));
        PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational(2, 3)).setActions(l);
        if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(RouteService.marche() && !sansPetit).setSeamlessResizeEnabled(false);
        return b.build();
    }
    /** À rappeler quand le trajet commence ou finit, et quand la musique change. */
    void reduction() { if (boite != null && peut() && !isFinishing()) try { setPictureInPictureParams(petit()); } catch (RuntimeException e) { /* fenêtre en train de se fermer */ } }
    /** Partage, réglages, photo : on revient tout de suite, pas de petite carte (Android 12L l'ouvrirait et fermerait les fiches). */
    private boolean sansPetit;
    void ailleurs() { sansPetit = true; reduction(); }
    void ici() { if (sansPetit) { sansPetit = false; reduction(); } }
    @Override protected void onResume() { super.onResume(); ici(); }
    void reduis() { if (!RouteService.marche() || !passeEnPetit()) moveTaskToBack(true); }
    private boolean passeEnPetit() { try { return peut() && !enPetit() && enterPictureInPictureMode(petit()); } catch (RuntimeException e) { return false; } } // refusé dans les réglages du téléphone
    @Override protected void onUserLeaveHint() { super.onUserLeaveHint(); if (Build.VERSION.SDK_INT < 32 && !sansPetit && RouteService.marche()) passeEnPetit(); }
    @Override public void onPictureInPictureModeChanged(boolean on, Configuration c) { super.onPictureInPictureModeChanged(on, c); Page p = Page.ouverte(); if (p != null && p.ecran == this) p.surMini(on); boite.requestApplyInsets(); }

    /* Droits, une demande à la fois. */
    void demande(String[] droits, Runnable apres) { if (apresDroits != null) { file.add(() -> { Page p = Page.ouverte(); if (p != null && p.ecran != null) p.ecran.demande(droits, apres); else apres.run(); }); return; } apresDroits = apres; requestPermissions(droits, DROITS); }
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { super.onRequestPermissionsResult(code, p, r); Runnable f = apresDroits; apresDroits = null; if (f != null) f.run(); if (!file.isEmpty()) file.remove(0).run(); }

    @SuppressWarnings("deprecation") boolean fichier(Intent i) { ailleurs(); try { startActivityForResult(i, FICHIER); return true; } catch (ActivityNotFoundException e) { ici(); return false; } }
    @SuppressWarnings("deprecation") @Override protected void onActivityResult(int code, int r, Intent d) { super.onActivityResult(code, r, d); Page p = Page.ouverte(); if (code == FICHIER && p != null) p.choisi(WebChromeClient.FileChooserParams.parseResult(r, d)); }

    /* Premier lancement sans réseau. */
    void panne(boolean on) {
        if (on && panne == null) {
            LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setPadding(64, 64, 64, 64); l.setBackgroundColor(getColor(R.color.nuit));
            TextView t = new TextView(this); t.setText("Rallypote ne répond pas.\nVérifie ta connexion, puis réessaie."); t.setTextSize(19); t.setTextColor(0xffffffff); t.setGravity(Gravity.CENTER); t.setPadding(0, 0, 0, 48);
            Button b = new Button(this); b.setText("Réessayer"); b.setAllCaps(false); b.setTextSize(17); b.setOnClickListener(v -> page().recharge());
            l.addView(t); l.addView(b, new LinearLayout.LayoutParams(-2, -2)); panne = l; boite.addView(l, new FrameLayout.LayoutParams(-1, -1));
        }
        if (panne != null) panne.setVisibility(on ? View.VISIBLE : View.GONE);
    }
}
