package com.rallypote.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.location.LocationRequest;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;

/**
 * Le trajet qui continue quand Rallypote n'est plus à l'écran : GPS, réseau et page restent en vie,
 * et une notification permanente le montre, avec son bouton « Éteindre ».
 */
public class RouteService extends Service implements LocationListener {
    static final int TRAJET = 1, ALERTE = 2;
    static final String ETEINDRE = "com.rallypote.app.ETEINDRE", MUSIQUE = "com.rallypote.app.MUSIQUE", REMETTRE = "com.rallypote.app.REMETTRE";
    /** Oublié allumé : seul et sans destination, vingt minutes hors de l'écran, même en roulant ; sinon trois heures sans bouger. */
    static final long OUBLI_SEUL = 20 * 60_000, OUBLI_GROUPE = 3 * 3600_000;
    @SuppressLint("StaticFieldLeak") private static RouteService vivant;
    private static boolean voulu;

    static boolean marche() { return voulu; }
    static boolean demarre(Context c) {
        try { c.startForegroundService(new Intent(c, RouteService.class)); voulu = true; } catch (RuntimeException e) { Log.w("Rallypote", e); return false; } // Android refuse depuis l'arrière-plan
        Page p = Page.ouverte(); if (p != null && p.ecran != null) p.ecran.reduction(); return true;
    }
    static void arrete(Context c) { voulu = false; if (vivant != null) vivant.stop(); Page p = Page.ouverte(); if (p != null && p.ecran != null) p.ecran.reduction(); }
    static void reprends() { if (vivant != null && voulu) vivant.suis(); }
    static void rafraichis(Context c) { if (vivant != null) vivant.montre(); }

    private LocationManager gps; private PowerManager.WakeLock reveil; private final Handler main = new Handler(Looper.getMainLooper());
    private int genre; private boolean suivi, finSuivi; private long dernierGps, bouge = SystemClock.elapsedRealtime(), vu = bouge; private Location ancre;
    /** Fenêtre fermée : le moteur web ralentit ses minuteries. On lui donne l'heure nous-mêmes. */
    private final Runnable tic = new Runnable() { @Override public void run() { Page p = Page.ouverte(); if (p != null && p.ecran == null) p.envoie("tic"); main.postDelayed(this, 2000); } };
    private final Runnable garde = new Runnable() { @Override public void run() { oubli(); if (vivant == RouteService.this) main.postDelayed(this, 60_000); } };

    @Override public void onCreate() { gps = getSystemService(LocationManager.class); reveil = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rallypote:trajet"); reveil.setReferenceCounted(false); }
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int f, int id) {
        String a = i == null ? null : i.getAction(); Page p = Page.ouverte();
        boolean vu1 = montre(); vivant = this; // pas avant : arrêter un service qui ne s'est pas encore montré ferait planter l'application
        if (!vu1 || p == null) { voulu = false; if (p != null && p.ecran != null) p.ecran.reduction(); if (p != null) p.envoie("gpsnon", "refus", false); stop(); return START_NOT_STICKY; }
        if (ETEINDRE.equals(a)) { p.eteindre(); if (!voulu) stop(); return START_NOT_STICKY; }
        if (!voulu) { stop(); return START_NOT_STICKY; } // arrêté avant même d'avoir commencé
        if (MUSIQUE.equals(a)) { p.musique.fait("lecture"); return START_NOT_STICKY; }
        if (REMETTRE.equals(a)) return START_NOT_STICKY; // montre() vient de la remettre
        suis(); return START_NOT_STICKY; // si Android arrête tout, la page n'existe plus : rien à relancer sans la personne
    }

