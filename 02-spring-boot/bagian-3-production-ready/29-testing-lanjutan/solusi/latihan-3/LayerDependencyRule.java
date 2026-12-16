import java.lang.reflect.Field;

public final class LayerDependencyRule {
    static final class SampleRepository {}
    static final class SampleService {
        SampleRepository repo;
    }
    static final class SampleController {
        SampleService service;
    }

    public static void assertNoDirectRepository(Class<?> controllerClass, Class<?> repoClass) {
        for (Field f : controllerClass.getDeclaredFields()) {
            if (f.getType().equals(repoClass)) {
                throw new AssertionError("Controller tidak boleh langsung bergantung pada repository");
            }
        }
    }

    public static void main(String[] args) {
        assertNoDirectRepository(SampleController.class, SampleRepository.class);
        System.out.println("LULUS LayerDependencyRule");
    }
}
