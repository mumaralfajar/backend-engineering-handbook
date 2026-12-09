// File: solusi/latihan-1/src/test/java/com/example/belajar/latihan1/SqlRecorder.java
package com.example.belajar.latihan1;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.springframework.boot.hibernate.autoconfigure.HibernatePropertiesCustomizer;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

// Mencatat SQL yang disiapkan Hibernate; dipasang lewat @Import di test.
@TestConfiguration
public class SqlRecorder implements StatementInspector {

    private final List<String> statements = new CopyOnWriteArrayList<>();

    @Bean
    HibernatePropertiesCustomizer sqlRecorderCustomizer(SqlRecorder recorder) {
        return properties -> properties.put("hibernate.session_factory.statement_inspector", recorder);
    }

    @Override
    public String inspect(String sql) {
        statements.add(sql);
        return sql;
    }

    public void clear() {
        statements.clear();
    }

    public List<String> statements() {
        return List.copyOf(statements);
    }

    public int count() {
        return statements.size();
    }
}
