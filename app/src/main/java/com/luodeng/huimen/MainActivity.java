package com.luodeng.huimen;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

/**
 * A full-screen WebView that plays the game from https://appassets.androidplatform.net/game/.
 * The files come from the newest copy on the phone: either the one inside the APK or one the
 * Updater downloaded. The address never changes, so saves (localStorage) survive updates.
 */
public class MainActivity extends Activity implements Updater.Listener {
    static final String HOME = "https://appassets.androidplatform.net/game/index.html";

    private WebView web;
    private GameFiles files;
    private Updater updater;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        files = new GameFiles(this);

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/game/", files)
                .build();

        web = new WebView(this);
        web.setBackgroundColor(0xff07090f);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) return false;
                // Any outside link opens in the phone's browser.
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "LuodengApp");
        setContentView(web);
        hideBars();
        wantFps(90);

        if (state != null) web.restoreState(state);
        else web.loadUrl(HOME);

        updater = new Updater(this, files, this);
        updater.check(false);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        hideBars();
        if (updater != null) updater.checkQuietly();
    }

    @Override
    public void onBackPressed() {
        new AlertDialog.Builder(this)
                .setMessage("退出《落灯：回门》？进度会自动保存。")
                .setPositiveButton("退出", (d, w) -> finish())
                .setNegativeButton("继续玩", null)
                .show();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    /**
     * Ask the phone for a screen mode at least this fast, at the resolution it has now, or the
     * fastest one there is. Many phones hold an app at 60 unless it asks. The game's 帧数上限
     * setting calls this through window.LuodengApp.fps.
     */
    @SuppressWarnings("deprecation")
    private void wantFps(int fps) {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            Display d = getWindowManager().getDefaultDisplay();
            Display.Mode cur = d.getMode(), best = null;
            for (Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() != cur.getPhysicalWidth() || m.getPhysicalHeight() != cur.getPhysicalHeight()) continue;
                if (best == null) { best = m; continue; }
                float r = m.getRefreshRate(), b = best.getRefreshRate();
                boolean okR = r >= fps - 1, okB = b >= fps - 1;
                // the slowest mode that is fast enough; if none is, the fastest
                if (okR && okB ? r < b : okR || (!okB && r > b)) best = m;
            }
            if (best == null) return;
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.preferredDisplayModeId = best.getModeId();
            getWindow().setAttributes(lp);
        } catch (Exception ignored) { }
    }

    private void reloadGame() {
        updater.clearReady();
        web.loadUrl(HOME);
    }

    private void openLink(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
    }

    /** What the game page may call: window.LuodengApp.*. The page only sees our own game. */
    private class Bridge {
        @JavascriptInterface
        public String info() {
            try {
                return new JSONObject()
                        .put("game", files.currentVersion())
                        .put("apk", BuildConfig.VERSION_CODE)
                        .put("apkName", BuildConfig.VERSION_NAME)
                        .put("ready", updater.readyVersion())
                        .toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void fps(int n) {
            final int want = n <= 60 ? 60 : n >= 120 ? 120 : 90;
            runOnUiThread(() -> wantFps(want));
        }

        @JavascriptInterface
        public void check() { runOnUiThread(() -> updater.check(true)); }

        @JavascriptInterface
        public void reload() { runOnUiThread(MainActivity.this::reloadGame); }

        @JavascriptInterface
        public void openApk(String url) {
            if (url != null && url.startsWith("https://github.com/")) runOnUiThread(() -> openLink(url));
        }
    }

    // ---- Updater.Listener (called on the UI thread) ----

    @Override
    public void onUpdateStatus(String state, int version, String detail, boolean manual) {
        if (isFinishing()) return;
        // The settings row in the game shows every state.
        String js = "window.__luodengUpdate&&window.__luodengUpdate(" + JSONObject.quote(state) + ","
                + version + "," + JSONObject.quote(detail == null ? "" : detail) + ")";
        web.evaluateJavascript(js, null);
        if (manual) return;
        // Checks the player did not ask for only speak up when there is something to do.
        if ("ready".equals(state)) {
            new AlertDialog.Builder(this)
                    .setTitle("游戏已更新")
                    .setMessage("新版本（第 " + version + " 版）已经下载好了。现在重新载入吗？进度不会丢。\n以后也可以在游戏的「?」设置里点「现在载入」。")
                    .setPositiveButton("现在载入", (d, w) -> reloadGame())
                    .setNegativeButton("等会儿", null)
                    .show();
        } else if ("apk".equals(state)) {
            new AlertDialog.Builder(this)
                    .setTitle("安装包有新版")
                    .setMessage("App 本身有改进，需要下载新安装包覆盖安装一次（游戏进度不会丢）。")
                    .setPositiveButton("去下载", (d, w) -> openLink(detail))
                    .setNegativeButton("以后", null)
                    .show();
        }
    }
}
