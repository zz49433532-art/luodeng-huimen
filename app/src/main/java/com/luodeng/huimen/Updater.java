package com.luodeng.huimen;

import android.app.Activity;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * On every launch: read version.json from the release page. If the game there is newer than the
 * one on the phone, download game.zip, unpack it next to the current copy and swap it in, then
 * tell the activity. If the APK itself is newer, offer the download link.
 *
 * version.json: {"game": 12, "zip": "https://.../game.zip", "apk": 1, "apkUrl": "https://.../luodeng.apk"}
 */
public class Updater {
    interface Listener {
        void onGameReady(int version);
        void onNewApk(String url);
    }

    private final Activity act;
    private final GameFiles files;
    private final Listener listener;

    Updater(Activity act, GameFiles files, Listener listener) {
        this.act = act;
        this.files = files;
        this.listener = listener;
    }

    void check() {
        String base = BuildConfig.UPDATE_BASE;
        if (base == null || base.isEmpty()) return;
        new Thread(() -> {
            try {
                JSONObject v = new JSONObject(new String(get(base + "/version.json"), "utf-8"));
                int apk = v.optInt("apk", 0);
                String apkUrl = v.optString("apkUrl", "");
                if (apk > BuildConfig.VERSION_CODE && !apkUrl.isEmpty()) {
                    act.runOnUiThread(() -> listener.onNewApk(apkUrl));
                }
                int game = v.optInt("game", 0);
                String zip = v.optString("zip", "");
                if (game > files.currentVersion() && !zip.isEmpty()) {
                    install(zip, game);
                    act.runOnUiThread(() -> listener.onGameReady(game));
                }
            } catch (Exception ignored) {
                // No network or no update: keep playing the copy we have.
            }
        }, "game-updater").start();
    }

    private void install(String zipUrl, int version) throws Exception {
        File root = act.getFilesDir();
        File tmp = new File(root, "game-incoming");
        deleteTree(tmp);
        if (!tmp.mkdirs()) throw new Exception("mkdir");
        String tmpPath = tmp.getCanonicalPath() + File.separator;

        HttpURLConnection c = open(zipUrl);
        try (ZipInputStream z = new ZipInputStream(new BufferedInputStream(c.getInputStream()))) {
            ZipEntry e;
            byte[] buf = new byte[65536];
            while ((e = z.getNextEntry()) != null) {
                File out = new File(tmp, e.getName());
                if (!out.getCanonicalPath().startsWith(tmpPath)) throw new Exception("bad zip path");
                if (e.isDirectory()) { out.mkdirs(); continue; }
                File parent = out.getParentFile();
                if (parent != null) parent.mkdirs();
                try (OutputStream o = new FileOutputStream(out)) {
                    int n;
                    while ((n = z.read(buf)) > 0) o.write(buf, 0, n);
                }
            }
        } finally {
            c.disconnect();
        }
        // Sanity check, then write the version last so a half download is never used.
        if (!new File(tmp, "index.html").isFile()) throw new Exception("no index.html");
        try (OutputStream o = new FileOutputStream(new File(tmp, "version.txt"))) {
            o.write(String.valueOf(version).getBytes("utf-8"));
        }
        File cur = files.downloadedDir();
        File old = new File(root, "game-old");
        deleteTree(old);
        if (cur.exists() && !cur.renameTo(old)) deleteTree(cur);
        if (!tmp.renameTo(cur)) throw new Exception("swap failed");
        deleteTree(old);
    }

    private static HttpURLConnection open(String url) throws Exception {
        // Follow redirects by hand (GitHub release links redirect to another host).
        for (int i = 0; i < 6; i++) {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", "luodeng-huimen-app");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("redirect without location");
                url = new URL(new URL(url), loc).toString();
                continue;
            }
            if (code != 200) { c.disconnect(); throw new Exception("HTTP " + code); }
            return c;
        }
        throw new Exception("too many redirects");
    }

    private static byte[] get(String url) throws Exception {
        HttpURLConnection c = open(url + (url.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis());
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            return b.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    private static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }
}
