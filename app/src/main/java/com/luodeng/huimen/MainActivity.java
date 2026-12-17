package com.luodeng.huimen;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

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
        setContentView(web);
        hideBars();

        if (state != null) web.restoreState(state);
        else web.loadUrl(HOME);

        updater = new Updater(this, files, this);
        updater.check();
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

    // ---- Updater.Listener (called on the UI thread) ----

    @Override
    public void onGameReady(int version) {
        if (isFinishing()) return;
        new AlertDialog.Builder(this)
                .setTitle("游戏已更新")
                .setMessage("新版本（第 " + version + " 版）已经下载好了。现在重新载入吗？进度不会丢。")
                .setPositiveButton("现在载入", (d, w) -> web.loadUrl(HOME))
                .setNegativeButton("下次打开再说", null)
                .show();
    }

    @Override
    public void onNewApk(String url) {
        if (isFinishing()) return;
        new AlertDialog.Builder(this)
                .setTitle("安装包有新版")
                .setMessage("App 本身有改进，需要重新下载安装一次（游戏进度不会丢）。")
                .setPositiveButton("去下载", (d, w) -> {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
                })
                .setNegativeButton("以后", null)
                .show();
    }
}
