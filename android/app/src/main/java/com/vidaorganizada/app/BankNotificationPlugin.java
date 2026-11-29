package com.vidaorganizada.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(name = "BankNotificationListener")
public class BankNotificationPlugin extends Plugin {
    public static final String ACTION_REVIEW_MOVEMENT = "com.vidaorganizada.app.ACTION_BANK_REVIEW";
    public static final String EXTRA_TARGET_TAB = "extra_lifeedy_target_tab";
    public static final String EXTRA_REVIEW_PENDING_ID = "extra_lifeedy_review_pending_id";
    public static final String EXTRA_NOTIF_ID = "extra_lifeedy_notif_id";
    public static final String EXTRA_ITEM_JSON = "extra_lifeedy_item_json";

    private static WeakReference<BankNotificationPlugin> activeInstance = new WeakReference<>(null);
    private static volatile JSObject pendingReviewRequest = null;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static void emitNotificationToJs(JSONObject item) {
        BankNotificationPlugin plugin = activeInstance.get();
        if (plugin == null || item == null) return;
        try {
            JSObject jsItem = JSObject.fromJSONObject(item);
            plugin.notifyListeners("bankNotificationReceived", jsItem);
        } catch (Exception ignored) {
            // Safe fallback when WebView is not active
        }
    }

    public static void emitDecisionToJs(JSONObject decision) {
        BankNotificationPlugin plugin = activeInstance.get();
        if (plugin == null || decision == null) return;
        try {
            JSObject jsDecision = JSObject.fromJSONObject(decision);
            plugin.notifyListeners("bankNotificationDecision", jsDecision);
        } catch (Exception ignored) {
            // Safe fallback when WebView is not active
        }
    }

    public static void handleReviewIntent(Context context, Intent intent) {
        if (intent == null) return;
        String reviewPendingId = intent.getStringExtra(EXTRA_REVIEW_PENDING_ID);
        if (reviewPendingId == null || reviewPendingId.trim().isEmpty()) {
            return;
        }
        reviewPendingId = reviewPendingId.trim();

        int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0);
        if (notifId <= 0) {
            notifId = BankNotificationListenerService.computeNotificationId(reviewPendingId);
        }
        if (context != null) {
            try {
                NotificationManagerCompat.from(context).cancel(notifId);
            } catch (Exception ignored) {
                // Safe fallback
            }
        }

        JSObject payload = new JSObject();
        payload.put("pendingId", reviewPendingId);
        String rawItemJson = intent.getStringExtra(EXTRA_ITEM_JSON);
        if (rawItemJson != null && !rawItemJson.trim().isEmpty()) {
            try {
                JSONObject eventJson = new JSONObject(rawItemJson);
                payload.put("event", JSObject.fromJSONObject(eventJson));
            } catch (Exception ignored) {
                // Ignore malformed extra JSON
            }
        }

