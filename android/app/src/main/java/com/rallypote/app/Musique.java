package com.rallypote.app;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import android.view.KeyEvent;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Le lecteur de musique déjà ouvert sur le téléphone, commandé comme par les boutons d'un casque.
 * Pas de titre affiché : Android le réserve aux applications qui ont accès aux notifications, et Play Protect bloque alors leur installation à la main.
 */
class Musique {
    private static final String[][] APPS = {{"spotify", "com.spotify.music"}, {"deezer", "deezer.android.app"}, {"youtube", "com.google.android.apps.youtube.music"}, {"apple", "com.apple.android.music"}};
    private final Context c; private final Page page;

    Musique(Context c, Page page) { this.c = c; this.page = page; }

    /** Dit à la page quelles applications de musique sont installées. */
    void etat() {
        JSONArray a = new JSONArray(); for (String[] x : APPS) if (ouvrable(x[1]) != null) a.put(x[0]);
        try { page.envoie(new JSONObject().put("e", "musique").put("apps", a)); } catch (JSONException e) { /* impossible */ }
    }
    private Intent ouvrable(String paquet) { return c.getPackageManager().getLaunchIntentForPackage(paquet); }

    void fait(String f) {
        if (!f.equals("apres") && !f.equals("avant") && !f.equals("lecture")) return; // site plus récent que l'application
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
}
