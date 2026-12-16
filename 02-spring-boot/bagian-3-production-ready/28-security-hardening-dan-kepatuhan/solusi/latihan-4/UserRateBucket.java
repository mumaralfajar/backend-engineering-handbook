public final class UserRateBucket {
    private int tokens;
    private final int capacity;

    public UserRateBucket(int capacity) {
        this.capacity = capacity;
        this.tokens = capacity;
    }

    public boolean allowRequest() {
        if (tokens <= 0) {
            return false;
        }
        tokens--;
        return true;
    }

    public int retryAfterSeconds() {
        return tokens > 0 ? 0 : 60;
    }

    public static void main(String[] args) {
        UserRateBucket bucket = new UserRateBucket(2);
        assert bucket.allowRequest() && bucket.allowRequest();
        assert !bucket.allowRequest() && bucket.retryAfterSeconds() == 60;
        System.out.println("LULUS UserRateBucket");
    }
}
