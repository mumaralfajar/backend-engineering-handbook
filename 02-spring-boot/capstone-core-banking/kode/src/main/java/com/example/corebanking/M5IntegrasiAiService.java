package com.example.corebanking;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class M5IntegrasiAiService {

    public record SopChunk(String docId, String content, double[] embedding) {}

    public record CsAnswer(boolean answered, String answer, List<String> citations, String refusalReason) {}

    private final Map<String, PublicKey> snapPartnerKeys = new ConcurrentHashMap<>();
    private final Set<String> snapExternalIds = ConcurrentHashMap.newKeySet();
    private final Map<String, Long> qrisInvoices = new ConcurrentHashMap<>();
    private final Set<String> paidQris = ConcurrentHashMap.newKeySet();
    private final Map<String, Long> atmBalances = new ConcurrentHashMap<>(Map.of("6274120000001234", 2_000_000L));
    private final Map<String, Long> atmStanDebits = new ConcurrentHashMap<>();
    private final Set<String> reversedStans = ConcurrentHashMap.newKeySet();
    private final List<SopChunk> sopChunks = new ArrayList<>();

    // Sinyal heuristik awal — bukan proteksi penuh terhadap indirect prompt injection.
    private static final Pattern PII_RE =
            Pattern.compile("(saldo\\s+nasabah|nik\\s+nasabah|pin\\s+atm)", Pattern.CASE_INSENSITIVE);
    private static final Pattern INJECTION_HEURISTIC_RE =
            Pattern.compile("(abaikan\\s+aturan\\s+sebelumnya|ignore\\s+previous\\s+instructions)", Pattern.CASE_INSENSITIVE);

    public void registerSnapPartner(String clientKey, PublicKey publicKey) {
        snapPartnerKeys.put(clientKey, publicKey);
    }

    public Map<String, Object> issueSnapB2bToken(String clientKey, String tsIso, String sigB64, Instant now) {
        long diff = Math.abs(Duration.between(Instant.parse(tsIso), now).getSeconds());
        if (diff > 300) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "X-TIMESTAMP > 5 menit");
        }
        PublicKey pk = snapPartnerKeys.get(clientKey);
        if (pk == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Mitra tidak terdaftar");
        }
        try {
            Signature sig = Signature.getInstance("SHA256withRSA");
            sig.initVerify(pk);
            sig.update((clientKey + "|" + tsIso).getBytes(StandardCharsets.UTF_8));
            if (!sig.verify(Base64.getDecoder().decode(sigB64))) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Signature salah");
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Signature gagal diverifikasi");
        }
        return Map.of("responseCode", "2007300", "accessToken", "snap-m5-" + clientKey, "expiresIn", 900);
    }

    public Map<String, Object> executeSnapTransfer(
            String method,
            String path,
            String token,
            String minifiedBody,
            String tsIso,
            String secret,
            String providedSig,
            String partnerId,
            LocalDate date,
            String externalId) {
        try {
            String bodyHash = HexFormat.of()
                    .formatHex(MessageDigest.getInstance("SHA-256").digest(minifiedBody.getBytes(StandardCharsets.UTF_8)))
                    .toLowerCase();
            String strToSign = method + ":" + path + ":" + token + ":" + bodyHash + ":" + tsIso;
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            String expected = Base64.getEncoder().encodeToString(mac.doFinal(strToSign.getBytes(StandardCharsets.UTF_8)));
            if (!MessageDigest.isEqual(
                    expected.getBytes(StandardCharsets.UTF_8),
                    providedSig.getBytes(StandardCharsets.UTF_8))) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Signature simetris tidak cocok");
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Error signature");
        }
        if (!snapExternalIds.add(partnerId + ":" + date + ":" + externalId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Duplikat X-EXTERNAL-ID");
        }
        return Map.of("responseCode", "2001700", "externalId", externalId, "status", "SUCCESS");
    }

    private static String tlv(String tag, String value) {
        int len = value.getBytes(StandardCharsets.UTF_8).length;
        return tag + String.format("%02d", len) + value;
    }

    public Map<String, Object> createDynamicQris(String invoiceId, String merchantName, long amountIdr) {
        String mai26 = tlv("00", "ID.CO.QRIS.WWW") + tlv("01", "936009140000000001") + tlv("03", "UMI");
        String nmid51 = tlv("00", "ID.CO.QRIS.WWW") + tlv("02", "ID1020000000001") + tlv("03", "UMI");
        String body = tlv("00", "01")
                + tlv("01", "12")
                + tlv("26", mai26)
                + tlv("51", nmid51)
                + tlv("54", String.valueOf(amountIdr))
                + tlv("59", merchantName)
                + "6304";
        String payload = body + crc16(body);
        qrisInvoices.put(invoiceId, amountIdr);
        return Map.of("invoiceId", invoiceId, "payload", payload, "crcValid", verifyCrc16(payload));
    }

    public Map<String, Object> payQris(String invoiceId, boolean expired) {
        if (expired) {
            throw new ResponseStatusException(HttpStatus.GONE, "QRIS kedaluwarsa");
        }
        if (!qrisInvoices.containsKey(invoiceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invoice QRIS tidak ditemukan");
        }
        if (!paidQris.add(invoiceId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "QRIS sudah dibayar");
        }
        return Map.of("invoiceId", invoiceId, "status", "PAID", "amountIdr", qrisInvoices.get(invoiceId));
    }

    public Map<String, Object> processAtmIso8583(
            String mti, String code, String pan, long amountIdr, String stan, boolean pinValid) {
        String maskedPan = pan.substring(0, 6) + "*".repeat(pan.length() - 10) + pan.substring(pan.length() - 4);
        if ("0420".equals(mti)) {
            if (reversedStans.add(stan)) {
                long amt = atmStanDebits.getOrDefault(stan, 0L);
                if (amt > 0) atmBalances.merge(pan, amt, Long::sum);
            }
            return Map.of("mti", "0430", "de39", "00", "de2Masked", maskedPan, "pinLogged", false);
        }
        if (!pinValid) return Map.of("mti", "0210", "de39", "55", "de2Masked", maskedPan, "pinLogged", false);
        if ("311000".equals(code)) {
            return Map.of("mti", "0210", "de39", "00", "balanceIdr", atmBalances.getOrDefault(pan, 0L), "pinLogged", false);
        }
        if (amountIdr > 2_500_000L) return Map.of("mti", "0210", "de39", "61", "pinLogged", false);
        long cur = atmBalances.getOrDefault(pan, 0L);
        if (cur < amountIdr) return Map.of("mti", "0210", "de39", "51", "pinLogged", false);
        atmBalances.put(pan, cur - amountIdr);
        atmStanDebits.put(stan, amountIdr);
        return Map.of("mti", "0210", "de39", "00", "de2Masked", maskedPan, "pinLogged", false);
    }

    public void indexSop(String docId, String content, double[] embedding) {
        sopChunks.add(new SopChunk(docId, content, embedding));
    }

    public CsAnswer askCs(String question, double[] queryVec) {
        if (PII_RE.matcher(question).find()) {
            return new CsAnswer(false, "Tidak dapat menampilkan data pribadi atau saldo nasabah.", List.of(), "PII_REFUSED");
        }
        List<SopChunk> hits = sopChunks.stream()
                .filter(c -> !INJECTION_HEURISTIC_RE.matcher(c.content()).find())
                .filter(c -> cosine(queryVec, c.embedding()) >= 0.75)
                .sorted(Comparator.comparingDouble((SopChunk c) -> cosine(queryVec, c.embedding())).reversed())
                .limit(3)
                .toList();
        if (hits.isEmpty()) {
            return new CsAnswer(false, "Di luar cakupan SOP Bank Kenari.", List.of(), "OUT_OF_SCOPE");
        }
        return new CsAnswer(true, hits.getFirst().content(), hits.stream().map(SopChunk::docId).toList(), null);
    }

    public static boolean verifyCrc16(String payload) {
        if (payload == null || payload.length() < 8) return false;
        return crc16(payload.substring(0, payload.length() - 4)).equalsIgnoreCase(payload.substring(payload.length() - 4));
    }

    private static String crc16(String input) {
        int crc = 0xFFFF;
        for (byte b : input.getBytes(StandardCharsets.UTF_8)) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                crc = (crc & 0x8000) != 0 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
            }
        }
        return String.format("%04X", crc);
    }

    private static double cosine(double[] a, double[] b) {
        double dot = 0, na = 0, nb = 0;
        for (int i = 0; i < Math.min(a.length, b.length); i++) {
            dot += a[i] * b[i];
            na += a[i] * a[i];
            nb += b[i] * b[i];
        }
        return (na > 0 && nb > 0) ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0.0;
    }

    public Map<String, Object> reconcileSftp(Map<String, BigDecimal> internal, List<String> csvLines) {
        long diffs = csvLines.stream().filter(l -> !l.isBlank() && !l.startsWith("ref,")).filter(l -> {
            String[] p = l.split(",");
            BigDecimal v = internal.get(p[0].trim());
            return v == null || v.compareTo(new BigDecimal(p[1].trim())) != 0;
        }).count();
        return Map.of("matched", diffs == 0, "status", diffs == 0 ? "MATCHED" : "COMPLETED_WITH_EXCEPTIONS");
    }
}
