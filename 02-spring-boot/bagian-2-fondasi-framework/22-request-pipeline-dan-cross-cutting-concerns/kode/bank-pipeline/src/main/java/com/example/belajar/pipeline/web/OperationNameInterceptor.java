package com.example.belajar.pipeline.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.ModelAndView;

public class OperationNameInterceptor implements HandlerInterceptor {

    public static final String MDC_KEY = "operation";
    private static final Logger log = LoggerFactory.getLogger(OperationNameInterceptor.class);

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        // Berbeda dengan filter, interceptor tahu method controller mana yang akan dipanggil.
        if (handler instanceof HandlerMethod method) {
            OperationName operation = method.getMethodAnnotation(OperationName.class);
            if (operation != null) {
                MDC.put(MDC_KEY, operation.value());
            }
        }
        log.debug("pipeline: interceptor preHandle");
        return true;
    }

    @Override
    public void postHandle(HttpServletRequest request, HttpServletResponse response, Object handler,
            ModelAndView modelAndView) {
        log.debug("pipeline: interceptor postHandle");
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler,
            Exception ex) {
        log.debug("pipeline: interceptor afterCompletion");
        MDC.remove(MDC_KEY);
    }
}
