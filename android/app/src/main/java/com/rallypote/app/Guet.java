package com.rallypote.app;

import com.sun.jna.Native;
import com.sun.jna.Pointer;
import java.io.IOException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

/**
 * Reconnaît le nom du copilote dans le son du micro, sans réseau. Aucune dépendance à Android : se teste sur un ordinateur.
 * Deux temps : une écoute légère, limitée au nom et à des mots courants (les leurres), puis, si elle croit l'entendre,
 * une seconde écoute, libre, des deux dernières secondes. L'une sans l'autre se tromperait trop souvent.
 */
class Guet implements AutoCloseable {
    static final int HZ = 16_000, PAS = HZ / 10; // paquets de 0,1 s
    private static final int MEMOIRE = 24 * PAS;
    /** Absent de la bibliothèque Java, présent dans la partie native : le numéro d'un mot du modèle, ou -1. */
    private static class Mots { static { Native.register(Mots.class, "vosk"); } static native int vosk_model_find_word(Pointer m, String mot); }

    // Sans ces mots, tout ce qui ressemble un peu au nom serait pris pour lui (« pilote », « j'arrive », « Marcel »).
    private static final String LEURRES = "le la les un une des du de et est il elle on je tu nous vous ils elles que qui quoi où quand comment pourquoi mais ou donc car pas plus bien oui non ça ce cette ces mon ma mes ton ta tes son sa ses notre votre leur dans sur sous avec sans pour par chez vers entre après avant très trop peu tout tous toute rien encore déjà alors là ici aussi comme même être avoir faire dire aller voir venir prendre mettre suis es sommes êtes sont ai as a avons avez ont fait dit va vais vas allons allez vont était avait peut peux veux veut faut doit droite gauche route voiture moto sortie autoroute station essence péage mètres kilomètres minutes heure heures temps maison ville musique groupe attends regarde écoute tourne tournez arrive arrivé arrivée attention devant derrière police radar bouchon pause café manger bon bonne bonjour merci salut allô deux trois quatre cinq six sept huit neuf dix vingt cent mille monsieur madame homme femme enfant ami copain copine jour nuit monde vie chose petit grand autre y en au aux se si ne me te lui moi toi eux "
        + "pilote pilotes copie copié copier côté complot compote capote pelote corps cops hôte lot l'autre l'eau compile coca cop "
        + "j'arrive service jamais jardin vice vis avis parvis gare garde marcel marché marche marchait martial c'est mars mer sel";

    private final Recognizer oreille, libre; // libre : gardée d'une fois sur l'autre, la refaire coûte quatre fois plus de calcul
    private final List<String> noms = new ArrayList<>();
    private final short[] tour = new short[MEMOIRE]; private int ou; private int vus, reste = -1;

    /** Le nom écrit comme le modèle le connaît, ou null : on ne peut pas guetter un mot qu'il n'a jamais appris (« Rallypote »). */
    static String connu(Model m, String nom) {
        StringBuilder b = new StringBuilder();
        for (String mot : nom.toLowerCase(Locale.FRENCH).replaceAll("[^\\p{L}']+", " ").trim().split(" ")) {
            String d = mot.isEmpty() ? null : a(m, mot) ? mot : a(m, plat(mot)) ? plat(mot) : null; if (d == null) return null; b.append(b.length() == 0 ? "" : " ").append(d);
        }
        return b.toString();
    }
    private static boolean a(Model m, String mot) { return Mots.vosk_model_find_word(m.getPointer(), mot) >= 0; }
    private static String plat(String t) { return Normalizer.normalize(t, Normalizer.Form.NFD).replaceAll("\\p{M}", ""); }

    /** noms : formes déjà passées par connu(). « copilote » reste toujours accepté. */
    Guet(Model m, List<String> formes) throws IOException {
        Set<String> n = new LinkedHashSet<>(formes); n.add("copilote"); for (String x : n) noms.add(plat(x));
        Set<String> g = new LinkedHashSet<>(n); for (String l : LEURRES.split(" ")) if (a(m, l)) g.add(l); g.add("[unk]");
        oreille = new Recognizer(m, HZ, new JSONArray(g).toString()); libre = new Recognizer(m, HZ); libre.setMaxAlternatives(8);
    }

    /** Donne un paquet de son. Rend ce qui a été dit quand le nom y est, sinon null. */
    String entends(short[] s, int n) {
        for (int i = 0; i < n; i++) { tour[ou] = s[i]; ou = (ou + 1) % MEMOIRE; }
        boolean fini = oreille.acceptWaveForm(s, n);
        int k = compte(champ(fini ? oreille.getResult() : oreille.getPartialResult(), fini ? "text" : "partial"));
        if (k > vus && reste < 0) reste = 3; // le nom apparaît avant sa dernière syllabe : on attend 0,3 s avant de vérifier
        vus = fini ? 0 : k;
        if (reste < 0 || --reste >= 0) return null;
        String dit = verifie(); if (dit != null) { oreille.reset(); vus = 0; Arrays.fill(tour, (short) 0); } return dit;
    }
    private String verifie() {
        short[] b = new short[MEMOIRE]; System.arraycopy(tour, ou, b, 0, MEMOIRE - ou); System.arraycopy(tour, 0, b, MEMOIRE - ou, ou);
        try {
            libre.reset(); libre.acceptWaveForm(b, b.length);
            JSONArray l = new JSONObject(libre.getFinalResult()).getJSONArray("alternatives");
            for (int i = 0; i < l.length(); i++) { String t = l.getJSONObject(i).getString("text"); if (compte(t) > 0) return t; }
        } catch (JSONException e) { return null; }
        return null;
    }
    private int compte(String t) { int n = 0; String x = " " + plat(t) + " "; for (String nom : noms) for (int i = x.indexOf(" " + nom + " "); i >= 0; i = x.indexOf(" " + nom + " ", i + 1)) n++; return n; }
    private static String champ(String json, String k) { try { return new JSONObject(json).optString(k); } catch (JSONException e) { return ""; } }
    @Override public void close() { oreille.close(); libre.close(); }
}
