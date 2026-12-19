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
 * Reads version.json from the latest release. If the game there is newer than the one on the
 * phone, downloads game.zip, unpacks it next to the current copy and swaps it in. If the APK
 * itself is newer, reports the download link. Runs on launch, when the app comes back to the
 * front, and when the player presses 检查更新 in the game's settings.
 *
 * version.json: {"game": 12, "zip": "https://.../game.zip", "apk": 1, "apkUrl": "https://.../luodeng.apk"}
 */
public class Updater {
    /** Called on the UI thread. state: checking, latest, downloading, ready, apk, error. */
    interface Listener {
        void onUpdateStatus(String state, int version, String detail, boolean manual);
    }

    private final Activity act;
    private final GameFiles files;
    private final Listener listener;
    private volatile boolean busy;
    private volatile int readyVersion;
    private volatile long lastCheck;

    Updater(Activity act, GameFiles files, Listener listener) {
        this.act = act;
        this.files = files;
        this.listener = listener;
    }

    /** A downloaded version the page has not loaded yet, or 0. */
    int readyVersion() { return readyVersion; }

    void clearReady() { readyVersion = 0; }

    /** Background check, at most every 10 minutes. */
    void checkQuietly() {
        if (System.currentTimeMillis() - lastCheck < 10 * 60 * 1000) return;
        check(false);
    }

    void check(boolean manual) {
        String base = BuildConfig.UPDATE_BASE;
        if (base == null || base.isEmpty()) {
            post("error", 0, "这个安装包没有设置更新地址", manual);
            return;
        }
        if (busy) return;
        busy = true;
        lastCheck = System.currentTimeMillis();
        post("checking", 0, "", manual);
        new Thread(() -> {
            try {
                JSONObject v = new JSONObject(new String(get(base + "/version.json"), "utf-8"));
                int apk = v.optInt("apk", 0);
                String apkUrl = v.optString("apkUrl", "");
                int game = v.optInt("game", 0);
                String zip = v.optString("zip", "");
                if (apk > BuildConfig.VERSION_CODE && !apkUrl.isEmpty()) {
                    post("apk", apk, apkUrl, manual);
                }
                if (readyVersion >= game && readyVersion > 0) {
                    post("ready", readyVersion, "", manual);
                } else if (game > files.currentVersion() && !zip.isEmpty()) {
                    install(zip, game, manual);
                    readyVersion = game;
                    post("ready", game, "", manual);
                } else {
                    post("latest", files.currentVersion(), "", manual);
                }
            } catch (Exception e) {
                post("error", 0, "连不上更新服务器，等有网了再试", manual);
            } finally {
                busy = false;
            }
        }, "game-updater").start();
    }

    private void post(String state, int version, String detail, boolean manual) {
        act.runOnUiThread(() -> listener.onUpdateStatus(state, version, detail, manual));
    }

    private void install(String zipUrl, int version, boolean manual) throws Exception {
        File root = act.getFilesDir();
        File tmp = new File(root, "game-incoming");
        deleteTree(tmp);
        if (!tmp.mkdirs()) throw new Exception("mkdir");
        String tmpPath = tmp.getCanonicalPath() + File.separator;

        HttpURLConnection c = open(zipUrl);
        long total = c.getContentLengthLong();
        long done = 0;
        int lastPct = -1;
        try (CountingStream counted = new CountingStream(new BufferedInputStream(c.getInputStream()));
             ZipInputStream z = new ZipInputStream(counted)) {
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
                    while ((n = z.read(buf)) > 0) {
                        o.write(buf, 0, n);
                        if (total > 0) {
                            int pct = (int) (counted.count * 100 / total);
                            if (pct != lastPct && pct % 5 == 0) {
                                lastPct = pct;
                                post("downloading", version, String.valueOf(Math.min(pct, 99)), manual);
                            }
                        }
                    }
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

    /** Counts the compressed bytes read, for the progress figure. */
    private static class CountingStream extends java.io.FilterInputStream {
        volatile long count;
        CountingStream(InputStream in) { super(in); }
        @Override public int read() throws java.io.IOException {
            int b = super.read();
            if (b >= 0) count++;
            return b;
        }
        @Override public int read(byte[] b, int off, int len) throws java.io.IOException {
            int n = super.read(b, off, len);
            if (n > 0) count += n;
            return n;
        }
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
