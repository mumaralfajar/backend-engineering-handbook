import java.util.List;

public class ModulithPackageRule {
    record Dependency(String callerPackage, String targetPackage) {
    }

    static boolean isAllowed(Dependency dep) {
        String callerRoot = rootModule(dep.callerPackage());
        String targetRoot = rootModule(dep.targetPackage());
        if (callerRoot.equals(targetRoot)) {
            return true;
        }
        return !dep.targetPackage().contains(".internal");
    }

    private static String rootModule(String pkg) {
        String prefix = "com.kenari.";
        String rest = pkg.startsWith(prefix) ? pkg.substring(prefix.length()) : pkg;
        int dot = rest.indexOf('.');
        return dot == -1 ? rest : rest.substring(0, dot);
    }

    public static void main(String[] args) {
        List<Dependency> deps = List.of(
                new Dependency("com.kenari.transaction", "com.kenari.account.AccountPublicApi"),
                new Dependency("com.kenari.account", "com.kenari.account.internal.AccountEntity")
        );
        assert deps.stream().allMatch(ModulithPackageRule::isAllowed);
        assert !isAllowed(new Dependency("com.kenari.transaction", "com.kenari.account.internal.AccountEntity"));
        System.out.println("LULUS: ModulithPackageRule");
    }
}
