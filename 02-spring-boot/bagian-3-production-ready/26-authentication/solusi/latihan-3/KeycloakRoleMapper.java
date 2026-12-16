import java.util.List;
import java.util.Map;

public final class KeycloakRoleMapper {
    public static List<String> mapRoles(Map<String, Object> claims) {
        Object raw = claims.get("roles");
        if (raw instanceof List<?> list) {
            return list.stream().map(Object::toString).map(r -> "ROLE_" + r.toUpperCase()).toList();
        }
        return List.of();
    }

    public static void main(String[] args) {
        List<String> authorities = mapRoles(Map.of("sub", "u1", "roles", List.of("teller", "supervisor")));
        assert authorities.equals(List.of("ROLE_TELLER", "ROLE_SUPERVISOR"));
        System.out.println("LULUS KeycloakRoleMapper");
    }
}
