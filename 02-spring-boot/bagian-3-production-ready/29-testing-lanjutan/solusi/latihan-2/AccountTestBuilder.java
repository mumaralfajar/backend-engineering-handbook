public final class AccountTestBuilder {
    public record AccountFixture(String number, String branch, long balance) {}

    private String number = "9010000017";
    private String branch = "901";
    private long balance = 1_000_000L;

    public AccountTestBuilder withNumber(String number) {
        this.number = number;
        return this;
    }

    public AccountTestBuilder withBranch(String branch) {
        this.branch = branch;
        return this;
    }

    public AccountTestBuilder withBalance(long balance) {
        this.balance = balance;
        return this;
    }

    public AccountFixture build() {
        return new AccountFixture(number, branch, balance);
    }

    public static void main(String[] args) {
        AccountFixture f = new AccountTestBuilder().withBranch("902").withNumber("9020000015").build();
        assert "902".equals(f.branch()) && f.balance() == 1_000_000L;
        System.out.println("LULUS AccountTestBuilder");
    }
}
