package com.rallypote.app;

import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ResolveInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.media.MediaMetadata;
import android.media.browse.MediaBrowser;
import android.media.session.MediaController;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.KeyEvent;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Le lecteur de musique du téléphone, commandé comme par les boutons d'un casque.
 * Le titre n'est pas garanti : l'accès aux notifications le donnerait toujours, mais Play Protect bloque alors l'installation à la main.
 * On le lit donc seulement quand le lecteur le donne de lui-même : à qui se branche dessus, ou par les annonces de Spotify.
 */
class Musique {
    private static final String[][] APPS = {{"spotify", "com.spotify.music"}, {"deezer", "deezer.android.app"}, {"youtube", "com.google.android.apps.youtube.music"}, {"apple", "com.apple.android.music"}};
    private static final String SPOTIFY = "com.spotify.music.";
    private final Context c; private final Page page; private final AudioManager son; private final Handler main = new Handler(Looper.getMainLooper());
    private int n = -1; // combien d'applications font entendre de la musique ou une vidéo
    private final Map<String, Branche> branches = new HashMap<>();
    private final Runnable perime = () -> envoie(null, "", ""); // un vieux titre ne reste pas affiché

    private final AudioManager.AudioPlaybackCallback sons = new AudioManager.AudioPlaybackCallback() {
        @Override public void onPlaybackConfigChanged(List<AudioPlaybackConfiguration> l) { compte(l); }
    };
    /** Spotify annonce le titre si « Statut de diffusion de l'appareil » est activé chez lui. N'importe quelle application peut l'imiter : seulement affiché. */
    private final BroadcastReceiver titres = new BroadcastReceiver() {
        @Override public void onReceive(Context x, Intent i) {
            try {
                Boolean joue = i.hasExtra("playing") ? i.getBooleanExtra("playing", false) : null;
                if ((SPOTIFY + "metadatachanged").equals(i.getAction())) expire(i.getIntExtra("length", 0));
                envoie(joue, i.getStringExtra("track"), i.getStringExtra("artist"));
            } catch (RuntimeException e) { Log.w("Rallypote", "annonce de musique illisible"); }
        }
    };

    @android.annotation.SuppressLint("UnspecifiedRegisterReceiverFlag") // avant Android 13, le choix n'existe pas
    Musique(Context c, Page page) {
        this.c = c; this.page = page; son = c.getSystemService(AudioManager.class); son.registerAudioPlaybackCallback(sons, main);
        IntentFilter f = new IntentFilter(SPOTIFY + "metadatachanged"); f.addAction(SPOTIFY + "playbackstatechanged");
        if (Build.VERSION.SDK_INT >= 33) c.registerReceiver(titres, f, Context.RECEIVER_EXPORTED); else c.registerReceiver(titres, f);
    }
    private boolean fini;
    void fini() { if (fini) return; fini = true; son.unregisterAudioPlaybackCallback(sons); c.unregisterReceiver(titres); main.removeCallbacks(perime); for (Branche b : branches.values()) b.coupe(); branches.clear(); }

    /** Dit à la page quelles applications de musique sont installées, et si quelque chose joue. */
    void etat() {
        JSONArray a = new JSONArray(); for (String[] x : APPS) if (ouvrable(x[1]) != null) a.put(x[0]);
        n = joueurs(son.getActivePlaybackConfigurations());
        try { page.envoie(new JSONObject().put("e", "musique").put("apps", a).put("n", n)); } catch (JSONException e) { /* impossible */ }
        if (n > 0) branche(); for (Branche b : branches.values()) b.dis();
    }
    private static int joueurs(List<AudioPlaybackConfiguration> l) { int k = 0; for (AudioPlaybackConfiguration p : l) if (p.getAudioAttributes().getUsage() == AudioAttributes.USAGE_MEDIA) k++; return k; }
    private void compte(List<AudioPlaybackConfiguration> l) { int k = joueurs(l); if (k == n) return; n = k; if (n > 0 && !page.fond) branche(); envoie(null, null, null); }
    private void expire(long ms) { main.removeCallbacks(perime); if (ms > 0) main.postDelayed(perime, ms + 60_000); }
    private void envoie(Boolean joue, String titre, String artiste) {
        try {
            JSONObject o = new JSONObject().put("e", "musique").put("n", Math.max(0, n)); if (joue != null) o.put("joue", joue.booleanValue());
            if (titre != null) o.put("titre", titre).put("artiste", artiste == null ? "" : artiste); page.envoie(o);
        } catch (JSONException e) { /* impossible */ }
    }
    private Intent ouvrable(String paquet) { return c.getPackageManager().getLaunchIntentForPackage(paquet); }

