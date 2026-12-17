public class SealedTransferOutcome {
    sealed interface Outcome permits Ok, Insufficient {}
    record Ok(String ref) implements Outcome {}
    record Insufficient(long shortage) implements Outcome {}

    static String format(Outcome o) {
        return switch (o) {
            case Ok ok -> "OK:" + ok.ref();
            case Insufficient ins -> "SHORT:" + ins.shortage();
        };
    }

    public static void main(String[] args) {
        assert "OK:R1".equals(format(new Ok("R1")));
        assert "SHORT:5000".equals(format(new Insufficient(5000)));
        System.out.println("LULUS SealedTransferOutcome");
    }
}
