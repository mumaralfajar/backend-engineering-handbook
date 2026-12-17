import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class SoapBalanceAclAdapter {
    static String toResponse(String requestXml, long balanceIdr) {
        Matcher m = Pattern.compile("<AccountNumber>([^<]+)</AccountNumber>").matcher(requestXml);
        String acc = m.find() ? m.group(1) : "UNKNOWN";
        return "<BalanceInquiryResponse><AccountNumber>" + acc + "</AccountNumber><Balance>"
                + balanceIdr + "</Balance></BalanceInquiryResponse>";
    }

    public static void main(String[] args) {
        String res = toResponse("<Envelope><AccountNumber>1001001</AccountNumber></Envelope>", 5_000_000L);
        assert res.contains("<AccountNumber>1001001</AccountNumber>");
        assert res.contains("<Balance>5000000</Balance>");
        System.out.println("LULUS SoapBalanceAclAdapter");
    }
}
