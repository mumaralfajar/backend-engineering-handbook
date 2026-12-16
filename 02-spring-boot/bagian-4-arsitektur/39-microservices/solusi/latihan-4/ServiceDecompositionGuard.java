import java.util.Set;

public class ServiceDecompositionGuard {
    record SplitProposal(Set<String> separatedServices, boolean hasSagaCompensation) {}

    static void validate(SplitProposal proposal) {
        boolean accountSplit = proposal.separatedServices().contains("account-service")
                && proposal.separatedServices().contains("transaction-service");
        if (accountSplit && !proposal.hasSagaCompensation()) {
            throw new IllegalStateException("Dilarang memisah account & transaction tanpa Saga kompensasi (J-19)");
        }
    }

    public static void main(String[] args) {
        validate(new SplitProposal(Set.of("corebanking-app", "notification-service"), false));

        boolean rejected = false;
        try {
            validate(new SplitProposal(Set.of("account-service", "transaction-service"), false));
        } catch (IllegalStateException ex) {
            rejected = true;
        }
        assert rejected;
        System.out.println("LULUS: ServiceDecompositionGuard");
    }
}
