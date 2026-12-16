public class StompTopicAclGuard {
    record Principal(String role, String branchCode) {}

    static boolean canSubscribe(Principal user, String destinationTopic) {
        if (!"SUPERVISOR".equals(user.role()) && !"AUDITOR".equals(user.role())) {
            return false;
        }
        if ("AUDITOR".equals(user.role())) {
            return destinationTopic.startsWith("/topic/approvals/");
        }
        return destinationTopic.equals("/topic/approvals/" + user.branchCode());
    }

    public static void main(String[] args) {
        Principal spvJkt = new Principal("SUPERVISOR", "901");
        Principal tellerJkt = new Principal("TELLER", "901");
        assert canSubscribe(spvJkt, "/topic/approvals/901");
        assert !canSubscribe(spvJkt, "/topic/approvals/902");
        assert !canSubscribe(tellerJkt, "/topic/approvals/901");
        System.out.println("LULUS: StompTopicAclGuard");
    }
}
