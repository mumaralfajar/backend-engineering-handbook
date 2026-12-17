public class LayeredDockerfileAuditor {
    static boolean isCompliant(String dockerfile) {
        return dockerfile.contains("AS builder")
                && dockerfile.contains("AS runner")
                && dockerfile.contains("-Djarmode=tools")
                && dockerfile.contains("USER appuser");
    }

    public static void main(String[] args) {
        String ok = """
                FROM eclipse-temurin:25-jdk-alpine AS builder
                RUN java -Djarmode=tools -jar app.jar extract --layers
                FROM eclipse-temurin:25-jre-alpine AS runner
                USER appuser
                """;
        assert isCompliant(ok);
        assert !isCompliant("FROM eclipse-temurin:25-jdk\nCMD [\"java\",\"-jar\",\"app.jar\"]");
        System.out.println("LULUS: LayeredDockerfileAuditor");
    }
}
