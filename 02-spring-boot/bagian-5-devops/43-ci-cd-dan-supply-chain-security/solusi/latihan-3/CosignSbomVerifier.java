public class CosignSbomVerifier {
    static boolean isTrustedImage(String imageRef, boolean hasSbom, boolean cosignVerified) {
        return imageRef.contains("@sha256:") && hasSbom && cosignVerified;
    }

    public static void main(String[] args) {
        assert isTrustedImage("ghcr.io/kenari/corebanking@sha256:9f86d", true, true);
        assert !isTrustedImage("ghcr.io/kenari/corebanking:latest", true, true);
        System.out.println("LULUS: CosignSbomVerifier");
    }
}
