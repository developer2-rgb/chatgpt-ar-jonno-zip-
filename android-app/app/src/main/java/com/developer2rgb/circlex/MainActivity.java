package com.developer2rgb.circlex;

import android.Manifest;
import android.content.Intent;
import android.media.AudioManager;
import android.provider.Settings;
import android.net.Uri;
import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.content.pm.PackageManager;
import androidx.core.app.ActivityCompat;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends Activity {
    private WebView webView;
    private int previousAudioMode = AudioManager.MODE_NORMAL;
    private boolean previousSpeakerState = false;
    private PermissionRequest pendingWebPermissionRequest;
    private String[] pendingAndroidPermissions = new String[0];
    private static final int WEB_MEDIA_PERMISSION_REQUEST = 42;
    private static final int APP_PERMISSION_REQUEST = 43;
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
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleWebPermissionRequest(request));
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingWebPermissionRequest == request) pendingWebPermissionRequest = null;
            }
        });
        webView.addJavascriptInterface(new NativeBridge(), "CircleXNative");
        setContentView(webView);
        webView.loadUrl(APP_URL);
    }

    private void handleWebPermissionRequest(PermissionRequest request) {
        Uri origin = request.getOrigin();
        if (origin == null || !"developer2-rgb.github.io".equals(origin.getHost())) {
            request.deny();
            return;
        }
        java.util.ArrayList<String> needed = new java.util.ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
                    needed.add(Manifest.permission.RECORD_AUDIO);
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
                    needed.add(Manifest.permission.CAMERA);
            }
        }
        if (needed.isEmpty()) {
            request.grant(request.getResources());
            return;
        }
        if (pendingWebPermissionRequest != null) pendingWebPermissionRequest.deny();
        pendingWebPermissionRequest = request;
        pendingAndroidPermissions = needed.toArray(new String[0]);
        ActivityCompat.requestPermissions(this, pendingAndroidPermissions, WEB_MEDIA_PERMISSION_REQUEST);
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == APP_PERMISSION_REQUEST) return;
        if (requestCode != WEB_MEDIA_PERMISSION_REQUEST || pendingWebPermissionRequest == null) return;
        boolean allGranted = grantResults.length > 0;
        for (int result : grantResults) allGranted &= result == PackageManager.PERMISSION_GRANTED;
        PermissionRequest request = pendingWebPermissionRequest;
        pendingWebPermissionRequest = null;
        pendingAndroidPermissions = new String[0];
        if (allGranted) request.grant(request.getResources()); else request.deny();
    }

    private void requestCircleXPermissions() {
        java.util.ArrayList<String> needed = new java.util.ArrayList<>();
        String[] permissions = new String[]{Manifest.permission.READ_CONTACTS, Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO};
        for (String permission : permissions) {
            if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) needed.add(permission);
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!needed.isEmpty()) ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), APP_PERMISSION_REQUEST);
    }

    private void openOverlaySettings() {
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()));
            startActivity(intent);
        }
    }

    public class NativeBridge {
        @JavascriptInterface public void requestAppPermissions() {
            runOnUiThread(() -> requestCircleXPermissions());
        }
        @JavascriptInterface public void openOverlaySettings() {
            runOnUiThread(() -> MainActivity.this.openOverlaySettings());
        }
        @JavascriptInterface public boolean hasOverlayPermission() {
            return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(MainActivity.this);
        }
        @JavascriptInterface public void setCallAudioMode(boolean enabled) {
            runOnUiThread(() -> {
                AudioManager audio = (AudioManager)getSystemService(AUDIO_SERVICE);
                if (enabled) {
                    previousAudioMode = audio.getMode();
                    previousSpeakerState = audio.isSpeakerphoneOn();
                    audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    audio.setSpeakerphoneOn(true);
                } else {
                    audio.setSpeakerphoneOn(previousSpeakerState);
                    audio.setMode(previousAudioMode);
                }
            });
        }
        @JavascriptInterface public void setRingtonePreferences(String callTone, String notificationTone) {
            runOnUiThread(() -> {
                String call = ("naruto".equals(callTone) || "itachi".equals(callTone) || "silent".equals(callTone)) ? callTone : "default";
                String notification = ("naruto".equals(notificationTone) || "itachi".equals(notificationTone) || "silent".equals(notificationTone)) ? notificationTone : "default";
                getSharedPreferences("circlex_settings", MODE_PRIVATE).edit()
                    .putString("call_ringtone", call).putString("notification_ringtone", notification).apply();
                CircleXFirebaseMessagingService.createChannels(MainActivity.this);
            });
        }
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
