import java.util.Map;
import java.util.Set;

public final class RoleAccessMatrix {
    private static final Map<String, Set<String>> PERMISSIONS = Map.of(
            "TELLER", Set.of("TX_SUBMIT", "ACCOUNT_READ"),
            "CS", Set.of("CUSTOMER_ONBOARD", "ACCOUNT_READ"),
            "SUPERVISOR", Set.of("TX_SUBMIT", "TX_APPROVE", "ACCOUNT_READ"),
            "BACK_OFFICE", Set.of("PRODUCT_WRITE", "HOLIDAY_WRITE", "ACCOUNT_READ")
    );

    public static boolean isAllowed(String role, String permission) {
        return PERMISSIONS.getOrDefault(role, Set.of()).contains(permission);
    }

    public static void main(String[] args) {
        assert !isAllowed("TELLER", "PRODUCT_WRITE") : "TELLER tidak boleh ubah produk";
        assert isAllowed("BACK_OFFICE", "PRODUCT_WRITE") : "BACK_OFFICE boleh ubah produk";
        assert isAllowed("SUPERVISOR", "TX_APPROVE") : "SUPERVISOR boleh approve";
        assert !isAllowed("GUEST", "ACCOUNT_READ") : "Role tidak dikenal harus fail closed";
        System.out.println("LULUS RoleAccessMatrix");
    }
}
