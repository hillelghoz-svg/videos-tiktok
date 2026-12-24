package com.rallypote.app;

import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Base64;
import android.view.KeyEvent;
import java.io.ByteArrayOutputStream;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Le lecteur de musique déjà ouvert sur le téléphone, quel qu'il soit. Avec l'accès facultatif : titre et pochette. Sans : les boutons seulement. */
class Musique {
    private static final String[][] APPS = {{"spotify", "com.spotify.music"}, {"deezer", "deezer.android.app"}, {"youtube", "com.google.android.apps.youtube.music"}, {"apple", "com.apple.android.music"}};
    private final Context c; private final Page page; private final Handler main = new Handler(Looper.getMainLooper());
    private final MediaSessionManager sessions; private final ComponentName oreille;
    private MediaController lecteur; private boolean suivi; private String dernierTitre = "";
    private final MediaSessionManager.OnActiveSessionsChangedListener change = l -> choisir(l);
    private final MediaController.Callback vie = new MediaController.Callback() {
        @Override public void onPlaybackStateChanged(PlaybackState s) { choisir(null); }
        @Override public void onMetadataChanged(MediaMetadata m) { envoyer(); }
        @Override public void onSessionDestroyed() { choisir(null); }
    };

    Musique(Context c, Page page) { this.c = c; this.page = page; sessions = c.getSystemService(MediaSessionManager.class); oreille = new ComponentName(c, Oreille.class); }

    boolean acces() { String l = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners"); if (l != null) for (String x : l.split(":")) if (oreille.equals(ComponentName.unflattenFromString(x))) return true; return false; }
    boolean joue() { PlaybackState s = lecteur == null ? null : lecteur.getPlaybackState(); return s != null && (s.getState() == PlaybackState.STATE_PLAYING || s.getState() == PlaybackState.STATE_BUFFERING); }

    /** À l'ouverture de la page, et quand l'accès change. */
    void etat() {
        dernierTitre = "\0"; // la page vient peut-être de s'ouvrir : renvoyer aussi la pochette
        if (acces()) try { if (!suivi) { sessions.addOnActiveSessionsChangedListener(change, oreille, main); suivi = true; } choisir(null); return; } catch (SecurityException e) { suivi = false; }
        lache(); envoyer();
    }
    private void choisir(List<MediaController> l) {
        if (l == null) try { l = sessions.getActiveSessions(oreille); } catch (SecurityException e) { lache(); envoyer(); return; }
        MediaController mieux = null;
        for (MediaController m : l) {
            if (m.getPackageName().equals(c.getPackageName())) continue;
            PlaybackState s = m.getPlaybackState(); if (s != null && s.getState() == PlaybackState.STATE_PLAYING) { mieux = m; break; }
            if (mieux == null || (lecteur != null && m.getSessionToken().equals(lecteur.getSessionToken()))) mieux = m;
        }
        if (mieux == null || lecteur == null || !mieux.getSessionToken().equals(lecteur.getSessionToken())) { if (lecteur != null) lecteur.unregisterCallback(vie); lecteur = mieux; if (mieux != null) mieux.registerCallback(vie, main); }
        envoyer();
    }
    private void lache() { if (lecteur != null) lecteur.unregisterCallback(vie); lecteur = null; if (suivi) sessions.removeOnActiveSessionsChangedListener(change); suivi = false; }

    private void envoyer() {
        JSONObject o = new JSONObject();
        try {
            o.put("e", "musique").put("acces", acces()).put("joue", joue());
            JSONArray a = new JSONArray(); for (String[] x : APPS) if (ouvrable(x[1]) != null) a.put(x[0]); o.put("apps", a);
            MediaMetadata m = lecteur == null ? null : lecteur.getMetadata();
            if (m != null) {
                String t = texte(m, MediaMetadata.METADATA_KEY_TITLE, MediaMetadata.METADATA_KEY_DISPLAY_TITLE), par = texte(m, MediaMetadata.METADATA_KEY_ARTIST, MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE);
                o.put("titre", t).put("artiste", par).put("app", nom(lecteur.getPackageName()));
                Bitmap b = m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART); if (b == null) b = m.getBitmap(MediaMetadata.METADATA_KEY_ART); if (b == null) b = m.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
                String cle = t + "|" + par + (b == null); if (b != null && !cle.equals(dernierTitre)) o.put("image", image(b)); dernierTitre = cle;
            }
        } catch (JSONException e) { return; }
        page.envoie(o); page.surLecture(joue());
    }
    private static String texte(MediaMetadata m, String a, String b) { CharSequence t = m.getText(a); if (t == null || t.length() == 0) t = m.getText(b); return t == null ? "" : t.length() > 120 ? t.subSequence(0, 120).toString() : t.toString(); }
    private static String image(Bitmap b) {
        float k = 160f / Math.max(b.getWidth(), b.getHeight()); Bitmap p = k < 1 ? Bitmap.createScaledBitmap(b, Math.max(1, Math.round(b.getWidth() * k)), Math.max(1, Math.round(b.getHeight() * k)), true) : b;
        ByteArrayOutputStream o = new ByteArrayOutputStream(); p.compress(Bitmap.CompressFormat.JPEG, 80, o); return "data:image/jpeg;base64," + Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
    }
    private String nom(String paquet) { PackageManager p = c.getPackageManager(); try { return p.getApplicationLabel(p.getApplicationInfo(paquet, 0)).toString(); } catch (PackageManager.NameNotFoundException e) { return ""; } }
    private Intent ouvrable(String paquet) { return c.getPackageManager().getLaunchIntentForPackage(paquet); }

    void fait(String f) {
        if (!f.equals("apres") && !f.equals("avant") && !f.equals("lecture")) return; // site plus récent que l'application
        if (lecteur != null) {
            MediaController.TransportControls t = lecteur.getTransportControls();
            if (f.equals("apres")) t.skipToNext(); else if (f.equals("avant")) t.skipToPrevious(); else if (joue()) t.pause(); else t.play();
            return;
        }
        int k = f.equals("apres") ? KeyEvent.KEYCODE_MEDIA_NEXT : f.equals("avant") ? KeyEvent.KEYCODE_MEDIA_PREVIOUS : KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        AudioManager a = c.getSystemService(AudioManager.class); a.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, k)); a.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, k));
    }
    void ouvre(String app, Context depuis) {
        for (String[] x : APPS) if (x[0].equals(app)) {
            Intent i = ouvrable(x[1]);
            if (i == null) i = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + x[1])).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { depuis.startActivity(i); } catch (ActivityNotFoundException e) { page.dis("Impossible d’ouvrir cette application."); }
        }
    }
    void demander(Context depuis) {
        if (depuis instanceof MainActivity) ((MainActivity) depuis).ailleurs();
        Intent liste = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NO_USER_ACTION), fiche = Build.VERSION.SDK_INT < 30 ? null : new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, oreille.flattenToString()).addFlags(Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        try { depuis.startActivity(fiche == null ? liste : fiche); } catch (RuntimeException e) { try { depuis.startActivity(liste); } catch (RuntimeException e2) { page.dis("Ce téléphone n’a pas ce réglage."); } }
    }
    void fini() { lache(); }
}
