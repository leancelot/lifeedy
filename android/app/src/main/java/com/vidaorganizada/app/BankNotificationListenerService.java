package com.vidaorganizada.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.NumberFormat;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class BankNotificationListenerService extends NotificationListenerService {
    public static final String PREFS_NAME = "vidaorganizada_bank_prefs";
    public static final String KEY_QUEUE = "pending_bank_notifications";
    public static final String KEY_RECENT = "recent_notification_hashes";
    public static final String KEY_CAPTURE_CONFIG = "bank_capture_config_v1";
    public static final String KEY_DECISIONS = "pending_bank_decisions";
    public static final String BANK_FINANCE_CHANNEL_ID = "lifeedy_finance";

    public static final Object PREFS_LOCK = new Object();

    private static final int MAX_QUEUE_SIZE = 120;
    private static final int MAX_DECISIONS_SIZE = 120;
    private static final long DEDUPE_WINDOW_MS = 90_000L;
    private static final int MAX_TEXT_CHARS = 600;

    private static final Pattern MONEY_PATTERN = Pattern.compile(
            "(?:(?:R\\$|RS|BRL)\\s*|\\bvalor\\s*(?:aproximado\\s*|previsto\\s*|total\\s*)?(?:de|:)?\\s*)(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:,\\d{1,2})?|\\d+\\.\\d{2})|\\b(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+\\.\\d{2})\\b",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern NOISE_CARD_FINAL_PATTERN = Pattern.compile(
            "\\b(?:cart[aã]o\\s*)?(?:final|terminado\\s*em)\\s*[•*xX]*\\d{4}\\b",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern NOISE_MASKED_DIGITS_PATTERN = Pattern.compile("[•*xX]{2,}\\s*\\d{4}\\b");
    private static final Pattern NOISE_PHONE_PATTERN = Pattern.compile("\\(\\d{2}\\)\\s*9?\\d{4}[-.\\s]?\\d{4}\\b");
    private static final Pattern NOISE_CODE_PATTERN = Pattern.compile("\\b(?:NSU|AUT|COD|DOC|PROTOCOLO)\\s*[:#-]?\\s*\\d+\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern NOISE_TIME_PATTERN = Pattern.compile("\\b\\d{2}[:h]\\d{2}\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern NOISE_DATE_PATTERN = Pattern.compile("\\b\\d{2}/\\d{2}(?:/\\d{2,4})?\\b");

    private static final Pattern CURRENCY_EXTRACT_PATTERN = Pattern.compile(
            "(?:R\\$|RS|BRL)\\s*(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:,\\d{1,2})?|\\d+\\.\\d{2})",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern CASHBACK_SUFFIX_AMOUNT_PATTERN = Pattern.compile(
            "(?:R\\$|RS|BRL)\\s*(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:,\\d{1,2})?|\\d+\\.\\d{2})\\s*(?:de\\s+|em\\s+|como\\s+)?(?:cashback|retorno|b[oô]nus|recompensa|volta)",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern CASHBACK_PREFIX_AMOUNT_PATTERN = Pattern.compile(
            "\\b(?:cashback|retorno|b[oô]nus|recompensa|volta|ganhou|recebeu|creditad[oa]|gerou|retornou|devolv(?:eu|ido))\\b(?:(?!\\bcompra\\b|\\bpagamento\\b|\\bgasto\\b)[^.\\n]){0,32}?(?:R\\$|RS|BRL)\\s*(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+(?:,\\d{1,2})?|\\d+\\.\\d{2})",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern ALWAYS_BLACKLIST_PATTERN = Pattern.compile(
            "c[oó]digo\\s*(?:de\\s*)?(?:verifica[cç][aã]o|seguran[cç]a|acesso|confirma[cç][aã]o)|\\btoken\\b|\\bopt-in\\b|\\botp\\b|limite\\s*(?:dispon[ií]vel|alterado|aumentado|aprovado|emergencial)|empr[eé]stimo\\s*(?:pr[eé]-aprovado|dispon[ií]vel|liberado)|aprova[cç][aã]o\\s*em\\s*2\\s*etapas|autorize\\s*o\\s*(?:login|acesso|dispositivo)|clique\\s*aqui\\s*para\\s*aproveitar|\\bganhe\\s+at[eé](?![A-Za-zÀ-ÿ0-9_])|\\bindique\\s+e\\s+ganhe(?![A-Za-zÀ-ÿ0-9_])|\\baproveite\\s+(?:j[aá]|agora|esta\\s+oferta)(?![A-Za-zÀ-ÿ0-9_])|(?:compra|transa[cç][aã]o|pagamento)\\s*(?:negad[ao]|recusad[ao]|cancelad[ao]|estornad[ao]\\s*por\\s*falha)|\\bsaldo\\s*(?:atual|dispon[ií]vel|em\\s*conta)\\b",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern STRONG_TRANSACTION_VERBS_PATTERN = Pattern.compile(
            "compra\\s*(?:a\\s*vista\\s*|no\\s*(?:cr[eé]dito|d[eé]bito)\\s*)?(?:aprovada|realizada|efetuada)|transa[cç][aã]o\\s*(?:no\\s*(?:cr[eé]dito|d[eé]bito)\\s*)?aprovada|compra\\s*(?:de\\s*R\\$|realizada)|pix\\s*(?:recebido|enviado|realizado|transferido)|voc[eê]\\s*(?:recebeu|pagou|transferiu|enviou|comprou|gastou)|transfer[eê]ncia\\s*(?:recebida|enviada|realizada)|pagamento\\s*(?:aprovado|realizado|recebido|efetuado)|saque\\s*(?:realizado|efetuado)|estorno\\s*(?:aprovado|realizado|creditado)|reembolso\\s*(?:recebido|creditado)|(?:cashback|b[oô]nus|recompensa)\\s*(?:recebid[oa]|creditad[oa]|dispon[ií]vel|em\\s*conta)|voc[eê]\\s*(?:ganhou|recebeu)\\s*[\\s\\S]{0,30}?(?:cashback|b[oô]nus|recompensa)",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern EXECUTED_SCHEDULED_PATTERN = Pattern.compile(
            "(?:pix|pagamento|agendamento|d[eé]bito\\s*autom[aá]tico)\\s*(?:agendad[oa]\\s*)?(?:realizad[oa]|efetuad[oa]|conclu[ií]d[oa]|debitad[oa]|pago)",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern SCHEDULED_PATTERN = Pattern.compile(
            "\\bpix\\s*agendad[oa]\\b|(?:pagamento|ted|doc|transfer[eê]ncia|boleto|conta|cobran[cç]a|lan[cç]amento)\\s*(?:foi\\s*)?(?:agendad[oa]|programad[oa]|previst[oa])|agendament[oa]\\s*(?:de\\s*)?(?:pix|pagamento|transfer[eê]ncia|boleto|conta)|d[eé]bito\\s*autom[aá]tico\\s*(?:agendad[oa]|programad[oa]|previst[oa])?|fatura\\s*(?:fechada|dispon[ií]vel|aberta|vence|com\\s*vencimento|para\\s*\\d{2}/\\d{2})|\\bvence\\s*(?:em|hoje|amanh[aã]|dia\\s*\\d{1,2})\\b|\\bvencimento\\s*(?:em|para|:)?\\s*\\d{2}/\\d{2}\\b|\\bagendad[oa]\\s*(?:para|em)\\s*(?:\\d{2}/\\d{2}|amanh[aã]|dia\\s*\\d{1,2})\\b|\\bprogramad[oa]\\s*(?:para|em)\\s*(?:\\d{2}/\\d{2}|amanh[aã]|dia\\s*\\d{1,2})\\b",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern CASHBACK_PATTERN = Pattern.compile(
            "\\bcashback\\b|\\bvolta\\s*pra\\s*voc[eê](?![A-Za-zÀ-ÿ0-9_])|\\b(?:retorno|volta)\\s*(?:de\\s*)?(?:\\d+(?:[.,]\\d+)?%|\\bcashback\\b)|\\bb[oô]nus\\s*(?:de\\s*compra|recebido|creditado)\\b|\\brecompensa\\b",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern CASHBACK_EARNED_PATTERN = Pattern.compile(
            "\\b(?:ganhou|recebeu|recebid[oa]|creditad[oa]|gerou|voltou|retornou|devolv(?:eu|ido)|volta\\s*pra\\s*voc[eê](?![A-Za-zÀ-ÿ0-9_]))",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern PURCHASE_DOMINANT_PATTERN = Pattern.compile(
            "compra\\s*(?:a\\s*vista\\s*|no\\s*(?:cr[eé]dito|d[eé]bito)\\s*)?(?:aprovada|realizada|efetuada)|transa[cç][aã]o\\s*(?:no\\s*(?:cr[eé]dito|d[eé]bito)\\s*)?aprovada|pagamento\\s*(?:aprovado|realizado|efetuado)",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern INCOME_KEYWORDS_PATTERN = Pattern.compile(
            "\\brecebeu\\b|\\brecebido\\b|\\brecebida\\b|cr[eé]dito\\s*em\\s*conta|\\bestorno\\b|\\breembolso\\b|\\brendimento\\b|\\bdividendo\\b|\\bsal[aá]rio\\b|dep[oó]sito\\s*(?:recebido|compensado|creditado|realizado)|\\bentrada\\b|ted\\s*recebid|doc\\s*recebid|pix\\s*recebid|transfer[eê]ncia\\s*recebid",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern EXPENSE_KEYWORDS_PATTERN = Pattern.compile(
            "\\bcompra\\b|\\btransa[cç][aã]o\\s*aprovada\\b|\\bgasto\\b|\\benviado\\b|\\benviada\\b|\\benviou\\b|\\bpagou\\b|\\bpagamento\\b|\\bpago\\b|\\btransferiu\\b|\\bsaque\\b|\\btarifa\\b|\\banuidade\\b|\\bassinatura\\b|d[eé]bito\\s*(?:em\\s*conta|autom[aá]tico)|\\bboleto\\b|\\bfatura\\b|cobran[cç]a|pix\\s*enviad|transfer[eê]ncia\\s*enviad",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern WALLET_HINT_PATTERN = Pattern.compile(
            "google\\s*wallet|carteira\\s*do\\s*google|google\\s*pay|gpay|samsung\\s*wallet|samsung\\s*pay|tap\\s*(?:&|and)\\s*pay|por\\s*aproxima[cç][aã]o|\\baproxima[cç][aã]o\\b|contactless|\\b(?:visa|mastercard|master|elo|amex|american\\s*express|hipercard)\\s*(?:[•*xX]{2,}\\s*\\d{4}|final\\s*\\d{4}|\\d{4})|\\bcom\\s+(?:visa|mastercard|master|elo|amex|cart[aã]o)\\b",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern INFINITEPAY_TEXT_PATTERN = Pattern.compile(
            "\\binfinite\\s*pay\\b|\\bcloudwalk\\b",
            Pattern.CASE_INSENSITIVE
    );

    public static final Map<String, String> SUPPORTED_BANKS;
    public static final Map<String, String> WALLET_APPS;
    public static final Map<String, String> SMS_APPS;

    static {
        Map<String, String> banks = new HashMap<>();
        banks.put("com.nu.production", "Nubank");
        banks.put("br.com.intermedium", "Banco Inter");
        banks.put("com.itau", "Itaú");
        banks.put("com.itau.pers", "Itaú Personnalité");
        banks.put("com.itau.empresas", "Itaú Empresas");
        banks.put("com.itau.iti", "iti Itaú");
        banks.put("com.bradesco", "Bradesco");
        banks.put("com.bradesco.prime", "Bradesco Prime");
        banks.put("com.santander.app", "Santander");
        banks.put("br.com.bb.android", "Banco do Brasil");
        banks.put("br.com.gabba.Caixa", "Caixa");
        banks.put("br.com.caixa.tem", "Caixa Tem");
        banks.put("com.c6bank.app", "C6 Bank");
        banks.put("com.picpay", "PicPay");
        banks.put("com.mercadopago.wallet", "Mercado Pago");
        banks.put("com.mercadolibre", "Mercado Livre");
        banks.put("br.com.uol.ps.myaccount", "PagBank");
        banks.put("com.btgpactual.pactualdigital.mobile", "BTG Pactual");
        banks.put("com.btgpactual.banking", "BTG Banking");
        banks.put("br.com.neon", "Neon");
        banks.put("br.com.willbank", "Will Bank");
        banks.put("br.com.bradesco.next", "Next");
        banks.put("br.com.sicredi.app", "Sicredi");
        banks.put("br.com.sicoob.app", "Sicoob");
        banks.put("br.com.cora.app", "Cora");
        banks.put("br.com.xp.carteira", "XP");
        banks.put("br.com.stone.ton", "Ton");
        banks.put("br.com.stone.conta", "Stone");
        banks.put("br.com.ame.digital", "Ame Digital");
        banks.put("br.com.bancopan.app", "Banco Pan");
        banks.put("com.banrisul.app", "Banrisul");
        banks.put("br.com.brb.banco", "BRB");
        banks.put("br.com.safra.safraapp", "Banco Safra");
        banks.put("com.recargapay", "RecargaPay");
        banks.put("com.pay99.wallet", "99Pay");
        banks.put("io.cloudwalk.infinitepaydash", "InfinitePay");
        banks.put("br.com.cloudwalk.infinitepay", "InfinitePay");
        banks.put("io.infinitepay", "InfinitePay");
        banks.put("br.com.infinitepay", "InfinitePay");
        SUPPORTED_BANKS = Collections.unmodifiableMap(banks);

        Map<String, String> wallets = new HashMap<>();
        wallets.put("com.google.android.apps.walletnfcrel", "Google Wallet");
        wallets.put("com.google.android.apps.nbu.paisa.user", "Google Pay");
        wallets.put("com.samsung.android.spay", "Samsung Wallet");
        WALLET_APPS = Collections.unmodifiableMap(wallets);

        Map<String, String> sms = new HashMap<>();
        sms.put("com.google.android.apps.messaging", "Mensagens (SMS)");
        sms.put("com.samsung.android.messaging", "Mensagens Samsung (SMS)");
        sms.put("com.android.mms", "Mensagens (SMS)");
        sms.put("com.motorola.messaging", "Mensagens (SMS)");
        sms.put("com.oneplus.mms", "Mensagens (SMS)");
        SMS_APPS = Collections.unmodifiableMap(sms);
    }

    private static final class CaptureDecision {
        final String sourceKind;
        final String sourceLabel;

        CaptureDecision(String sourceKind, String sourceLabel) {
            this.sourceKind = sourceKind;
            this.sourceLabel = sourceLabel;
        }
    }

    private static final class NativeClassification {
        final boolean isIncome;
        final boolean isCashback;
        final double amount;
        final String displayBankName;

        NativeClassification(boolean isIncome, boolean isCashback, double amount, String displayBankName) {
            this.isIncome = isIncome;
            this.isCashback = isCashback;
            this.amount = amount;
            this.displayBankName = displayBankName;
        }
    }

    public static int computeNotificationId(String itemId) {
        if (itemId == null || itemId.isEmpty()) return 10001;
        return (itemId.hashCode() & 0x03ffffff) + 10000;
    }

    public static JSONObject findInQueue(Context context, String itemId) {
        if (context == null || itemId == null) return null;
        synchronized (PREFS_LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_QUEUE, "[]");
            try {
                JSONArray queue = new JSONArray(raw);
                for (int i = 0; i < queue.length(); i++) {
                    JSONObject obj = queue.optJSONObject(i);
                    if (obj != null && itemId.equals(obj.optString("id"))) {
                        return obj;
                    }
                }
            } catch (Exception ignored) {
                return null;
            }
            return null;
        }
    }

    public static void removeFromQueue(Context context, String itemId) {
        if (context == null || itemId == null) return;
        synchronized (PREFS_LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_QUEUE, "[]");
            try {
                JSONArray existing = new JSONArray(raw);
                JSONArray remaining = new JSONArray();
                for (int i = 0; i < existing.length(); i++) {
                    JSONObject item = existing.optJSONObject(i);
                    if (item != null && !itemId.equals(item.optString("id"))) {
                        remaining.put(item);
                    }
                }
                prefs.edit().putString(KEY_QUEUE, remaining.toString()).apply();
            } catch (Exception ignored) {
                // Safe fallback
            }
        }
    }

    public static void appendDecision(Context context, JSONObject decision) {
        if (context == null || decision == null) return;
        String decisionId = decision.optString("id", "");
        if (decisionId.isEmpty()) return;

        synchronized (PREFS_LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_DECISIONS, "[]");
            try {
                JSONArray existing = new JSONArray(raw);
                JSONArray next = new JSONArray();
                for (int i = 0; i < existing.length(); i++) {
                    JSONObject entry = existing.optJSONObject(i);
                    if (entry != null && !decisionId.equals(entry.optString("id"))) {
                        next.put(entry);
                    }
                }
                next.put(decision);

                if (next.length() > MAX_DECISIONS_SIZE) {
                    JSONArray trimmed = new JSONArray();
                    int start = next.length() - MAX_DECISIONS_SIZE;
                    for (int i = start; i < next.length(); i++) {
                        trimmed.put(next.get(i));
                    }
                    next = trimmed;
                }
                prefs.edit().putString(KEY_DECISIONS, next.toString()).apply();
            } catch (Exception ignored) {
                JSONArray fallback = new JSONArray();
                fallback.put(decision);
                prefs.edit().putString(KEY_DECISIONS, fallback.toString()).apply();
            }
        }
    }

    private static void ensureFinanceNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel existing = nm.getNotificationChannel(BANK_FINANCE_CHANNEL_ID);
        if (existing != null) return;

        NotificationChannel channel = new NotificationChannel(
                BANK_FINANCE_CHANNEL_ID,
                "Alertas Financeiros",
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Movimentações financeiras detectadas, cashback e revisões pendentes");
        channel.enableVibration(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        nm.createNotificationChannel(channel);
    }

    private static String formatBRLCurrency(double amount) {
        try {
            NumberFormat nf = NumberFormat.getCurrencyInstance(new Locale("pt", "BR"));
            return nf.format(amount);
        } catch (Exception ignored) {
            return String.format(new Locale("pt", "BR"), "R$ %.2f", amount);
        }
    }

    public static void postInteractiveBankNotification(
            Context context,
            JSONObject item,
            String displayBankName,
            boolean isIncome,
            boolean isCashback,
            double amount,
            String summaryLine
    ) {
        if (context == null || item == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }
        NotificationManagerCompat nm = NotificationManagerCompat.from(context);
        if (!nm.areNotificationsEnabled()) {
            return;
        }

        ensureFinanceNotificationChannel(context);

        String itemId = item.optString("id", "");
        if (itemId.isEmpty()) return;

        int notifId = computeNotificationId(itemId);
        int baseRequestCode = notifId * 4;
        int immutableFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

        String rawItemJson = item.toString();

        // 1. Confirmar (background BroadcastReceiver — does NOT open app)
        Intent confirmIntent = new Intent(context, BankNotificationActionReceiver.class);
        confirmIntent.setAction(BankNotificationActionReceiver.ACTION_CONFIRM);
        confirmIntent.putExtra(BankNotificationActionReceiver.EXTRA_ITEM_ID, itemId);
        confirmIntent.putExtra(BankNotificationActionReceiver.EXTRA_NOTIF_ID, notifId);
        confirmIntent.putExtra(BankNotificationActionReceiver.EXTRA_ITEM_JSON, rawItemJson);
        PendingIntent confirmPi = PendingIntent.getBroadcast(
                context,
                baseRequestCode + 1,
                confirmIntent,
                immutableFlags
        );

        // 2. Revisar / tap on body (opens MainActivity straight to Finanças -> edit modal)
        Intent reviewIntent = new Intent(context, MainActivity.class);
        reviewIntent.setAction(BankNotificationPlugin.ACTION_REVIEW_MOVEMENT);
        reviewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        reviewIntent.putExtra(BankNotificationPlugin.EXTRA_TARGET_TAB, "financas");
        reviewIntent.putExtra(BankNotificationPlugin.EXTRA_REVIEW_PENDING_ID, itemId);
        reviewIntent.putExtra(BankNotificationPlugin.EXTRA_NOTIF_ID, notifId);
        reviewIntent.putExtra(BankNotificationPlugin.EXTRA_ITEM_JSON, rawItemJson);
        PendingIntent reviewPi = PendingIntent.getActivity(
                context,
                baseRequestCode + 2,
                reviewIntent,
                immutableFlags
        );

        // 3. Excluir (background BroadcastReceiver — does NOT open app)
        Intent dismissIntent = new Intent(context, BankNotificationActionReceiver.class);
        dismissIntent.setAction(BankNotificationActionReceiver.ACTION_DISMISS);
        dismissIntent.putExtra(BankNotificationActionReceiver.EXTRA_ITEM_ID, itemId);
        dismissIntent.putExtra(BankNotificationActionReceiver.EXTRA_NOTIF_ID, notifId);
        dismissIntent.putExtra(BankNotificationActionReceiver.EXTRA_ITEM_JSON, rawItemJson);
        PendingIntent dismissPi = PendingIntent.getBroadcast(
                context,
                baseRequestCode + 3,
                dismissIntent,
                immutableFlags
        );

        String bankLabel = (displayBankName != null && !displayBankName.trim().isEmpty())
                ? displayBankName.trim()
                : "Movimentação";

        String amountText = amount > 0 ? formatBRLCurrency(amount) : "";
        String notifTitle;
        if (isCashback && amount > 0) {
            notifTitle = bankLabel + " • Cashback + " + amountText;
        } else if (amount > 0) {
            notifTitle = bankLabel + (isIncome ? " • Receita + " : " • Despesa - ") + amountText;
        } else {
            notifTitle = bankLabel + " • Revisar movimentação";
        }

        String rawText = item.optString("text", "").trim();
        String bodyPreview = (summaryLine != null && !summaryLine.trim().isEmpty())
                ? summaryLine.trim()
                : (!rawText.isEmpty() ? rawText : "Toque em Confirmar, Revisar ou Excluir.");

        String expandedText = bodyPreview;
        if (!rawText.isEmpty() && !rawText.equals(bodyPreview)) {
            expandedText = bodyPreview + "\n" + rawText;
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, BANK_FINANCE_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_lifeedy)
                .setContentTitle(notifTitle)
                .setContentText(bodyPreview)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(expandedText))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_EVENT)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .setContentIntent(reviewPi)
                .addAction(0, "Confirmar", confirmPi)
                .addAction(0, "Revisar", reviewPi)
                .addAction(0, "Excluir", dismissPi);

        try {
            nm.notify(notifId, builder.build());
        } catch (SecurityException ignored) {
            // Safe fallback when permission is revoked between check and notify
        }
    }

    private String safeTrim(CharSequence cs) {
        if (cs == null) return "";
        String value = cs.toString().trim();
        if (value.length() > MAX_TEXT_CHARS) {
            return value.substring(0, MAX_TEXT_CHARS);
        }
        return value;
    }

    private static String stripNoiseBeforeParsing(String text) {
        String s = NOISE_CARD_FINAL_PATTERN.matcher(text).replaceAll(" ");
        s = NOISE_MASKED_DIGITS_PATTERN.matcher(s).replaceAll(" ");
        s = NOISE_PHONE_PATTERN.matcher(s).replaceAll(" ");
        s = NOISE_CODE_PATTERN.matcher(s).replaceAll(" ");
        s = NOISE_TIME_PATTERN.matcher(s).replaceAll(" ");
        s = NOISE_DATE_PATTERN.matcher(s).replaceAll(" ");
        return s;
    }

    private static double parseBrazilianNumber(String raw) {
        if (raw == null) return -1;
        String cleaned = raw.trim();
        String normalized = cleaned.contains(",")
                ? cleaned.replace(".", "").replace(",", ".")
                : cleaned;
        try {
            double val = Double.parseDouble(normalized);
            if (!Double.isFinite(val) || val <= 0) return -1;
            return Math.round(val * 100.0) / 100.0;
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private static double extractGenericBRLAmount(String combined) {
        String sanitized = stripNoiseBeforeParsing(combined);
        Matcher currencyMatcher = CURRENCY_EXTRACT_PATTERN.matcher(sanitized);
        if (currencyMatcher.find()) {
            double v = parseBrazilianNumber(currencyMatcher.group(1));
            if (v > 0) return v;
        }
        Matcher moneyMatcher = MONEY_PATTERN.matcher(sanitized);
        if (moneyMatcher.find()) {
            String g = moneyMatcher.group(1) != null ? moneyMatcher.group(1) : moneyMatcher.group(2);
            double v = parseBrazilianNumber(g);
            if (v > 0) return v;
        }
        return -1;
    }

    private static double extractCashbackBRLAmount(String combined) {
        String sanitized = stripNoiseBeforeParsing(combined);
        Matcher suffixMatcher = CASHBACK_SUFFIX_AMOUNT_PATTERN.matcher(sanitized);
        if (suffixMatcher.find()) {
            double v = parseBrazilianNumber(suffixMatcher.group(1));
            if (v > 0) return v;
        }
        Matcher prefixMatcher = CASHBACK_PREFIX_AMOUNT_PATTERN.matcher(sanitized);
        if (prefixMatcher.find()) {
            double v = parseBrazilianNumber(prefixMatcher.group(1));
            if (v > 0) return v;
        }
        return -1;
    }

    private NativeClassification classifyForNativeNotification(
            String combined,
            CaptureDecision decision,
            boolean includeScheduledMessages
    ) {
        boolean hasStrongVerb = STRONG_TRANSACTION_VERBS_PATTERN.matcher(combined).find();
        boolean isBlacklisted = ALWAYS_BLACKLIST_PATTERN.matcher(combined).find();
        if (isBlacklisted && !hasStrongVerb) {
            return null;
        }

        boolean isExecutedScheduled = EXECUTED_SCHEDULED_PATTERN.matcher(combined).find();
        boolean isScheduledCandidate = !isExecutedScheduled && SCHEDULED_PATTERN.matcher(combined).find();
        if (isScheduledCandidate && !includeScheduledMessages) {
            return null;
        }

        boolean hasCashbackMention = CASHBACK_PATTERN.matcher(combined).find();
        double explicitCashbackAmount = hasCashbackMention ? extractCashbackBRLAmount(combined) : -1;
        boolean isCashbackIncome = hasCashbackMention && (
                explicitCashbackAmount > 0 ||
                CASHBACK_EARNED_PATTERN.matcher(combined).find() ||
                !PURCHASE_DOMINANT_PATTERN.matcher(combined).find()
        );

        double amount = (isCashbackIncome && explicitCashbackAmount > 0)
                ? explicitCashbackAmount
                : extractGenericBRLAmount(combined);
        if (amount <= 0) {
            return null;
        }

        boolean isWalletSignal = "wallet".equals(decision.sourceKind) || WALLET_HINT_PATTERN.matcher(combined).find();
        boolean isIncome = isCashbackIncome || INCOME_KEYWORDS_PATTERN.matcher(combined).find();
        boolean isExpense = EXPENSE_KEYWORDS_PATTERN.matcher(combined).find() || isWalletSignal || isScheduledCandidate;
        boolean allowAmbiguous = "manual_app".equals(decision.sourceKind) || "sms".equals(decision.sourceKind);

        if (!isIncome && !isExpense && !allowAmbiguous) {
            return null;
        }

        String displayBank = decision.sourceLabel;
        if (("sms".equals(decision.sourceKind) || "manual_app".equals(decision.sourceKind))
                && INFINITEPAY_TEXT_PATTERN.matcher(combined).find()) {
            displayBank = "InfinitePay";
        }

        return new NativeClassification(isIncome, isCashbackIncome, amount, displayBank);
    }

    private JSONObject readCaptureConfig(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_CAPTURE_CONFIG, null);
        if (raw == null || raw.trim().isEmpty()) {
            return new JSONObject();
        }
        try {
            return new JSONObject(raw);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    private CaptureDecision resolveCaptureDecision(Context context, String packageName, String combinedText, JSONObject cfg) {
        if (packageName == null || packageName.equals(context.getPackageName())) {
            return null;
        }

        boolean banksEnabled = cfg.optBoolean("captureBanksEnabled", true);
        boolean walletEnabled = cfg.optBoolean("captureWalletEnabled", true);
        boolean smsEnabled = cfg.optBoolean("captureSmsEnabled", true);

        // 1. Check built-in Wallets
        if (WALLET_APPS.containsKey(packageName)) {
            if (!walletEnabled) return null;
            return new CaptureDecision("wallet", WALLET_APPS.get(packageName));
        }

        // Google Play Services sometimes posts Tap & Pay / Google Wallet notifications
        if ("com.google.android.gms".equals(packageName)) {
            if (walletEnabled && WALLET_HINT_PATTERN.matcher(combinedText).find()) {
                return new CaptureDecision("wallet", "Google Wallet");
            }
            return null;
        }

        // 2. Check built-in SMS apps
        if (SMS_APPS.containsKey(packageName)) {
            if (!smsEnabled) return null;
            return new CaptureDecision("sms", SMS_APPS.get(packageName));
        }

        // 3. Check built-in Banks
        if (SUPPORTED_BANKS.containsKey(packageName)) {
            if (!banksEnabled) return null;
            return new CaptureDecision("bank", SUPPORTED_BANKS.get(packageName));
        }

        // 4. Check user-activated manual apps
        JSONArray manualApps = cfg.optJSONArray("manualApps");
        if (manualApps != null) {
            for (int i = 0; i < manualApps.length(); i++) {
                JSONObject appObj = manualApps.optJSONObject(i);
                if (appObj == null) continue;
                String pkg = appObj.optString("packageName", "").trim();
                boolean appEnabled = appObj.optBoolean("enabled", true);
                if (appEnabled && packageName.equals(pkg)) {
                    String label = appObj.optString("label", "").trim();
                    if (label.isEmpty()) label = pkg;
                    return new CaptureDecision("manual_app", label);
                }
            }
        }

        return null;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.getNotification() == null) return;

        String packageName = sbn.getPackageName();
        if (packageName == null) return;

        Notification notification = sbn.getNotification();
        if ((notification.flags & Notification.FLAG_ONGOING_EVENT) != 0 ||
            (notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) {
            return;
        }

        Bundle extras = notification.extras;
        if (extras == null) return;

        String title = safeTrim(extras.getCharSequence(Notification.EXTRA_TITLE));
        String text = safeTrim(extras.getCharSequence(Notification.EXTRA_TEXT));
        String bigText = safeTrim(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
        String subText = safeTrim(extras.getCharSequence(Notification.EXTRA_SUB_TEXT));

        StringBuilder linesBuilder = new StringBuilder();
        CharSequence[] textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
        if (textLines != null && textLines.length > 0) {
            for (CharSequence line : textLines) {
                String cleanLine = safeTrim(line);
                if (!cleanLine.isEmpty()) {
                    if (linesBuilder.length() > 0) linesBuilder.append(" | ");
                    linesBuilder.append(cleanLine);
                }
            }
        }

        String primaryBody = !bigText.isEmpty() ? bigText : (!text.isEmpty() ? text : linesBuilder.toString());
        if (!subText.isEmpty() && !primaryBody.toLowerCase(Locale.ROOT).contains(subText.toLowerCase(Locale.ROOT))) {
            primaryBody = primaryBody.isEmpty() ? subText : (primaryBody + " " + subText);
        }

        String combined = (title + " " + primaryBody).trim();
        if (combined.length() > MAX_TEXT_CHARS) {
            combined = combined.substring(0, MAX_TEXT_CHARS);
        }
        if (combined.isEmpty()) return;

        JSONObject cfg = readCaptureConfig(this);
        CaptureDecision decision = resolveCaptureDecision(this, packageName, combined, cfg);
        if (decision == null) {
            return;
        }

        if (!MONEY_PATTERN.matcher(combined).find()) {
            return;
        }

        boolean includeScheduled = cfg.optBoolean("captureScheduledMessagesEnabled", true);
        NativeClassification classification = classifyForNativeNotification(combined, decision, includeScheduled);
        if (classification == null) {
            return;
        }

        long postTime = sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis();
        String signatureKey = (packageName + "|" + title + "|" + primaryBody).toLowerCase(Locale.ROOT);

        if (isDuplicateRecent(signatureKey, postTime)) {
            return;
        }

        try {
            JSONObject item = new JSONObject();
            item.put("id", "bn-" + UUID.randomUUID().toString());
            item.put("packageName", packageName);
            item.put("bankName", classification.displayBankName);
            item.put("sourceKind", decision.sourceKind);
            item.put("title", title);
            item.put("text", primaryBody);
            item.put("timestamp", postTime);

            enqueueItem(item);
            BankNotificationPlugin.emitNotificationToJs(item);

            String summaryLine = !title.isEmpty() && !title.equalsIgnoreCase(classification.displayBankName)
                    ? title
                    : primaryBody;
            postInteractiveBankNotification(
                    this,
                    item,
                    classification.displayBankName,
                    classification.isIncome,
                    classification.isCashback,
                    classification.amount,
                    summaryLine
            );
        } catch (Exception ignored) {
            // Ignora falhas de serialização silenciosamente
        }
    }

    private boolean isDuplicateRecent(String signatureKey, long nowMs) {
        synchronized (PREFS_LOCK) {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_RECENT, "[]");
            JSONArray updated = new JSONArray();
            boolean found = false;

            try {
                JSONArray existing = new JSONArray(raw);
                for (int i = 0; i < existing.length(); i++) {
                    JSONObject entry = existing.optJSONObject(i);
                    if (entry == null) continue;
                    long ts = entry.optLong("ts", 0L);
                    if (nowMs - ts <= DEDUPE_WINDOW_MS) {
                        updated.put(entry);
                        if (signatureKey.equals(entry.optString("key"))) {
                            found = true;
                        }
                    }
                }
                if (!found) {
                    JSONObject nextEntry = new JSONObject();
                    nextEntry.put("key", signatureKey);
                    nextEntry.put("ts", nowMs);
                    updated.put(nextEntry);
                    prefs.edit().putString(KEY_RECENT, updated.toString()).apply();
                }
            } catch (Exception ignored) {
                return false;
            }

            return found;
        }
    }

    private void enqueueItem(JSONObject item) {
        synchronized (PREFS_LOCK) {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_QUEUE, "[]");
            try {
                JSONArray queue = new JSONArray(raw);
                queue.put(item);

                if (queue.length() > MAX_QUEUE_SIZE) {
                    JSONArray trimmed = new JSONArray();
                    int start = queue.length() - MAX_QUEUE_SIZE;
                    for (int i = start; i < queue.length(); i++) {
                        trimmed.put(queue.get(i));
                    }
                    queue = trimmed;
                }
                prefs.edit().putString(KEY_QUEUE, queue.toString()).apply();
            } catch (Exception ignored) {
                JSONArray fallback = new JSONArray();
                fallback.put(item);
                prefs.edit().putString(KEY_QUEUE, fallback.toString()).apply();
            }
        }
    }
}
