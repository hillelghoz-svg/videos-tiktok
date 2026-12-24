package com.rallypote.app;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;

/** Le programme : prépare les deux sortes de notifications. */
public class Rallypote extends Application {
    static final String TRAJET = "trajet", ALERTES = "alertes";

    @Override public void onCreate() {
        super.onCreate();
        NotificationManager m = getSystemService(NotificationManager.class);
        NotificationChannel t = new NotificationChannel(TRAJET, "Trajet en cours", NotificationManager.IMPORTANCE_LOW);
        t.setDescription("Reste affichée tant que Rallypote utilise ta position."); t.setShowBadge(false);
        NotificationChannel a = new NotificationChannel(ALERTES, "Appels à l’aide et dangers", NotificationManager.IMPORTANCE_HIGH);
        a.setDescription("Quand le groupe a besoin de toi et que Rallypote n’est pas à l’écran."); a.setSound(null, null); // la voix du GPS parle déjà
        m.createNotificationChannel(t); m.createNotificationChannel(a);
    }
}
