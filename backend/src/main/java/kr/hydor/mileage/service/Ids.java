package kr.hydor.mileage.service;

import java.security.SecureRandom;

public final class Ids {
    private static final SecureRandom R = new SecureRandom();
    private static final String A = "abcdefghijklmnopqrstuvwxyz0123456789";
    private Ids() {}
    public static String next(String prefix) {
        StringBuilder b = new StringBuilder(prefix).append('_');
        for (int i = 0; i < 7; i++) b.append(A.charAt(R.nextInt(A.length())));
        return b.toString();
    }
    public static String secret() {
        byte[] x = new byte[16]; R.nextBytes(x);
        StringBuilder b = new StringBuilder();
        for (byte v : x) b.append(String.format("%02x", v));
        return b.toString();
    }
}
