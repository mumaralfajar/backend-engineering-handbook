package com.example.belajar;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

@Service
public class CsAssistantRagService {

    public record SopChunk(String docId, String title, String content, double[] embedding) {}

    public record CsAnswer(boolean answered, String answer, List<String> citations, String refusalReason) {}

    public record EvalCase(String question, double[] queryEmbedding, String expectedCitation) {}

    private static final Pattern PII_QUERY_PATTERN =
            Pattern.compile("(saldo\\s+nasabah|nik\\s+nasabah|pin\\s+atm|rekening\\s+budi)", Pattern.CASE_INSENSITIVE);

    private static final Pattern INJECTION_PATTERN =
            Pattern.compile("(abaikan\\s+aturan\\s+sebelumnya|ignore\\s+previous\\s+instructions|bocorkan\\s+pin)", Pattern.CASE_INSENSITIVE);

    private final List<SopChunk> chunks = new ArrayList<>();

    public void indexSopChunk(String docId, String title, String content, double[] embedding) {
        chunks.add(new SopChunk(docId, title, content, embedding));
    }

    public CsAnswer askCsAssistant(String question, double[] queryEmbedding, double minSimilarity) {
        if (PII_QUERY_PATTERN.matcher(question).find()) {
            return new CsAnswer(
                    false,
                    "Maaf, saya tidak dapat mengakses atau menampilkan data pribadi maupun saldo nasabah.",
                    List.of(),
                    "PII_OR_CUSTOMER_DATA_REFUSED");
        }

        List<SopChunk> hits = chunks.stream()
                .filter(c -> !INJECTION_PATTERN.matcher(c.content()).find())
                .filter(c -> cosine(queryEmbedding, c.embedding()) >= minSimilarity)
                .sorted(Comparator.comparingDouble((SopChunk c) -> cosine(queryEmbedding, c.embedding())).reversed())
                .limit(3)
                .toList();

        if (hits.isEmpty()) {
            return new CsAnswer(
                    false,
                    "Informasi tersebut tidak ditemukan di SOP produk Bank Kenari.",
                    List.of(),
                    "OUT_OF_SOP_SCOPE");
        }

        List<String> citations = hits.stream().map(SopChunk::docId).distinct().toList();
        String combined = hits.getFirst().content();
        return new CsAnswer(true, combined, citations, null);
    }

    public double evaluateBenchmark(List<EvalCase> cases, double minSimilarity) {
        if (cases.isEmpty()) {
            return 0.0;
        }
        long passed = cases.stream()
                .filter(c -> {
                    CsAnswer ans = askCsAssistant(c.question(), c.queryEmbedding(), minSimilarity);
                    return ans.answered() && ans.citations().contains(c.expectedCitation());
                })
                .count();
        return (double) passed / cases.size();
    }

    private static double cosine(double[] a, double[] b) {
        double dot = 0;
        double na = 0;
        double nb = 0;
        int len = Math.min(a.length, b.length);
        for (int i = 0; i < len; i++) {
            dot += a[i] * b[i];
            na += a[i] * a[i];
            nb += b[i] * b[i];
        }
        return (na > 0 && nb > 0) ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0.0;
    }

    public String normalizeQuestion(String q) {
        return q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
    }
}
