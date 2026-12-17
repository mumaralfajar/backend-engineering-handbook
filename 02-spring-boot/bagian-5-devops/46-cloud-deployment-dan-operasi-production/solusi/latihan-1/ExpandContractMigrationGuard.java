public class ExpandContractMigrationGuard {
    static boolean isSafeExpandSql(String sql) {
        return !sql.matches("(?is).*\\b(DROP\\s+COLUMN|RENAME\\s+COLUMN)\\b.*");
    }

    public static void main(String[] args) {
        assert isSafeExpandSql("ALTER TABLE customers ADD COLUMN first_name VARCHAR(100);");
        assert !isSafeExpandSql("ALTER TABLE customers DROP COLUMN full_name;");
        System.out.println("LULUS: ExpandContractMigrationGuard");
    }
}
