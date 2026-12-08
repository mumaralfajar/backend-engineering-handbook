package com.example.belajar.pipeline;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.AppenderBase;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.LoggerFactory;

/** Appender penangkap log aplikasi untuk test. */
final class LogCapture extends AppenderBase<ILoggingEvent> implements AutoCloseable {

    private final List<ILoggingEvent> events = new CopyOnWriteArrayList<>();
    private final Logger logger;

    private LogCapture(String loggerName) {
        this.logger = (Logger) LoggerFactory.getLogger(loggerName);
    }

    static LogCapture attach() {
        return attachTo("com.example.belajar.pipeline");
    }

    /** Menangkap log dari semua logger, termasuk milik framework dan Tomcat. */
    static LogCapture attachRoot() {
        return attachTo(org.slf4j.Logger.ROOT_LOGGER_NAME);
    }

    private static LogCapture attachTo(String loggerName) {
        LogCapture capture = new LogCapture(loggerName);
        capture.setContext(capture.logger.getLoggerContext());
        capture.start();
        capture.logger.addAppender(capture);
        return capture;
    }

    @Override
    protected void append(ILoggingEvent event) {
        // MDC dibaca malas; salin sekarang, selagi masih di thread penulis log.
        event.prepareForDeferredProcessing();
        events.add(event);
    }

    List<ILoggingEvent> events() {
        return events;
    }

    List<String> pipelineSteps() {
        return events.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .filter(message -> message.startsWith("pipeline: "))
                .map(message -> message.substring("pipeline: ".length()))
                .toList();
    }

    List<ILoggingEvent> withMessage(String message) {
        return events.stream().filter(e -> e.getFormattedMessage().equals(message)).toList();
    }

    static String keyValue(ILoggingEvent event, String key) {
        return event.getKeyValuePairs().stream()
                .filter(pair -> pair.key.equals(key))
                .map(pair -> String.valueOf(pair.value))
                .findFirst()
                .orElse(null);
    }

    @Override
    public void close() {
        logger.detachAppender(this);
        stop();
    }
}
