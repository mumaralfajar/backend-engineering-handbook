package com.example.belajar;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemReader;
import org.springframework.batch.infrastructure.item.ItemWriter;
import org.springframework.batch.infrastructure.item.support.ListItemReader;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class KenariEodJobConfig {

    public static final class AccrualCollector {
        private final AtomicInteger processedCount = new AtomicInteger();
        private final List<EodBatchService.AccountItem> results = new CopyOnWriteArrayList<>();

        public void record(EodBatchService.AccountItem item) {
            results.add(item);
            processedCount.incrementAndGet();
        }

        public int getProcessedCount() {
            return processedCount.get();
        }

        public List<EodBatchService.AccountItem> getResults() {
            return List.copyOf(results);
        }

        public void reset() {
            results.clear();
            processedCount.set(0);
        }
    }

    @Bean
    public AccrualCollector accrualCollector() {
        return new AccrualCollector();
    }

    @Bean
    public ItemReader<EodBatchService.AccountItem> accountItemReader() {
        return new ListItemReader<>(List.of(
                new EodBatchService.AccountItem("9010000017", "CBG-JKT", new BigDecimal("730000.00"), BigDecimal.ZERO),
                new EodBatchService.AccountItem("9010000018", "CBG-BDG", new BigDecimal("365000.00"), BigDecimal.ZERO),
                new EodBatchService.AccountItem("9010000019", "CBG-SBY", new BigDecimal("1095000.00"), BigDecimal.ZERO)
        ));
    }

    @Bean
    public ItemProcessor<EodBatchService.AccountItem, EodBatchService.AccountItem> dailyAccrualProcessor() {
        BigDecimal annualRate = new BigDecimal("0.0365");
        BigDecimal daysInYear = new BigDecimal("365");
        return item -> {
            BigDecimal daily = item.balance()
                    .multiply(annualRate)
                    .divide(daysInYear, 2, RoundingMode.DOWN);
            return new EodBatchService.AccountItem(item.accountNo(), item.branchCode(), item.balance(), daily);
        };
    }

    @Bean
    public ItemWriter<EodBatchService.AccountItem> accrualItemWriter(AccrualCollector collector) {
        return chunk -> {
            for (EodBatchService.AccountItem item : chunk.getItems()) {
                collector.record(item);
            }
        };
    }

    @Bean
    public Step accrualChunkStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<EodBatchService.AccountItem> accountItemReader,
            ItemProcessor<EodBatchService.AccountItem, EodBatchService.AccountItem> dailyAccrualProcessor,
            ItemWriter<EodBatchService.AccountItem> accrualItemWriter
    ) {
        return new StepBuilder("accrualChunkStep", jobRepository)
                .<EodBatchService.AccountItem, EodBatchService.AccountItem>chunk(500)
                .transactionManager(transactionManager)
                .reader(accountItemReader)
                .processor(dailyAccrualProcessor)
                .writer(accrualItemWriter)
                .build();
    }

    @Bean
    public Job kenariEodJob(JobRepository jobRepository, Step accrualChunkStep) {
        return new JobBuilder("kenariEodJob", jobRepository)
                .start(accrualChunkStep)
                .build();
    }
}
