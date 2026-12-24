package com.rallypote.app;

import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Ce qui se dit et ce qui s'entend : voix du téléphone, dictée du copilote, musique plus basse pendant qu'on parle. */
class Voix {
    private static final AudioAttributes GUIDAGE = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    private final Context c; private final Page page; private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech bouche; private boolean prete; private final List<Runnable> attente = new ArrayList<>();
    private SpeechRecognizer oreille;
    private final AudioManager son; private AudioFocusRequest focus;

    Voix(Context c, Page page) { this.c = c; this.page = page; son = c.getSystemService(AudioManager.class); }

    void dis(int id, String texte, float volume) {
        Runnable r = () -> {
            Bundle b = new Bundle(); b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume);
            if (bouche == null || bouche.speak(texte, TextToSpeech.QUEUE_ADD, b, String.valueOf(id)) != TextToSpeech.SUCCESS) { page.envoie("dit", "id", id, "rate", true); if (bouche != null) { bouche.shutdown(); bouche = null; prete = false; } } // la phrase suivante refera le moteur
        };
        if (bouche != null && prete) { r.run(); return; }
        attente.add(r); if (bouche != null) return;
        bouche = new TextToSpeech(c, statut -> main.post(() -> {
            if (bouche == null) return;
            if (statut == TextToSpeech.SUCCESS) {
                bouche.setLanguage(Locale.FRANCE); bouche.setAudioAttributes(GUIDAGE);
                bouche.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String i) { retour(i, "debut"); }
                    @Override public void onDone(String i) { retour(i, null); }
                    @Override public void onStop(String i, boolean coupe) { retour(i, null); }
                    @SuppressWarnings("deprecation") @Override public void onError(String i) { retour(i, "rate"); }
                });
                prete = true;
            } else { bouche.shutdown(); bouche = null; } // r.run() dira que c'est raté
            List<Runnable> l = new ArrayList<>(attente); attente.clear(); for (Runnable x : l) x.run();
        }));
    }
    private void retour(String i, String k) { main.post(() -> { int id = Integer.parseInt(i); if (k == null) page.envoie("dit", "id", id); else page.envoie("dit", "id", id, k, true); }); }
    void taire() { attente.clear(); if (bouche != null && prete) bouche.stop(); }

    void ecoute(boolean on) {
        if (oreille != null) { oreille.setRecognitionListener(null); oreille.cancel(); oreille.destroy(); oreille = null; }
        if (!on) return;
        if (!SpeechRecognizer.isRecognitionAvailable(c)) { page.envoie("sourd", "erreur", "service-not-allowed"); return; }
        SpeechRecognizer r = oreille = SpeechRecognizer.createSpeechRecognizer(c);
        r.setRecognitionListener(new RecognitionListener() {
            private void entendu(Bundle b, boolean fini) { ArrayList<String> l = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); if (oreille == r && l != null && !l.isEmpty() && !l.get(0).isEmpty()) page.envoie("entendu", "texte", l.get(0), "fini", fini); }
            private void fin(String erreur) { if (oreille != r) return; ecoute(false); if (erreur == null) page.envoie("sourd"); else page.envoie("sourd", "erreur", erreur); }
            @Override public void onPartialResults(Bundle b) { entendu(b, false); }
            @Override public void onResults(Bundle b) { entendu(b, true); fin(null); }
            @Override public void onError(int e) {
                fin(e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "no-speech" : e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || e == SpeechRecognizer.ERROR_SERVER ? "network" : e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "not-allowed" : "aborted");
            }
            @Override public void onReadyForSpeech(Bundle b) {} @Override public void onBeginningOfSpeech() {} @Override public void onRmsChanged(float v) {}
            @Override public void onBufferReceived(byte[] b) {} @Override public void onEndOfSpeech() {} @Override public void onEvent(int t, Bundle b) {}
        });
        r.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fr-FR").putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true).putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, c.getPackageName()));
    }

    /** Demande aux autres applications de baisser le son ; Android le remonte dès qu'on rend la main. */
    void baisse(boolean on) {
        if (on == (focus != null)) return;
        if (on) { focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(GUIDAGE).setOnAudioFocusChangeListener(x -> {}).build(); son.requestAudioFocus(focus); }
        else { son.abandonAudioFocusRequest(focus); focus = null; }
    }
    void fini() { ecoute(false); baisse(false); attente.clear(); if (bouche != null) { bouche.stop(); bouche.shutdown(); bouche = null; prete = false; } }
}
