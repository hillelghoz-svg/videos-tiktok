package com.rallypote.app;

import android.content.ContentProvider;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Fichiers créés par la page (trajet, image, mes données) : à garder dans Téléchargements, ou à donner à une autre application. */
public class Fichiers extends ContentProvider {
    private static File dossier(Context c) { return new File(c.getCacheDir(), "partage"); }

    static String net(String nom) {
        String n = nom == null ? "" : nom.replaceAll("[^\\p{L}\\p{N} ._-]", "").replaceAll("^\\.+", "").trim();
        return n.isEmpty() ? "rallypote" : n.length() > 80 ? n.substring(n.length() - 80) : n;
    }

    static boolean garder(Context c, String nom, String mime, byte[] octets) throws IOException {
        if (Build.VERSION.SDK_INT < 29) return false; // avant Android 10 il faudrait un droit de plus : on partage à la place
        ContentResolver r = c.getContentResolver(); ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, net(nom)); v.put(MediaStore.MediaColumns.MIME_TYPE, mime); v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        Uri u = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (u == null) return false;
        try (OutputStream o = r.openOutputStream(u)) { if (o == null) return false; o.write(octets); }
        return true;
    }

    static Intent partager(Context c, String nom, String mime, byte[] octets) throws IOException {
        File d = dossier(c); File[] vieux = d.listFiles(); if (vieux != null) for (File f : vieux) f.delete();
        d.mkdirs(); File f = new File(d, net(nom));
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(octets); }
        Uri u = new Uri.Builder().scheme("content").authority(c.getPackageName() + ".fichiers").appendPath(f.getName()).build();
        Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(android.content.ClipData.newRawUri(nom, u)); return i;
    }

    private File trouve(Uri u) throws FileNotFoundException {
        File f = new File(dossier(getContext()), net(u.getLastPathSegment()));
        if (!f.isFile()) throw new FileNotFoundException(); return f;
    }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { return ParcelFileDescriptor.open(trouve(u), ParcelFileDescriptor.MODE_READ_ONLY); }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        try { File f = trouve(u); c.addRow(new Object[]{f.getName(), f.length()}); } catch (FileNotFoundException e) { /* liste vide */ }
        return c;
    }
    @Override public String getType(Uri u) {
        String n = String.valueOf(u.getLastPathSegment()), t = MimeTypeMap.getSingleton().getMimeTypeFromExtension(n.substring(n.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT));
        return t == null ? "application/octet-stream" : t;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
