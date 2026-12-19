package com.luodeng.huimen;

import android.content.Context;
import android.webkit.WebResourceResponse;

import androidx.webkit.WebViewAssetLoader;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.InputStreamReader;

/**
 * Serves /game/... from the newest game on the phone. The game bundled in the APK lives in
 * assets/game/; a downloaded one lives in files/game-current/. Each has a version.txt.
 */
public class GameFiles implements WebViewAssetLoader.PathHandler {
    private final Context ctx;

    GameFiles(Context ctx) { this.ctx = ctx.getApplicationContext(); }

    File downloadedDir() { return new File(ctx.getFilesDir(), "game-current"); }

    int bundledVersion() {
        try (InputStream in = ctx.getAssets().open("game/version.txt")) { return readInt(in); }
        catch (Exception e) { return 0; }
    }

    int downloadedVersion() {
        File f = new File(downloadedDir(), "version.txt");
        if (!f.isFile()) return 0;
        try (InputStream in = new FileInputStream(f)) { return readInt(in); }
        catch (Exception e) { return 0; }
    }

    /** The version that /game/ serves right now. */
    int currentVersion() { return Math.max(bundledVersion(), downloadedVersion()); }

    private boolean useDownloaded() { return downloadedVersion() > bundledVersion(); }

    @Override
    public WebResourceResponse handle(String path) {
        if (path.isEmpty()) path = "index.html";
        if (path.contains("..")) return null;
        try {
            if (path.equals("__app.js")) {
                return new WebResourceResponse("text/javascript", "utf-8",
                        ctx.getResources().openRawResource(R.raw.inject));
            }
            InputStream in;
            if (useDownloaded()) {
                File f = new File(downloadedDir(), path);
                if (!f.isFile()) return notFound();
                in = new FileInputStream(f);
            } else {
                in = ctx.getAssets().open("game/" + path);
            }
            if (path.equals("index.html")) in = withAppScript(in);
            String mime = mime(path);
            String enc = mime.startsWith("text/") || mime.endsWith("javascript") || mime.endsWith("json") ? "utf-8" : null;
            return new WebResourceResponse(mime, enc, in);
        } catch (Exception e) {
            return notFound();
        }
    }

    /** Adds the app's own script (settings row with the update button) to the game page. */
    private static InputStream withAppScript(InputStream in) throws Exception {
        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        String html = b.toString("utf-8");
        String tag = "<script src=\"__app.js\"></script>";
        int i = html.lastIndexOf("</body>");
        html = i >= 0 ? html.substring(0, i) + tag + html.substring(i) : html + tag;
        return new java.io.ByteArrayInputStream(html.getBytes("utf-8"));
    }

    private static WebResourceResponse notFound() {
        WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", null);
        r.setStatusCodeAndReasonPhrase(404, "Not Found");
        return r;
    }

    static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html") || l.endsWith(".htm")) return "text/html";
        if (l.endsWith(".js")) return "text/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".json")) return "application/json";
        if (l.endsWith(".webp")) return "image/webp";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".mp3")) return "audio/mpeg";
        if (l.endsWith(".mp4")) return "video/mp4";
        if (l.endsWith(".webm")) return "video/webm";
        if (l.endsWith(".ogg")) return "audio/ogg";
        if (l.endsWith(".wav")) return "audio/wav";
        if (l.endsWith(".woff2")) return "font/woff2";
        if (l.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }

    static int readInt(InputStream in) throws Exception {
        BufferedReader r = new BufferedReader(new InputStreamReader(in, "utf-8"));
        String line = r.readLine();
        return line == null ? 0 : Integer.parseInt(line.trim());
    }
}
