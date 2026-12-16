public final class AccountPartitionRouter {
    public static int partitionFor(String accountNumber, int partitionCount) {
        return Math.floorMod(accountNumber.hashCode(), partitionCount);
    }

    public static void main(String[] args) {
        int p1 = partitionFor("9010000017", 6);
        int p2 = partitionFor("9010000017", 6);
        assert p1 == p2 && p1 >= 0 && p1 < 6 : "Key rekening sama harus masuk ke partisi yang sama";
        System.out.println("LULUS AccountPartitionRouter");
    }
}
