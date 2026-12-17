import java.util.Map;

public class CoroutineVsVirtualThreadMap {
    public static void main(String[] args) {
        var mapping = Map.of(
                "suspend", "VirtualThread",
                "Flow", "ReactorFlux",
                "coroutineScope", "StructuredTaskScope");
        assert "VirtualThread".equals(mapping.get("suspend"));
        assert "StructuredTaskScope".equals(mapping.get("coroutineScope"));
        System.out.println("LULUS CoroutineVsVirtualThreadMap");
    }
}
