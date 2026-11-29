package com.vidaorganizada.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationManagerCompat;

import org.json.JSONObject;

public class BankNotificationActionReceiver extends BroadcastReceiver {
    public static final String ACTION_CONFIRM = "com.vidaorganizada.app.ACTION_BANK_CONFIRM";
    public static final String ACTION_DISMISS = "com.vidaorganizada.app.ACTION_BANK_DISMISS";

    public static final String EXTRA_ITEM_ID = "extra_bank_item_id";
    public static final String EXTRA_NOTIF_ID = "extra_bank_notif_id";
    public static final String EXTRA_ITEM_JSON = "extra_bank_item_json";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (!ACTION_CONFIRM.equals(action) && !ACTION_DISMISS.equals(action)) {
            return;
        }

        String itemId = intent.getStringExtra(EXTRA_ITEM_ID);
        if (itemId == null || itemId.trim().isEmpty()) {
            return;
        }
        itemId = itemId.trim();

        int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0);
        if (notifId <= 0) {
            notifId = BankNotificationListenerService.computeNotificationId(itemId);
        }

        try {
            NotificationManagerCompat.from(context).cancel(notifId);
        } catch (Exception ignored) {
            // Safe fallback
        }

        JSONObject eventSnapshot = null;
        String rawItemJson = intent.getStringExtra(EXTRA_ITEM_JSON);
        if (rawItemJson != null && !rawItemJson.trim().isEmpty()) {
            try {
                eventSnapshot = new JSONObject(rawItemJson);
            } catch (Exception ignored) {
                eventSnapshot = null;
            }
        }

        if (eventSnapshot == null) {
            eventSnapshot = BankNotificationListenerService.findInQueue(context, itemId);
        }

        BankNotificationListenerService.removeFromQueue(context, itemId);

        String resolvedAction = ACTION_CONFIRM.equals(action) ? "approve" : "dismiss";
        try {
            JSONObject decision = new JSONObject();
            decision.put("id", itemId);
            decision.put("action", resolvedAction);
            decision.put("resolvedAt", System.currentTimeMillis());
            if (eventSnapshot != null) {
                decision.put("event", eventSnapshot);
            }

            BankNotificationListenerService.appendDecision(context, decision);
            BankNotificationPlugin.emitDecisionToJs(decision);
        } catch (Exception ignored) {
            // Ignora erro de serialização
        }
    }
}