    /** Se présente une seule fois à chaque lecteur installé, et seulement quand de la musique joue : se brancher peut le réveiller. */
    private void branche() {
        for (String[] x : APPS) if (!branches.containsKey(x[1]) && ouvrable(x[1]) != null)
            for (ResolveInfo r : c.getPackageManager().queryIntentServices(new Intent("android.media.browse.MediaBrowserService").setPackage(x[1]), 0)) { branches.put(x[1], new Branche(new ComponentName(r.serviceInfo.packageName, r.serviceInfo.name))); break; }
    }
    private class Branche extends MediaBrowser.ConnectionCallback {
        private MediaBrowser lien; private MediaController vu;
        private final MediaController.Callback suite = new MediaController.Callback() {
            @Override public void onMetadataChanged(MediaMetadata m) { dis(); }
            @Override public void onPlaybackStateChanged(PlaybackState p) { dis(); }
            @Override public void onSessionDestroyed() { coupe(); branches.values().remove(Branche.this); }
        };
        Branche(ComponentName qui) { try { lien = new MediaBrowser(c, qui, this, null); lien.connect(); } catch (RuntimeException e) { lien = null; } }
        @Override public void onConnected() { try { vu = new MediaController(c, lien.getSessionToken()); vu.registerCallback(suite, main); dis(); } catch (RuntimeException e) { coupe(); } }
        @Override public void onConnectionFailed() { lien = null; } // ce lecteur ne parle qu'aux applications qu'il connaît
        @Override public void onConnectionSuspended() { coupe(); branches.values().remove(Branche.this); }
        void dis() {
            PlaybackState p = vu == null ? null : vu.getPlaybackState(); if (p == null) return; int e = p.getState(); boolean joue = e == PlaybackState.STATE_PLAYING || e == PlaybackState.STATE_BUFFERING;
            if (!joue) { for (Branche b : branches.values()) if (b != this && b.joue()) return; if (e != PlaybackState.STATE_PAUSED) return; } // un autre lecteur a la main
            MediaMetadata m = vu.getMetadata(); String t = m == null ? null : m.getString(MediaMetadata.METADATA_KEY_TITLE), a = m == null ? null : m.getString(MediaMetadata.METADATA_KEY_ARTIST);
            if (t != null) main.removeCallbacks(perime); envoie(joue, t, a);
        }
        boolean joue() { PlaybackState p = vu == null ? null : vu.getPlaybackState(); return p != null && p.getState() == PlaybackState.STATE_PLAYING; }
        void coupe() { if (vu != null) vu.unregisterCallback(suite); vu = null; if (lien != null) lien.disconnect(); lien = null; }
    }

    void fait(String f) {
        if (!f.equals("apres") && !f.equals("avant") && !f.equals("lecture") && !f.equals("joue") && !f.equals("pause")) return; // site plus récent que l'application
        int k = f.equals("apres") ? KeyEvent.KEYCODE_MEDIA_NEXT : f.equals("avant") ? KeyEvent.KEYCODE_MEDIA_PREVIOUS : f.equals("joue") ? KeyEvent.KEYCODE_MEDIA_PLAY : f.equals("pause") ? KeyEvent.KEYCODE_MEDIA_PAUSE : KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        son.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, k)); son.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, k));
    }
    void ouvre(String app, Context depuis) {
        for (String[] x : APPS) if (x[0].equals(app)) {
            Intent i = ouvrable(x[1]);
            if (i == null) i = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + x[1])).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { depuis.startActivity(i); } catch (ActivityNotFoundException e) { page.dis("Impossible d’ouvrir cette application."); }
        }
    }
}
