package com.developer2rgb.circlex;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class CircleXFirebaseMessagingService extends FirebaseMessagingService {
    public static final String MESSAGE_CHANNEL = "circlex_messages_v3";
    public static final String CALL_CHANNEL = "circlex_calls_v3";

    public static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build();
        Uri messageSound = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.itachi_message);
        Uri callSound = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.naruto_call);
        NotificationChannel messages = new NotificationChannel(MESSAGE_CHANNEL, "CircleX Messages", NotificationManager.IMPORTANCE_HIGH);
        messages.setDescription("New CircleX messages");
        messages.setSound(messageSound, attrs);
        NotificationChannel calls = new NotificationChannel(CALL_CHANNEL, "CircleX Calls", NotificationManager.IMPORTANCE_HIGH);
        calls.setDescription("Incoming CircleX calls");
        calls.setSound(callSound, attrs);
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
        String channel = "call".equals(type) ? CALL_CHANNEL : MESSAGE_CHANNEL;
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
