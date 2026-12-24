package com.rallypote.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioRecordingConfiguration;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.vosk.LibVosk;
import org.vosk.LogLevel;
import org.vosk.Model;

/**
 * « Copilote mains libres » : attend le nom du copilote. Tout se passe dans le téléphone, sans réseau, sans bip, et aucun son n'est gardé.
 * Le nom entendu, le micro est rendu, puis la page lance la dictée habituelle (Voix.ecoute) pour la question.
 * Toutes les méthodes s'appellent depuis le fil principal ; le travail se fait sur un seul autre fil.
 */
class Veille {
    static { System.setProperty("jna.encoding", "UTF-8"); } // avant le premier appel à Vosk, sinon les accents peuvent se perdre
    static final String ADRESSE = "https://huggingface.co/rhasspy/vosk-models/resolve/8e5f85a35b402c35022b5af62c101dd6a06d0219/fr/vosk-model-small-fr-0.22.zip";
    static final String EMPREINTE = "cabf6180e177eb9b3a9a9d43a437bd5e549f3a7d09525e5d69a3fed787be12ad";
    static final long TAILLE = 42_233_323, PLACE = 130_000_000, DEPLIE_MAX = 90_000_000;

    private final Context c; private final Page page; private final Handler main = new Handler(Looper.getMainLooper()); private final AudioManager son;
    private final ExecutorService fil = Executors.newSingleThreadExecutor(r -> new Thread(r, "veille"));
    private final File dossier, zip;
    private volatile int tour; private volatile boolean charge, finie; // tour : change à chaque départ ou arrêt, ce qui termine l'écoute précédente
    private Model modele; // modele : seulement sur « veille »

    Veille(Context c, Page page) { this.c = c; this.page = page; son = c.getSystemService(AudioManager.class); dossier = new File(c.getNoBackupFilesDir(), "oreille-fr-0.22"); zip = new File(c.getNoBackupFilesDir(), "oreille.zip"); }

    boolean prete() { return new File(dossier, "am/final.mdl").exists(); }
    void etat() { dis(charge ? "charge" : prete() ? "prete" : "absente"); }
    private void dis(String etat, Object... plus) { main.post(() -> { if (finie) return; Object[] kv = new Object[plus.length + 2]; kv[0] = "etat"; kv[1] = etat; System.arraycopy(plus, 0, kv, 2, plus.length); page.envoie("veille", kv); }); }

    /* Écoute. */
    void ecoute(boolean oui, String nom) {
        if (!oui) { arrete(null); return; }
        if (!prete()) { etat(); return; }
        if (!page.a(Manifest.permission.RECORD_AUDIO)) { dis("refus"); return; }
        int t = ++tour; fil.execute(() -> { try { guette(t, nom); } catch (IOException | RuntimeException | LinkageError e) { Log.w("Rallypote", "veille", e); if (t == tour) dis("panne"); } });
    }
    /** apres : lancé quand le micro est vraiment rendu ; deux micros ouverts ensemble ne marchent pas. */
    void arrete(Runnable apres) { tour++; if (apres != null) fil.execute(() -> main.post(apres)); } // même déjà arrêtée : l'écoute précédente finit peut-être son dernier paquet