        pendingReviewRequest = payload;
        BankNotificationPlugin plugin = activeInstance.get();
        if (plugin != null) {
            try {
                plugin.notifyListeners("bankNotificationReviewRequested", payload, true);
            } catch (Exception ignored) {
                // Keep queued in pendingReviewRequest
            }
        }
    }

    @PluginMethod
    public void isPermissionGranted(PluginCall call) {
        Context context = getContext();
        boolean granted = NotificationManagerCompat.getEnabledListenerPackages(context)
                .contains(context.getPackageName());
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Não foi possível abrir as configurações de notificação.", e);
        }
    }

    @PluginMethod
    public void getPendingNotifications(PluginCall call) {
        synchronized (BankNotificationListenerService.PREFS_LOCK) {
            SharedPreferences prefs = getContext().getSharedPreferences(
                    BankNotificationListenerService.PREFS_NAME,
                    Context.MODE_PRIVATE
            );
            String raw = prefs.getString(BankNotificationListenerService.KEY_QUEUE, "[]");
            JSObject ret = new JSObject();
            try {
                JSArray arr = new JSArray(raw);
                ret.put("notifications", arr);
            } catch (Exception e) {
                ret.put("notifications", new JSArray());
            }
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void clearPendingNotifications(PluginCall call) {
        synchronized (BankNotificationListenerService.PREFS_LOCK) {
            SharedPreferences prefs = getContext().getSharedPreferences(
                    BankNotificationListenerService.PREFS_NAME,
                    Context.MODE_PRIVATE
            );

            JSArray idsToRemove = call.getArray("ids");
            if (idsToRemove == null) {
                prefs.edit().putString(BankNotificationListenerService.KEY_QUEUE, "[]").apply();
                call.resolve();
                return;
            }

            Set<String> removeSet = new HashSet<>();
            for (int i = 0; i < idsToRemove.length(); i++) {
                String id = idsToRemove.optString(i, null);
                if (id != null) removeSet.add(id);
            }

            try {
                String raw = prefs.getString(BankNotificationListenerService.KEY_QUEUE, "[]");
                JSONArray existing = new JSONArray(raw);
                JSONArray remaining = new JSONArray();
                for (int i = 0; i < existing.length(); i++) {
                    JSONObject item = existing.optJSONObject(i);
                    if (item != null && !removeSet.contains(item.optString("id"))) {
                        remaining.put(item);
                    }
                }
                prefs.edit().putString(BankNotificationListenerService.KEY_QUEUE, remaining.toString()).apply();
            } catch (Exception ignored) {
                prefs.edit().putString(BankNotificationListenerService.KEY_QUEUE, "[]").apply();
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void getPendingDecisions(PluginCall call) {
        synchronized (BankNotificationListenerService.PREFS_LOCK) {
            SharedPreferences prefs = getContext().getSharedPreferences(
                    BankNotificationListenerService.PREFS_NAME,
                    Context.MODE_PRIVATE
            );
            String raw = prefs.getString(BankNotificationListenerService.KEY_DECISIONS, "[]");
            JSObject ret = new JSObject();
            try {
                JSArray arr = new JSArray(raw);
                ret.put("decisions", arr);
            } catch (Exception e) {
                ret.put("decisions", new JSArray());
            }
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void clearPendingDecisions(PluginCall call) {
        synchronized (BankNotificationListenerService.PREFS_LOCK) {
            SharedPreferences prefs = getContext().getSharedPreferences(
                    BankNotificationListenerService.PREFS_NAME,
                    Context.MODE_PRIVATE
            );

            JSArray idsToRemove = call.getArray("ids");
            if (idsToRemove == null) {
                prefs.edit().putString(BankNotificationListenerService.KEY_DECISIONS, "[]").apply();
                call.resolve();
                return;
            }

            Set<String> removeSet = new HashSet<>();
            for (int i = 0; i < idsToRemove.length(); i++) {
                String id = idsToRemove.optString(i, null);
                if (id != null) removeSet.add(id);
            }

            try {
                String raw = prefs.getString(BankNotificationListenerService.KEY_DECISIONS, "[]");
                JSONArray existing = new JSONArray(raw);
                JSONArray remaining = new JSONArray();
                for (int i = 0; i < existing.length(); i++) {
                    JSONObject item = existing.optJSONObject(i);
                    if (item != null && !removeSet.contains(item.optString("id"))) {
                        remaining.put(item);
                    }
                }
                prefs.edit().putString(BankNotificationListenerService.KEY_DECISIONS, remaining.toString()).apply();
            } catch (Exception ignored) {
                prefs.edit().putString(BankNotificationListenerService.KEY_DECISIONS, "[]").apply();
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void consumePendingReview(PluginCall call) {
        JSObject pending = pendingReviewRequest;
        pendingReviewRequest = null;
        if (pending == null) {
            JSObject empty = new JSObject();
            call.resolve(empty);
            return;
        }
        call.resolve(pending);
    }

    @PluginMethod
    public void showInteractiveNotification(PluginCall call) {
        String id = call.getString("id", "");
        if (id == null || id.trim().isEmpty()) {
            call.resolve();
            return;
        }
        try {
            String bankName = call.getString("bankName", "Banco / Cartão");
            String summaryTitle = call.getString("summaryTitle", "");
            String rawText = call.getString("rawText", "");
            String type = call.getString("type", "despesa");
            Double amountObj = call.getDouble("amount", 0.0);
            double amount = amountObj != null ? amountObj : 0.0;
            boolean isCashback = Boolean.TRUE.equals(call.getBoolean("isCashback", false));

            JSONObject item = new JSONObject();
            item.put("id", id.trim());
            item.put("packageName", call.getString("packageName", getContext().getPackageName()));
            item.put("bankName", bankName);
            item.put("sourceKind", call.getString("sourceKind", "scheduled_rule"));
            item.put("title", summaryTitle);
            item.put("text", rawText);
            item.put("timestamp", System.currentTimeMillis());

            boolean isIncome = "receita".equalsIgnoreCase(type);
            BankNotificationListenerService.postInteractiveBankNotification(
                    getContext(),
                    item,
                    bankName,
                    isIncome,
                    isCashback,
                    amount,
                    summaryTitle
            );
        } catch (Exception ignored) {
            // Safe fallback
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelBankNotification(PluginCall call) {
        String id = call.getString("id", "");
        if (id != null && !id.trim().isEmpty()) {
            try {
                int notifId = BankNotificationListenerService.computeNotificationId(id.trim());
                NotificationManagerCompat.from(getContext()).cancel(notifId);
            } catch (Exception ignored) {
                // Safe fallback
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void getCaptureConfig(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(
                BankNotificationListenerService.PREFS_NAME,
                Context.MODE_PRIVATE
        );
        String raw = prefs.getString(BankNotificationListenerService.KEY_CAPTURE_CONFIG, null);
        JSObject ret = new JSObject();
        try {
            if (raw != null && !raw.trim().isEmpty()) {
                JSONObject parsed = new JSONObject(raw);
                ret.put("captureBanksEnabled", parsed.optBoolean("captureBanksEnabled", true));
                ret.put("captureWalletEnabled", parsed.optBoolean("captureWalletEnabled", true));
                ret.put("captureSmsEnabled", parsed.optBoolean("captureSmsEnabled", true));
                ret.put("captureScheduledMessagesEnabled", parsed.optBoolean("captureScheduledMessagesEnabled", true));
                JSONArray apps = parsed.optJSONArray("manualApps");
                ret.put("manualApps", apps != null ? JSArray.from(apps.toString()) : new JSArray());
                call.resolve(ret);
                return;
            }
        } catch (Exception ignored) {
            // fallback to defaults
        }

        ret.put("captureBanksEnabled", true);
        ret.put("captureWalletEnabled", true);
        ret.put("captureSmsEnabled", true);
        ret.put("captureScheduledMessagesEnabled", true);
        ret.put("manualApps", new JSArray());
        call.resolve(ret);
    }

    @PluginMethod
    public void setCaptureConfig(PluginCall call) {
        try {
            boolean captureBanksEnabled = call.getBoolean("captureBanksEnabled", true);
            boolean captureWalletEnabled = call.getBoolean("captureWalletEnabled", true);
            boolean captureSmsEnabled = call.getBoolean("captureSmsEnabled", true);
            boolean captureScheduledMessagesEnabled = call.getBoolean("captureScheduledMessagesEnabled", true);
            JSArray rawManualApps = call.getArray("manualApps");

            JSONObject stored = new JSONObject();
            stored.put("captureBanksEnabled", captureBanksEnabled);
            stored.put("captureWalletEnabled", captureWalletEnabled);
            stored.put("captureSmsEnabled", captureSmsEnabled);
            stored.put("captureScheduledMessagesEnabled", captureScheduledMessagesEnabled);

            JSONArray sanitizedApps = new JSONArray();
            if (rawManualApps != null) {
                for (int i = 0; i < rawManualApps.length() && i < 80; i++) {
                    JSONObject obj = rawManualApps.optJSONObject(i);
                    if (obj == null) continue;
                    String pkg = obj.optString("packageName", "").trim();
                    if (pkg.isEmpty()) continue;
                    String label = obj.optString("label", pkg).trim();
                    boolean enabled = obj.optBoolean("enabled", true);

                    JSONObject entry = new JSONObject();
                    entry.put("packageName", pkg);
                    entry.put("label", label.isEmpty() ? pkg : label);
                    entry.put("enabled", enabled);
                    sanitizedApps.put(entry);
                }
            }
            stored.put("manualApps", sanitizedApps);

            SharedPreferences prefs = getContext().getSharedPreferences(
                    BankNotificationListenerService.PREFS_NAME,
                    Context.MODE_PRIVATE
            );
            prefs.edit().putString(BankNotificationListenerService.KEY_CAPTURE_CONFIG, stored.toString()).apply();

            JSObject ret = new JSObject();
            ret.put("saved", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Não foi possível salvar configurações de captura.", e);
        }
    }

    @PluginMethod
    public void getInstalledApps(PluginCall call) {
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        String selfPackage = context.getPackageName();
        Map<String, JSONObject> discovered = new HashMap<>();

        try {
            Intent launcherIntent = new Intent(Intent.ACTION_MAIN, null);
            launcherIntent.addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> resolveList = pm.queryIntentActivities(launcherIntent, 0);

            for (ResolveInfo info : resolveList) {
                if (info.activityInfo == null || info.activityInfo.packageName == null) continue;
                String pkg = info.activityInfo.packageName;
                if (pkg.equals(selfPackage) || discovered.containsKey(pkg)) continue;

                CharSequence labelCs = info.loadLabel(pm);
                String label = labelCs != null ? labelCs.toString().trim() : pkg;
                if (label.isEmpty()) label = pkg;

                JSONObject appObj = new JSONObject();
                appObj.put("packageName", pkg);
                appObj.put("label", label);
                appObj.put("isBuiltInBank", BankNotificationListenerService.SUPPORTED_BANKS.containsKey(pkg));
                appObj.put("isWallet", BankNotificationListenerService.WALLET_APPS.containsKey(pkg));
                appObj.put("isSms", BankNotificationListenerService.SMS_APPS.containsKey(pkg));
                discovered.put(pkg, appObj);
            }
        } catch (Exception ignored) {
            // Fallback empty if package query restricted
        }

        List<JSONObject> sorted = new ArrayList<>(discovered.values());
        Collections.sort(sorted, new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) {
                String la = a.optString("label", "").toLowerCase(Locale.ROOT);
                String lb = b.optString("label", "").toLowerCase(Locale.ROOT);
                return la.compareTo(lb);
            }
        });

        JSArray appsArray = new JSArray();
        for (JSONObject obj : sorted) {
            appsArray.put(obj);
        }
        JSObject ret = new JSObject();
        ret.put("apps", appsArray);
        call.resolve(ret);
    }
}
