package app.aryanzz.music;

/** Bounded retry of the same authorized media resource; no provider or recording substitution. */
final class VeloraStreamRetry {
    private VeloraStreamRetry() {}
    static long transportDelay(int attempt) {
        if (attempt < 1 || attempt > 4) return -1;
        return 1500L << (attempt - 1);
    }
    static long httpDelay(int status, int attempt) {
        return status == 408 || status == 429 || status == 500 || status == 502
                || status == 503 || status == 504 ? transportDelay(attempt) : -1;
    }
}
