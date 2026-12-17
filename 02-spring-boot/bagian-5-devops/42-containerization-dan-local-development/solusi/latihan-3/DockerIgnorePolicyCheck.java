import java.util.List;

public class DockerIgnorePolicyCheck {
    static boolean isClean(String dockerignore) {
        List<String> lines = dockerignore.lines().map(String::trim).toList();
        return lines.contains("target/") && lines.contains(".env") && lines.contains(".git/");
    }

    public static void main(String[] args) {
        assert isClean("target/\n.git/\n.env\n");
        assert !isClean("target/\n");
        System.out.println("LULUS: DockerIgnorePolicyCheck");
    }
}
