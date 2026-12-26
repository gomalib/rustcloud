package com.rustcloud.app;

import android.app.Activity;
import android.app.Dialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.*;

public class MainActivity extends Activity {
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private static String clientId = "";
    private static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!"rustcloud.local".equals(uri.getHost())) return super.shouldInterceptRequest(view, req);
                String path = uri.getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                try {
                    if (path.startsWith("/api/")) return handleApi(path, uri);
                    return serveAsset(path.substring(1));
                } catch (Exception e) {
                    return jsonResp(500, "{\"error\":\"" + e.getMessage() + "\"}");
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView wv, ValueCallback<Uri[]> cb, FileChooserParams p) {
                fileCallback = cb;
                startActivityForResult(p.createIntent(), 100);
                return true;
            }
        });

        webView.addJavascriptInterface(new Object() {
            @JavascriptInterface public void openLogin() { runOnUiThread(() -> showLoginDialog()); }
            @JavascriptInterface public void openBrowser(String url) { runOnUiThread(() -> showBrowserDialog(url)); }
            @JavascriptInterface public void openApp(String pkg) {
                runOnUiThread(() -> {
                    try {
                        android.content.Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
                        if (i != null) {
                            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(i);
                        } else {
                            android.widget.Toast.makeText(MainActivity.this, "Приложение не установлено", android.widget.Toast.LENGTH_SHORT).show();
                        }
                    } catch (Exception e) {
                        android.widget.Toast.makeText(MainActivity.this, "Ошибка запуска", android.widget.Toast.LENGTH_SHORT).show();
                    }
                });
            }
            @JavascriptInterface public String getInstalledApps() {
                try {
                    android.content.pm.PackageManager pm = getPackageManager();
                    android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_MAIN, null);
                    i.addCategory(android.content.Intent.CATEGORY_LAUNCHER);
                    java.util.List<android.content.pm.ResolveInfo> list = pm.queryIntentActivities(i, 0);
                    java.util.Collections.sort(list, (a, b) -> a.loadLabel(pm).toString().compareToIgnoreCase(b.loadLabel(pm).toString()));
                    org.json.JSONArray arr = new org.json.JSONArray();
                    for (android.content.pm.ResolveInfo ri : list) {
                        org.json.JSONObject o = new org.json.JSONObject();
                        o.put("name", ri.loadLabel(pm).toString());
                        o.put("pkg", ri.activityInfo.packageName);
                        arr.put(o);
                    }
                    return arr.toString();
                } catch (Exception e) { return "[]"; }
            }
            @JavascriptInterface public void updateNotification(String title, String artist, boolean playing) { runOnUiThread(() -> showMediaNotification(title, artist, playing)); }
        }, "AndroidBridge");
        setContentView(webView);
        webView.loadUrl("https://rustcloud.local/");
    }

    private WebResourceResponse serveAsset(String rel) throws Exception {
        String mime = "application/octet-stream";
        if (rel.endsWith(".html")) mime = "text/html";
        else if (rel.endsWith(".css")) mime = "text/css";
        else if (rel.endsWith(".js")) mime = "application/javascript";
        else if (rel.endsWith(".png")) mime = "image/png";
        else if (rel.endsWith(".svg")) mime = "image/svg+xml";
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse(mime, "UTF-8", 200, "OK", h, getAssets().open("src/" + rel));
    }

    private WebResourceResponse handleApi(String path, Uri uri) throws Exception {
        String cid = getClientId();
        if (path.equals("/api/search")) {
            String q = URLEncoder.encode(uri.getQueryParameter("q") != null ? uri.getQueryParameter("q") : "", "UTF-8");
            JSONObject tData = new JSONObject(httpGet("https://api-v2.soundcloud.com/search/tracks?q=" + q + "&client_id=" + cid + "&limit=20", null));
            JSONObject uData = new JSONObject(httpGet("https://api-v2.soundcloud.com/search/users?q=" + q + "&client_id=" + cid + "&limit=6", null));
            JSONArray tracks = new JSONArray(), artists = new JSONArray();
            JSONArray tc = tData.optJSONArray("collection");
            if (tc != null) for (int i = 0; i < tc.length(); i++) tracks.put(mapTrack(tc.getJSONObject(i)));
            JSONArray uc = uData.optJSONArray("collection");
            if (uc != null) for (int i = 0; i < uc.length(); i++) {
                JSONObject u = uc.getJSONObject(i);
                String av = fixArt(u.optString("avatar_url", ""), "https://picsum.photos/seed/u/200");
                JSONObject a = new JSONObject();
                a.put("id", String.valueOf(u.optLong("id")));
                a.put("name", u.optString("username", "Unknown"));
                a.put("avatar", av); a.put("banner", av);
                a.put("followers", u.optLong("followers_count", 0));
                a.put("following", false);
                artists.put(a);
            }
            JSONObject out = new JSONObject();
            out.put("tracks", tracks); out.put("artists", artists);
            return jsonResp(200, out.toString());
        }
        if (path.startsWith("/api/stream/") || path.startsWith("/api/download/")) {
            String id = path.substring(path.lastIndexOf("/") + 1);
            JSONObject tr = new JSONObject(httpGet("https://api-v2.soundcloud.com/tracks/" + id + "?client_id=" + cid, null));
            JSONArray arr = tr.getJSONObject("media").getJSONArray("transcodings");
            String tUrl = null;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.getJSONObject(i);
                if ("progressive".equals(item.getJSONObject("format").optString("protocol"))) { tUrl = item.getString("url"); break; }
            }
            if (tUrl == null && arr.length() > 0) tUrl = arr.getJSONObject(0).getString("url");
            String finalUrl = new JSONObject(httpGet(tUrl + "?client_id=" + cid, null)).getString("url");
            HttpURLConnection c = (HttpURLConnection) new URL(finalUrl).openConnection();
            c.setRequestProperty("User-Agent", UA);
            Map<String, String> h = new HashMap<>();
            h.put("Access-Control-Allow-Origin", "*");
            if (path.startsWith("/api/download/")) h.put("Content-Disposition", "attachment; filename=\"track_" + id + ".mp3\"");
            return new WebResourceResponse("audio/mpeg", null, 200, "OK", h, c.getInputStream());
        }
        if (path.startsWith("/api/artist/")) {
            String[] parts = path.split("/");
            String id = parts[3];
            if (parts.length == 4) {
                JSONObject u = new JSONObject(httpGet("https://api-v2.soundcloud.com/users/" + id + "?client_id=" + cid, null));
                JSONObject trs = new JSONObject(httpGet("https://api-v2.soundcloud.com/users/" + id + "/tracks?client_id=" + cid + "&limit=20", null));
                String av = fixArt(u.optString("avatar_url", ""), "https://picsum.photos/seed/u/200");
                JSONArray tracks = new JSONArray();
                JSONArray tc = trs.optJSONArray("collection");
                if (tc != null) for (int i = 0; i < tc.length(); i++) tracks.put(mapTrack(tc.getJSONObject(i)));
                JSONObject out = new JSONObject();
                out.put("id", id); out.put("name", u.optString("username", "Unknown"));
                out.put("avatar", av); out.put("banner", av);
                out.put("followers", u.optLong("followers_count", 0));
                out.put("following", false); out.put("tracks", tracks); out.put("albums", new JSONArray());
                return jsonResp(200, out.toString());
            } else {
                String tab = parts[4];
                String url = tab.equals("likes") ? "https://api-v2.soundcloud.com/users/" + id + "/track_likes?client_id=" + cid + "&limit=25"
                    : tab.equals("reposts") ? "https://api-v2.soundcloud.com/stream/users/" + id + "/reposts?client_id=" + cid + "&limit=25"
                    : tab.equals("albums") ? "https://api-v2.soundcloud.com/users/" + id + "/albums?client_id=" + cid + "&limit=20"
                    : tab.equals("playlists") ? "https://api-v2.soundcloud.com/users/" + id + "/playlists_without_albums?client_id=" + cid + "&limit=20"
                    : tab.equals("followers") ? "https://api-v2.soundcloud.com/users/" + id + "/followers?client_id=" + cid + "&limit=25"
                    : "https://api-v2.soundcloud.com/users/" + id + "/followings?client_id=" + cid + "&limit=25";
                JSONObject d = new JSONObject(httpGet(url, null));
                JSONArray arr = d.optJSONArray("collection"), items = new JSONArray();
                if (arr != null) for (int i = 0; i < arr.length(); i++) {
                    JSONObject x = arr.getJSONObject(i);
                    if (tab.equals("likes") || tab.equals("reposts")) {
                        if (x.has("track") && !x.isNull("track")) items.put(mapTrack(x.getJSONObject("track")));
                    } else if (tab.equals("followers") || tab.equals("followings")) {
                        JSONObject o = new JSONObject();
                        o.put("id", String.valueOf(x.optLong("id")));
                        o.put("name", x.optString("username", "Unknown"));
                        o.put("avatar", fixArt(x.optString("avatar_url", ""), "https://picsum.photos/seed/u/200"));
                        o.put("followers", x.optLong("followers_count", 0));
                        items.put(o);
                    } else {
                        JSONObject o = new JSONObject();
                        o.put("id", String.valueOf(x.optLong("id")));
                        o.put("title", x.optString("title", "Плейлист"));
                        o.put("cover", fixArt(x.optString("artwork_url", ""), "https://picsum.photos/seed/pl/300"));
                        o.put("count", x.optInt("track_count", 0));
                        items.put(o);
                    }
                }
                return jsonResp(200, new JSONObject().put("items", items).toString());
            }
        }
                if (path.equals("/api/me")) {
            String tok = uri.getQueryParameter("token");
            String auth = "OAuth " + tok;
            JSONObject me = new JSONObject(httpGet("https://api-v2.soundcloud.com/me?client_id=" + cid, auth));
            String uid = String.valueOf(me.optLong("id"));
            JSONArray likes = new JSONArray(), pls = new JSONArray();
            try {
                JSONArray lc = new JSONObject(httpGet("https://api-v2.soundcloud.com/users/" + uid + "/track_likes?client_id=" + cid + "&limit=25", auth)).optJSONArray("collection");
                if (lc != null) for (int i = 0; i < lc.length(); i++) {
                    JSONObject tr = lc.getJSONObject(i).optJSONObject("track");
                    if (tr != null) likes.put(mapTrack(tr));
                }
            } catch (Exception ignored) {}
            try {
                JSONArray pc = new JSONObject(httpGet("https://api-v2.soundcloud.com/users/" + uid + "/playlists_without_albums?client_id=" + cid + "&limit=20", auth)).optJSONArray("collection");
                if (pc != null) for (int i = 0; i < pc.length(); i++) {
                    JSONObject p = pc.getJSONObject(i);
                    pls.put(new JSONObject().put("id", String.valueOf(p.optLong("id"))).put("title", p.optString("title", "Плейлист")).put("cover", fixArt(p.optString("artwork_url", ""), "https://picsum.photos/seed/pl/300")));
                }
            } catch (Exception ignored) {}
            JSONObject out = new JSONObject();
            out.put("loggedIn", true).put("name", me.optString("username", "User"))
               .put("avatar", fixArt(me.optString("avatar_url", ""), "https://picsum.photos/seed/me/200"))
               .put("followers", me.optLong("followers_count", 0))
               .put("following", me.optLong("followings_count", 0))
               .put("likes", likes).put("playlists", pls).put("history", new JSONArray());
            return jsonResp(200, out.toString());
        }
        return jsonResp(404, "{}");
    }

    private synchronized String getClientId() throws Exception {
        if (!clientId.isEmpty()) return clientId;
        String html = httpGet("https://soundcloud.com", null);
        Matcher sm = Pattern.compile("https://a-v2\\.sndcdn\\.com/assets/[^\\s\"]+\\.js").matcher(html);
        List<String> scripts = new ArrayList<>();
        while (sm.find()) scripts.add(sm.group());
        Collections.reverse(scripts);
        Pattern cp = Pattern.compile("client_id[=:]\"?([a-zA-Z0-9]{32})\"?");
        for (String sUrl : scripts) {
            try {
                Matcher cm = cp.matcher(httpGet(sUrl, null));
                if (cm.find()) { clientId = cm.group(1); return clientId; }
            } catch (Exception ignored) {}
        }
        throw new Exception("client_id not found");
    }

    private String httpGet(String u, String auth) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        c.setRequestProperty("User-Agent", UA);
        if (auth != null) c.setRequestProperty("Authorization", auth);
        BufferedReader br = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(); String line;
        while ((line = br.readLine()) != null) sb.append(line);
        br.close(); return sb.toString();
    }

    private String fixArt(String s, String fb) { return (s == null || s.isEmpty() || s.equals("null")) ? fb : s.replace("-large", "-t500x500"); }

    private JSONObject mapTrack(JSONObject t) throws Exception {
        JSONObject u = t.optJSONObject("user"); if (u == null) u = new JSONObject();
        String av = fixArt(u.optString("avatar_url", ""), "https://picsum.photos/seed/sc/300");
        JSONObject o = new JSONObject();
        o.put("id", String.valueOf(t.optLong("id")));
        o.put("title", t.optString("title", "Без названия"));
        o.put("artist", u.optString("username", "Unknown"));
        o.put("artistId", String.valueOf(u.optLong("id")));
        o.put("cover", fixArt(t.optString("artwork_url", ""), av));
        o.put("duration", t.optLong("duration", 0) / 1000);
        return o;
    }

    private WebResourceResponse jsonResp(int code, String body) {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("application/json", "UTF-8", code, "OK", h,
            new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == 100 && fileCallback != null) {
            Uri[] uris = (res == RESULT_OK && data != null && data.getData() != null) ? new Uri[]{ data.getData() } : null;
            fileCallback.onReceiveValue(uris); fileCallback = null;
        }
    }

    @Override
    public void onBackPressed() { if (webView.canGoBack()) webView.goBack(); else moveTaskToBack(true); }

    private void showLoginDialog() {
        Dialog d = new Dialog(this, android.R.style.Theme_DeviceDefault_NoActionBar_Fullscreen);
        WebView lw = new WebView(this);
        WebSettings ls = lw.getSettings();
        ls.setJavaScriptEnabled(true);
        ls.setDomStorageEnabled(true);
        ls.setUserAgentString("Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36");
        android.webkit.CookieManager cm = android.webkit.CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(lw, true);
        final boolean[] done = {false};
        Runnable checkCookie = () -> {
            if (done[0]) return;
            cm.flush();
            String all = cm.getCookie("https://soundcloud.com") + ";" + cm.getCookie("https://m.soundcloud.com");
            if (all.contains("oauth_token=")) {
                Matcher m = Pattern.compile("oauth_token=([^;]+)").matcher(all);
                if (m.find()) {
                    done[0] = true;
                    String tok = m.group(1);
                    d.dismiss();
                    webView.evaluateJavascript("window.onScLogin && window.onScLogin('" + tok + "')", null);
                }
            }
        };
        lw.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) { checkCookie.run(); }
            @Override
            public void onLoadResource(WebView view, String url) { checkCookie.run(); }
        });
        d.setOnCancelListener(di -> webView.evaluateJavascript("window.onScLogin && window.onScLogin(null)", null));
        d.setContentView(lw);
        d.show();
        lw.loadUrl("https://soundcloud.com/signin");
    }
    private void showBrowserDialog(String url) {
        final Dialog d = new Dialog(this, android.R.style.Theme_DeviceDefault_NoActionBar_Fullscreen);
        android.widget.LinearLayout root = new android.widget.LinearLayout(this);
        root.setOrientation(android.widget.LinearLayout.VERTICAL);
        root.setBackgroundColor(android.graphics.Color.parseColor("#121218"));

        // Верхняя панель: поиск + вкладки + крестик
        android.widget.LinearLayout topBar = new android.widget.LinearLayout(this);
        topBar.setOrientation(android.widget.LinearLayout.HORIZONTAL);
        topBar.setBackgroundColor(android.graphics.Color.parseColor("#1E1E2A"));
        topBar.setPadding(16, 16, 16, 16);
        topBar.setGravity(android.view.Gravity.CENTER_VERTICAL);

        final android.widget.EditText urlInput = new android.widget.EditText(this);
        urlInput.setSingleLine(true);
        urlInput.setHint("Ссылка или поиск...");
        urlInput.setHintTextColor(android.graphics.Color.parseColor("#888899"));
        urlInput.setTextColor(android.graphics.Color.WHITE);
        urlInput.setBackgroundColor(android.graphics.Color.parseColor("#2A2A3A"));
        urlInput.setPadding(24, 14, 24, 14);
        urlInput.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_GO);
        android.widget.LinearLayout.LayoutParams ip = new android.widget.LinearLayout.LayoutParams(
            0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        ip.setMargins(0, 0, 12, 0);
        urlInput.setLayoutParams(ip);

        final android.widget.Button tabsBtn = new android.widget.Button(this);
        tabsBtn.setText("1");
        tabsBtn.setTextColor(android.graphics.Color.WHITE);
        tabsBtn.setBackgroundColor(android.graphics.Color.parseColor("#3A3A4E"));
        android.widget.LinearLayout.LayoutParams bp = new android.widget.LinearLayout.LayoutParams(110, 96);
        bp.setMargins(0, 0, 10, 0);
        tabsBtn.setLayoutParams(bp);

        android.widget.Button closeBtn = new android.widget.Button(this);
        closeBtn.setText("✕");
        closeBtn.setTextColor(android.graphics.Color.WHITE);
        closeBtn.setBackgroundColor(android.graphics.Color.parseColor("#5A2A3A"));
        closeBtn.setLayoutParams(new android.widget.LinearLayout.LayoutParams(110, 96));

        topBar.addView(urlInput);
        topBar.addView(tabsBtn);
        topBar.addView(closeBtn);
        root.addView(topBar);

        // Контейнер для WebView и панели вкладок
        final android.widget.FrameLayout content = new android.widget.FrameLayout(this);
        content.setLayoutParams(new android.widget.LinearLayout.LayoutParams(
            android.view.ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        root.addView(content);

        final android.widget.LinearLayout tabsOverlay = new android.widget.LinearLayout(this);
        tabsOverlay.setOrientation(android.widget.LinearLayout.VERTICAL);
        tabsOverlay.setBackgroundColor(android.graphics.Color.parseColor("#F214141E"));
        tabsOverlay.setPadding(24, 24, 24, 24);
        tabsOverlay.setVisibility(android.view.View.GONE);

        android.widget.Button newTabBtn = new android.widget.Button(this);
        newTabBtn.setText("+ Новая вкладка");
        newTabBtn.setTextColor(android.graphics.Color.WHITE);
        newTabBtn.setBackgroundColor(android.graphics.Color.parseColor("#6B3FA0"));
        tabsOverlay.addView(newTabBtn);

        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        final android.widget.LinearLayout tabsList = new android.widget.LinearLayout(this);
        tabsList.setOrientation(android.widget.LinearLayout.VERTICAL);
        tabsList.setPadding(0, 20, 0, 0);
        scroll.addView(tabsList);
        tabsOverlay.addView(scroll);
        content.addView(tabsOverlay);

        final java.util.ArrayList<WebView> tabs = new java.util.ArrayList<>();
        final int[] activeIdx = {0};

        final Runnable[] refreshTabsUI = new Runnable[1];
        final java.util.function.Consumer<Integer> switchTab = (idx) -> {
            if (tabs.isEmpty()) return;
            activeIdx[0] = Math.max(0, Math.min(idx, tabs.size() - 1));
            for (int i = 0; i < tabs.size(); i++) {
                tabs.get(i).setVisibility(i == activeIdx[0] ? android.view.View.VISIBLE : android.view.View.GONE);
            }
            String curUrl = tabs.get(activeIdx[0]).getUrl();
            urlInput.setText(curUrl != null && !curUrl.equals("about:blank") ? curUrl : "");
            tabsBtn.setText(String.valueOf(tabs.size()));
            tabsOverlay.setVisibility(android.view.View.GONE);
        };

        refreshTabsUI[0] = () -> {
            tabsList.removeAllViews();
            for (int i = 0; i < tabs.size(); i++) {
                final int index = i;
                WebView wv = tabs.get(i);
                android.widget.LinearLayout row = new android.widget.LinearLayout(this);
                row.setOrientation(android.widget.LinearLayout.HORIZONTAL);
                row.setBackgroundColor(android.graphics.Color.parseColor(i == activeIdx[0] ? "#3B2A5A" : "#242434"));
                row.setPadding(20, 18, 20, 18);
                android.widget.LinearLayout.LayoutParams rp = new android.widget.LinearLayout.LayoutParams(
                    android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT);
                rp.setMargins(0, 0, 0, 14);
                row.setLayoutParams(rp);

                android.widget.TextView title = new android.widget.TextView(this);
                String t = wv.getTitle();
                if (t == null || t.isEmpty()) t = wv.getUrl();
                if (t == null || t.isEmpty() || t.equals("about:blank")) t = "Новая вкладка";
                title.setText(t);
                title.setTextColor(android.graphics.Color.WHITE);
                title.setSingleLine(true);
                title.setLayoutParams(new android.widget.LinearLayout.LayoutParams(0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                title.setOnClickListener(v -> switchTab.accept(index));

                android.widget.Button del = new android.widget.Button(this);
                del.setText("✕");
                del.setTextColor(android.graphics.Color.WHITE);
                del.setBackgroundColor(android.graphics.Color.parseColor("#5A2A3A"));
                del.setLayoutParams(new android.widget.LinearLayout.LayoutParams(96, 84));
                del.setOnClickListener(v -> {
                    WebView removed = tabs.remove(index);
                    content.removeView(removed);
                    removed.destroy();
                    if (tabs.isEmpty()) { d.dismiss(); return; }
                    switchTab.accept(Math.min(activeIdx[0], tabs.size() - 1));
                    refreshTabsUI[0].run();
                });

                row.addView(title);
                row.addView(del);
                tabsList.addView(row);
            }
            tabsBtn.setText(String.valueOf(tabs.size()));
        };

        final java.util.function.Consumer<String> addTab = (targetUrl) -> {
            WebView bw = new WebView(this);
            WebSettings bs = bw.getSettings();
            bs.setJavaScriptEnabled(true);
            bs.setDomStorageEnabled(true);
            bs.setUserAgentString("Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36");
            android.webkit.CookieManager.getInstance().setAcceptCookie(true);
            android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(bw, true);
            bw.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String loadedUrl) {
                    if (tabs.indexOf(view) == activeIdx[0] && loadedUrl != null && !loadedUrl.equals("about:blank")) {
                        urlInput.setText(loadedUrl);
                    }
                }
            });
            content.addView(bw, 0, new android.widget.FrameLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
            tabs.add(bw);
            switchTab.accept(tabs.size() - 1);
            if (targetUrl != null && !targetUrl.isEmpty()) {
                bw.loadUrl(targetUrl.startsWith("http") ? targetUrl : "https://" + targetUrl);
            } else {
                bw.loadUrl("about:blank");
                urlInput.setText("");
                urlInput.requestFocus();
            }
        };

        urlInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == android.view.inputmethod.EditorInfo.IME_ACTION_GO ||
                (event != null && event.getKeyCode() == android.view.KeyEvent.KEYCODE_ENTER)) {
                String q = urlInput.getText().toString().trim();
                if (!q.isEmpty() && !tabs.isEmpty()) {
                    String dest;
                    if (q.startsWith("http://") || q.startsWith("https://")) dest = q;
                    else if (q.contains(".") && !q.contains(" ")) dest = "https://" + q;
                    else {
                        try { dest = "https://www.google.com/search?q=" + java.net.URLEncoder.encode(q, "UTF-8"); }
                        catch (Exception e) { dest = "https://www.google.com/search?q=" + q; }
                    }
                    tabs.get(activeIdx[0]).loadUrl(dest);
                    tabsOverlay.setVisibility(android.view.View.GONE);
                }
                return true;
            }
            return false;
        });

        tabsBtn.setOnClickListener(v -> {
            if (tabsOverlay.getVisibility() == android.view.View.VISIBLE) {
                tabsOverlay.setVisibility(android.view.View.GONE);
            } else {
                refreshTabsUI[0].run();
                tabsOverlay.setVisibility(android.view.View.VISIBLE);
                tabsOverlay.bringToFront();
            }
        });

        newTabBtn.setOnClickListener(v -> addTab.accept(""));
        closeBtn.setOnClickListener(v -> d.dismiss());

        d.setOnKeyListener((di, keyCode, event) -> {
            if (keyCode == android.view.KeyEvent.KEYCODE_BACK && event.getAction() == android.view.KeyEvent.ACTION_UP) {
                if (tabsOverlay.getVisibility() == android.view.View.VISIBLE) {
                    tabsOverlay.setVisibility(android.view.View.GONE);
                    return true;
                }
                if (!tabs.isEmpty() && tabs.get(activeIdx[0]).canGoBack()) {
                    tabs.get(activeIdx[0]).goBack();
                    return true;
                }
            }
            return false;
        });

        d.setContentView(root);
        d.show();
        addTab.accept(url);
    }

    private boolean mediaRxRegistered = false;

    private void showMediaNotification(String title, String artist, boolean playing) {
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 101);
        }
        if (!mediaRxRegistered) {
            mediaRxRegistered = true;
            android.content.BroadcastReceiver rx = new android.content.BroadcastReceiver() {
                @Override
                public void onReceive(android.content.Context ctx, android.content.Intent intent) {
                    String act = intent.getAction();
                    if (act == null) return;
                    String cmd = act.endsWith("PREV") ? "prev" : act.endsWith("NEXT") ? "next" : "toggle";
                    webView.evaluateJavascript("window.onMediaAction && window.onMediaAction('" + cmd + "')", null);
                }
            };
            android.content.IntentFilter f = new android.content.IntentFilter();
            f.addAction("com.rustcloud.PREV");
            f.addAction("com.rustcloud.TOGGLE");
            f.addAction("com.rustcloud.NEXT");
            try {
                getClass().getMethod("registerReceiver", android.content.BroadcastReceiver.class, android.content.IntentFilter.class, int.class)
                    .invoke(this, rx, f, 4);
            } catch (Throwable t) {
                registerReceiver(rx, f);
            }
        }

        android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        String chId = "rustcloud_media";
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            android.app.NotificationChannel ch = new android.app.NotificationChannel(chId, "Плеер RustCloud", android.app.NotificationManager.IMPORTANCE_LOW);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        }

        int flags = android.app.PendingIntent.FLAG_UPDATE_CURRENT | (android.os.Build.VERSION.SDK_INT >= 23 ? android.app.PendingIntent.FLAG_IMMUTABLE : 0);
        android.content.Intent pI = new android.content.Intent("com.rustcloud.PREV").setPackage(getPackageName());
        android.content.Intent tI = new android.content.Intent("com.rustcloud.TOGGLE").setPackage(getPackageName());
        android.content.Intent nI = new android.content.Intent("com.rustcloud.NEXT").setPackage(getPackageName());

        android.app.PendingIntent prevPi = android.app.PendingIntent.getBroadcast(this, 1, pI, flags);
        android.app.PendingIntent togglePi = android.app.PendingIntent.getBroadcast(this, 2, tI, flags);
        android.app.PendingIntent nextPi = android.app.PendingIntent.getBroadcast(this, 3, nI, flags);

        android.app.Notification.Builder nb = android.os.Build.VERSION.SDK_INT >= 26
            ? new android.app.Notification.Builder(this, chId)
            : new android.app.Notification.Builder(this);

        nb.setSmallIcon(playing ? android.R.drawable.ic_media_play : android.R.drawable.ic_media_pause)
          .setContentTitle(title != null && !title.isEmpty() ? title : "RustCloud")
          .setContentText(artist != null ? artist : "")
          .setOngoing(playing)
          .setOnlyAlertOnce(true)
          .addAction(android.R.drawable.ic_media_previous, "Назад", prevPi)
          .addAction(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, playing ? "Пауза" : "Играть", togglePi)
          .addAction(android.R.drawable.ic_media_next, "Вперёд", nextPi)
          .setStyle(new android.app.Notification.MediaStyle().setShowActionsInCompactView(0, 1, 2));

        nm.notify(777, nb.build());
    }
}