    /** Affiche ou met à jour la notification permanente. Le micro n'est déclaré que lorsqu'il sert, et Android n'accepte de l'ajouter que si l'application est à l'écran. */
    private boolean montre() {
        Page p = Page.ouverte(); if (p == null) return muet();
        PendingIntent off = action(this, ETEINDRE);
        Notification n = new Notification.Builder(this, Rallypote.TRAJET).setSmallIcon(R.drawable.ic_route).setColor(getColor(R.color.rose)).setContentTitle(p.titre).setContentText(p.texte)
            .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_NAVIGATION).setVisibility(Notification.VISIBILITY_PUBLIC).setContentIntent(Page.revenir(this)).setDeleteIntent(action(this, REMETTRE))
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_off), "Éteindre", off).build()).build();
        if (Build.VERSION.SDK_INT >= 31) n = Notification.Builder.recoverBuilder(this, n).setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE).build();
        int lieu = ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION, veut = lieu;
        if (Build.VERSION.SDK_INT >= 30 && p.a(Manifest.permission.RECORD_AUDIO) && (p.micro || (p.fond && genre != 0 && genre != lieu))) veut |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
        for (int g : veut == lieu ? new int[]{lieu} : new int[]{veut, lieu}) try { if (Build.VERSION.SDK_INT >= 29) startForeground(TRAJET, n, g); else startForeground(TRAJET, n); genre = g; return true; } catch (RuntimeException e) { Log.w("Rallypote", "premier plan refusé", e); }
        return false;
    }
    /** Démarré alors que la page n'existe plus : Android exige quand même une notification avant l'arrêt. */
    private boolean muet() { try { startForeground(TRAJET, new Notification.Builder(this, Rallypote.TRAJET).setSmallIcon(R.drawable.ic_route).setContentTitle("Rallypote").build()); } catch (RuntimeException e) { Log.w("Rallypote", e); } return false; }
    static PendingIntent action(Context c, String a) { return PendingIntent.getForegroundService(c, 0, new Intent(c, RouteService.class).setAction(a), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    @SuppressLint("MissingPermission") private void suis() {
        Page p = Page.ouverte(); if (p == null || !p.situe()) return;
        boolean fin = p.a(Manifest.permission.ACCESS_FINE_LOCATION), un = false;
        if (suivi && fin == finSuivi) return;
        if (suivi) gps.removeUpdates(this); finSuivi = fin; // position exacte accordée en route : une demande déjà faite resterait floue
        try {
            if (Build.VERSION.SDK_INT >= 31 && gps.getAllProviders().contains(LocationManager.FUSED_PROVIDER)) { gps.requestLocationUpdates(LocationManager.FUSED_PROVIDER, new LocationRequest.Builder(1000).setMinUpdateIntervalMillis(500).setQuality(LocationRequest.QUALITY_HIGH_ACCURACY).build(), getMainExecutor(), this); un = true; }
            else for (String x : fin ? new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER} : new String[]{LocationManager.NETWORK_PROVIDER}) if (gps.getAllProviders().contains(x)) { gps.requestLocationUpdates(x, 1000, 0, this, Looper.getMainLooper()); un = true; }
        } catch (RuntimeException e) { Log.w("Rallypote", e); }
        suivi = un; if (!un || (Build.VERSION.SDK_INT >= 28 && !gps.isLocationEnabled())) p.envoie("gpsnon", "eteint", un);
        reveil.acquire(10 * 60_000); bouge = SystemClock.elapsedRealtime(); main.removeCallbacks(garde); main.postDelayed(garde, 60_000); main.removeCallbacks(tic); main.postDelayed(tic, 2000);
    }

    @Override public void onLocationChanged(Location l) {
        long t = SystemClock.elapsedRealtime(); reveil.acquire(10 * 60_000); // renouvelé à chaque position : sans position, le téléphone peut dormir
        if (LocationManager.GPS_PROVIDER.equals(l.getProvider())) dernierGps = t; else if (LocationManager.NETWORK_PROVIDER.equals(l.getProvider()) && dernierGps > 0 && t - dernierGps < 10_000) return; // l'antenne, bien moins précise, ne remplace pas le GPS
        Page p = Page.ouverte(); if (p == null) { stop(); return; }
        if (ancre == null || l.distanceTo(ancre) > 100 + l.getAccuracy()) { ancre = l; bouge = t; }
        p.position(l);
    }
    @Override public void onProviderDisabled(String x) { Page p = Page.ouverte(); if (p != null) p.envoie("gpsnon", "eteint", Build.VERSION.SDK_INT >= 28 && !gps.isLocationEnabled()); }
    @Override public void onProviderEnabled(String x) {}
    @SuppressWarnings("deprecation") @Override public void onStatusChanged(String x, int s, android.os.Bundle b) {}

    private void oubli() {
        Page p = Page.ouverte(); long t = SystemClock.elapsedRealtime(); if (p == null) { stop(); return; }
        if ((!p.fond && !p.mini) || p.aide) { vu = bouge = t; return; } if (!p.seul) vu = t;
        if (t - vu > OUBLI_SEUL || t - bouge > OUBLI_GROUPE) p.eteindre();
    }

    private void stop() { gps.removeUpdates(this); suivi = false; main.removeCallbacks(garde); main.removeCallbacks(tic); if (reveil.isHeld()) reveil.release(); stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); if (vivant == this) vivant = null; }
    @Override public void onDestroy() { if (vivant == this || vivant == null) { voulu = false; stop(); Page p = Page.ouverte(); if (p != null && p.ecran != null) p.ecran.reduction(); } }
}
