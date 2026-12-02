package com.developer2rgb.circlex;

import android.Manifest;
import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.JavascriptInterface;
import android.content.pm.PackageManager;
import androidx.core.app.ActivityCompat;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends Activity {
    private WebView webView;
    private static final String APP_URL = "https://developer2-rgb.github.io/chatgpt-ar-jonno-zip-/";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 41);
        }
        CircleXFirebaseMessagingService.createChannels(this);
        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token -> {
                    String safe = org.json.JSONObject.quote(token);
                    view.evaluateJavascript("window.dispatchEvent(new CustomEvent('circlex-native-fcm-token',{detail:"+safe+"}));", null);
                });
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new NativeBridge(), "CircleXNative");
        setContentView(webView);
        webView.loadUrl(APP_URL);
    }

    public class NativeBridge {
        @JavascriptInterface public void refreshPushToken() {
            FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token -> runOnUiThread(() -> {
                if (webView != null) webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('circlex-native-fcm-token',{detail:"+org.json.JSONObject.quote(token)+"}));", null);
            }));
        }
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }
}
