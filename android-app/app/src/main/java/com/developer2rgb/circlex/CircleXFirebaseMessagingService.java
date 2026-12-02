package com.developer2rgb.circlex;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.provider.Settings;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class CircleXFirebaseMessagingService extends FirebaseMessagingService {
    private static String selected(Context context, String key) {
        return context.getSharedPreferences("circlex_settings", Context.MODE_PRIVATE).getString(key, "default");
    }
    private static Uri toneUri(Context context, String tone, boolean call) {
        if ("silent".equals(tone)) return null;
        if ("itachi".equals(tone)) return Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.itachi_message);
        if ("naruto".equals(tone)) return Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.naruto_call);
        return call ? Settings.System.DEFAULT_NOTIFICATION_URI : Settings.System.DEFAULT_NOTIFICATION_URI;
    }
    public static String messageChannel(Context context) { return "circlex_messages_" + selected(context, "notification_ringtone"); }
    public static String callChannel(Context context) { return "circlex_calls_" + selected(context, "call_ringtone"); }

    public static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        AudioAttributes notificationAttrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build();
        AudioAttributes callAttrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build();
        String messageTone = selected(context, "notification_ringtone");
        String callTone = selected(context, "call_ringtone");
        NotificationChannel messages = new NotificationChannel(messageChannel(context), "CircleX Messages (" + messageTone + ")", NotificationManager.IMPORTANCE_HIGH);
        messages.setDescription("New CircleX messages");
        messages.setSound(toneUri(context, messageTone, false), notificationAttrs);
        NotificationChannel calls = new NotificationChannel(callChannel(context), "CircleX Calls (" + callTone + ")", NotificationManager.IMPORTANCE_HIGH);
        calls.setDescription("Incoming CircleX calls");
        calls.setSound(toneUri(context, callTone, true), callAttrs);
        manager.createNotificationChannel(messages);
        manager.createNotificationChannel(calls);
    }

    @Override public void onNewToken(String token) {
        super.onNewToken(token);
        // MainActivity forwards the current token to the web app after sign-in.
    }

    @Override public void onMessageReceived(RemoteMessage message) {
        String type = message.getData().getOrDefault("type", "message");
        String title = message.getData().getOrDefault("title", "CircleX");
        String body = message.getData().getOrDefault("body", "আপনার নতুন মেসেজ এসেছে");
        String channel = "call".equals(type) ? callChannel(this) : messageChannel(this);
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channel)
            .setSmallIcon(android.R.drawable.sym_action_chat)
            .setContentTitle(title).setContentText(body)
            .setAutoCancel(true).setContentIntent(pending).setPriority(NotificationCompat.PRIORITY_HIGH);
        NotificationManager manager = (NotificationManager)getSystemService(Context.NOTIFICATION_SERVICE);
        manager.notify((int)System.currentTimeMillis(), builder.build());
    }
}