    @SuppressLint("MissingPermission") private void guette(int t, String nom) throws IOException {
        if (t != tour) return;
        if (modele == null) { LibVosk.setLogLevel(LogLevel.WARNINGS); modele = new Model(dossier.getPath()); }
        List<String> formes = new ArrayList<>(); String f = nom == null || nom.isEmpty() ? "copilote" : Guet.connu(modele, nom); if (f != null) formes.add(f);
        dis("ecoute", "connu", f != null); // nom inconnu : seul « Copilote » marche, la page le dit
        AudioRecord micro = null; short[] s = new short[Guet.PAS]; int rates = 0, vides = 0, i10 = 0; boolean sourd = false, pris = false;
        try (Guet g = new Guet(modele, formes)) {
            while (t == tour) {
                boolean appel = son.getMode() != AudioManager.MODE_NORMAL; // appel téléphonique, ou autre application qui parle
                if (micro == null && !appel) micro = ouvre();
                int n = appel || micro == null ? -1 : micro.read(s, 0, s.length);
                if (n <= 0) {
                    if (micro != null) { micro.release(); micro = null; }
                    if (!appel && ++rates > 20 && Build.VERSION.SDK_INT >= 29) { dis("panne"); return; }
                    if (!sourd) { sourd = true; dis("occupee"); }
                    SystemClock.sleep(appel ? 1000 : 500); continue;
                }
                rates = 0; boolean vide = true; for (int i = 0; i < n && vide; i++) vide = s[i] == 0;
                // Micro coupé dans les réglages rapides, ou pris par une autre application : Android donne du silence parfait.
                if (i10++ % 10 == 0) pris = muet(micro); vides = vide || pris ? vides + 1 : 0;
                if (vides == 30 && !sourd) { sourd = true; dis("occupee"); } else if (vides == 0 && sourd) { sourd = false; dis("ecoute", "connu", f != null); }
                if (vides > 0) continue;
                String dit = g.entends(s, n);
                if (dit != null && t == tour) { micro.release(); micro = null; main.post(() -> { if (t == tour && !finie) { tour++; page.envoie("appel", "texte", dit); } }); return; }
            }
        } finally { if (micro != null) micro.release(); }
    }
    @SuppressLint("MissingPermission") private AudioRecord ouvre() {
        int min = AudioRecord.getMinBufferSize(Guet.HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        try {
            // Une seconde de réserve : la vérification du nom dure un peu, rien ne doit se perdre.
            AudioRecord r = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, Guet.HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 2 * Guet.HZ));
            if (r.getState() != AudioRecord.STATE_INITIALIZED) { r.release(); return null; }
            r.startRecording(); if (r.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) { r.release(); return null; } return r;
        } catch (RuntimeException e) { Log.w("Rallypote", "micro", e); return null; }
    }
    private static boolean muet(AudioRecord r) { if (Build.VERSION.SDK_INT < 29) return false; AudioRecordingConfiguration k = r.getActiveRecordingConfiguration(); return k != null && k.isClientSilenced(); }

    /* Modèle : 42 Mo, une seule fois, après accord. */
    void telecharge() {
        if (charge) return; if (prete()) { etat(); return; } charge = true; dis("charge", "pct", 0);
        new Thread(() -> {
            String erreur = null;
            try { if (c.getNoBackupFilesDir().getUsableSpace() < PLACE) erreur = "place"; else { recupere(); if (!empreinte(zip).equals(EMPREINTE)) { zip.delete(); erreur = "abime"; } else deplie(); } }
            catch (IOException | java.security.GeneralSecurityException | RuntimeException e) { Log.w("Rallypote", "modèle", e); erreur = "reseau"; }
            charge = false; if (erreur == null) dis("prete"); else dis("absente", "erreur", erreur);
        }, "modele").start();
    }
    private void recupere() throws IOException {
        long deja = zip.length(); if (deja == TAILLE) return; if (deja > TAILLE) { zip.delete(); deja = 0; }
        HttpURLConnection h = (HttpURLConnection) new URL(ADRESSE).openConnection(); h.setConnectTimeout(15_000); h.setReadTimeout(20_000); // HTTPS reste en HTTPS pendant la redirection
        if (deja > 0) h.setRequestProperty("Range", "bytes=" + deja + "-");
        try {
            int code = h.getResponseCode(); if (code != 200 && code != 206) throw new IOException("réponse " + code); if (code == 200) deja = 0;
            try (InputStream i = h.getInputStream(); OutputStream o = new FileOutputStream(zip, code == 206)) {
                byte[] b = new byte[65_536]; int n, avant = -1;
                while ((n = i.read(b)) > 0) { if (finie) throw new IOException("arrêt"); deja += n; if (deja > TAILLE) throw new IOException("trop long"); o.write(b, 0, n); int p = (int) (100 * deja / TAILLE); if (p / 5 != avant / 5 || avant < 0) dis("charge", "pct", avant = p); }
            }
            if (deja != TAILLE) throw new IOException("coupé"); // la suite reprendra où on en était
        } finally { h.disconnect(); }
    }
    static String empreinte(File f) throws IOException, java.security.GeneralSecurityException {
        MessageDigest d = MessageDigest.getInstance("SHA-256"); byte[] b = new byte[65_536]; try (InputStream i = new FileInputStream(f)) { int n; while ((n = i.read(b)) > 0) d.update(b, 0, n); }
        StringBuilder x = new StringBuilder(); for (byte o : d.digest()) x.append(String.format("%02x", o)); return x.toString();
    }
    /** Déplié à côté puis renommé : une coupure en plein milieu ne laisse jamais un modèle incomplet. */
    private void deplie() throws IOException {
        File neuf = new File(c.getNoBackupFilesDir(), "oreille.neuf"); efface(neuf); String base = neuf.getCanonicalPath() + File.separator; long total = 0;
        try (ZipInputStream z = new ZipInputStream(new BufferedInputStream(new FileInputStream(zip)))) {
            byte[] b = new byte[65_536];
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                String nom = e.getName().substring(e.getName().indexOf('/') + 1); if (nom.isEmpty()) continue; // sans le dossier du dessus
                File f = new File(neuf, nom); if (!f.getCanonicalPath().startsWith(base)) throw new IOException("chemin"); if (e.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs(); try (OutputStream o = new FileOutputStream(f)) { int n; while ((n = z.read(b)) > 0) { if ((total += n) > DEPLIE_MAX) throw new IOException("trop gros"); o.write(b, 0, n); } }
            }
        }
        efface(dossier); if (!neuf.renameTo(dossier)) throw new IOException("rangement"); zip.delete();
    }
    /** « Effacer » dans le Menu : rend la place prise. */
    void oublie() { arrete(null); fil.execute(() -> { libere(); efface(dossier); zip.delete(); etat(); }); }
    private static void efface(File f) { File[] l = f.listFiles(); if (l != null) for (File x : l) efface(x); f.delete(); }
    private void libere() { if (modele != null) { modele.close(); modele = null; } }
    void fini() { if (finie) return; arrete(null); finie = true; fil.execute(this::libere); fil.shutdown(); }
}
