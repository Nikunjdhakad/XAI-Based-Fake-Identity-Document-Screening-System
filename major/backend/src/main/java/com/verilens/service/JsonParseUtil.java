package com.verilens.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * JSON parsing utility for ReportService.
 * Isolated in a separate class to avoid compiler parsing issues.
 */
public class JsonParseUtil {

    public static List<String> parseStringArray(String json, ObjectMapper mapper) {
        if (json == null || json.isEmpty()) return new ArrayList<>();
        try {
            List<?> list = mapper.readValue(json, List.class);
            List<String> result = new ArrayList<>();
            for (Object item : list) {
                result.add(item != null ? item.toString() : "");
            }
            return result;
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    public static Map<String, Object> parseObject(String json, ObjectMapper mapper) {
        if (json == null || json.isEmpty()) return new LinkedHashMap<>();
        try {
            Map<?, ?> map = mapper.readValue(json, Map.class);
            Map<String, Object> result = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : map.entrySet()) {
                result.put(String.valueOf(entry.getKey()), entry.getValue());
            }
            return result;
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }

    public static List<Object> parseArray(String json, ObjectMapper mapper) {
        if (json == null || json.isEmpty()) return new ArrayList<>();
        try {
            List<?> list = mapper.readValue(json, List.class);
            return new ArrayList<>(list);
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }
}
