package com.rallypote.app;

import android.service.notification.NotificationListenerService;

/** Volontairement vide : Android réserve la lecture du titre en cours aux applications qui ont ce service. Aucune notification n'est regardée. */
public class Oreille extends NotificationListenerService {
    @Override public void onListenerConnected() { Page.surMusique(); }
    @Override public void onListenerDisconnected() { Page.surMusique(); }
}
