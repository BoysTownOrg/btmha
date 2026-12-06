// wasm/main.c - Lightweight modular Emscripten entry points for BTMHA Web App
//
// Runs the full BTMHA C engine (all 8 CHAPRO plugins, chains, banks, mixers,
// expression evaluator, variable export, and standalone firmware export) with
// zero SDL2 and zero Asyncify overhead.

#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sigpro.h>
#include "btmha.h"
#include "version.h"

extern void mha_init(char quiet);
extern void mha_cleanup(void);
extern void parse_line(char *line, char quiet);
extern const float *mha_get_input_buf(int *n, double *sr);
extern const float *mha_get_output_buf(int *n, int *noch, double *sr);
extern char *plugin_version(void);
extern double calc_fwsnr(float *clean, float *processed, int n, double sr);

static int g_initialized = 0;
static char g_version_buf[256] = {0};

static void
ensure_init(void)
{
    if (!g_initialized) {
        mha_init(1);
        g_initialized = 1;
    }
}

void
wasm_init(void)
{
    ensure_init();
}

void
wasm_reset(void)
{
    ensure_init();
    char cmd[] = "reset";
    parse_line(cmd, 1);
    fflush(stdout);
}

const char *
wasm_version(void)
{
    snprintf(g_version_buf, sizeof(g_version_buf), "%s | %s | %s",
             VER, plugin_version(), sp_version());
    return g_version_buf;
}

// Execute a single command or multi-line BTMHA script via parse_line()
int
wasm_exec(const char *script)
{
    char *copy, *p, *nl;

    ensure_init();
    if (!script) {
        return -1;
    }
    copy = strdup(script);
    if (!copy) {
        return -2;
    }
    p = copy;
    while (*p) {
        nl = strchr(p, '\n');
        if (nl) {
            *nl = '\0';
        }
        size_t len = strlen(p);
        if (len > 0 && p[len - 1] == '\r') {
            p[len - 1] = '\0';
        }
        if (*p) {
            parse_line(p, 0);
        }
        if (!nl) {
            break;
        }
        p = nl + 1;
    }
    free(copy);
    fflush(stdout);
    return 0;
}

static int
write_wav_16_memfs(const char *path, const float *samples, int n, double sr)
{
    FILE *fp = fopen(path, "wb");
    if (!fp) return -1;

    uint32_t sample_rate = (uint32_t)(sr + 0.5);
    uint32_t data_bytes = (uint32_t)n * 2U;
    uint32_t riff_size = 36U + data_bytes;
    uint32_t fmt_size = 16U;
    uint16_t audio_fmt = 1U;
    uint16_t num_ch = 1U;
    uint32_t byte_rate = sample_rate * 2U;
    uint16_t block_align = 2U;
    uint16_t bits_per_sample = 16U;

    fwrite("RIFF", 1, 4, fp);
    fwrite(&riff_size, 4, 1, fp);
    fwrite("WAVE", 1, 4, fp);
    fwrite("fmt ", 1, 4, fp);
    fwrite(&fmt_size, 4, 1, fp);
    fwrite(&audio_fmt, 2, 1, fp);
    fwrite(&num_ch, 2, 1, fp);
    fwrite(&sample_rate, 4, 1, fp);
    fwrite(&byte_rate, 4, 1, fp);
    fwrite(&block_align, 2, 1, fp);
    fwrite(&bits_per_sample, 2, 1, fp);
    fwrite("data", 1, 4, fp);
    fwrite(&data_bytes, 4, 1, fp);

    int16_t *pcm = (int16_t *)malloc((size_t)n * sizeof(int16_t));
    if (!pcm) {
        fclose(fp);
        return -2;
    }
    for (int i = 0; i < n; i++) {
        float s = samples[i];
        if (s > 1.0f) s = 1.0f;
        if (s < -1.0f) s = -1.0f;
        pcm[i] = (int16_t)(s < 0.0f ? (s * 32768.0f - 0.5f) : (s * 32767.0f + 0.5f));
    }
    fwrite(pcm, sizeof(int16_t), (size_t)n, fp);
    free(pcm);
    fclose(fp);
    return 0;
}

static double
calc_rms(const float *x, int n)
{
    double sum = 0.0;
    if (!x || n <= 0) return 0.0;
    for (int i = 0; i < n; i++) {
        double v = x[i];
        sum += v * v;
    }
    return sqrt(sum / (double)n);
}

/*
 * Process a 1-D mono float32 waveform through any BTMHA script/configuration.
 * Preserves true relative insertion gain in normalized float units (even when
 * BTMHA internally calibrates audio to Pascals via spl_ref / rms_lev).
 *
 * Returns the number of processed output samples (> 0) on success, or <= 0 on error.
 */
int
wasm_process_buffer(
    const float *in,
    float *out,
    int n,
    double sr,
    const char *script
) {
    char line[128];
    const float *iwav = NULL;
    const float *owav = NULL;
    int n_in = 0, n_out = 0, noch = 1;
    double sr_out = sr;
    double rms_raw, rms_cal, scale;

    ensure_init();
    if (!in || !out || n <= 0 || sr <= 1000.0 || !script) {
        return -1;
    }

    if (write_wav_16_memfs("/_btmha_in.wav", in, n, sr) != 0) {
        return -2;
    }

    wasm_reset();

    snprintf(line, sizeof(line), "srate = %.0f", sr);
    parse_line(line, 1);
    strcpy(line, "input = /_btmha_in.wav");
    parse_line(line, 1);
    strcpy(line, "output = /_btmha_out.wav");
    parse_line(line, 1);

    wasm_exec(script);

    // Ensure input/output remain bound to our memory buffers if script didn't override them
    strcpy(line, "start");
    parse_line(line, 0);
    fflush(stdout);

    iwav = mha_get_input_buf(&n_in, NULL);
    owav = mha_get_output_buf(&n_out, &noch, &sr_out);
    if (!owav || n_out <= 0) {
        return -3;
    }

    rms_raw = calc_rms(in, n);
    rms_cal = (iwav && n_in > 0) ? calc_rms(iwav, n_in < n ? n_in : n) : rms_raw;
    scale = (rms_raw > 1e-12 && rms_cal > 1e-12) ? (rms_raw / rms_cal) : 1.0;

    int count = (n_out < n) ? n_out : n;
    for (int i = 0; i < count; i++) {
        out[i] = (float)((double)owav[i] * scale);
    }
    for (int i = count; i < n; i++) {
        out[i] = 0.0f;
    }
    return count;
}

/*
 * Delay-aligned frequency-weighted SNR (fwSNR in dB) using lag search up to +/-25 ms
 * so filterbank group delay does not artificially penalize speech quality.
 */
double
wasm_calc_fwsnr(const float *clean, const float *proc, int n, double sr)
{
    int max_lag, best_lag = 0;
    double best_corr = -1e30;

    if (!clean || !proc || n < 64 || sr <= 0.0) {
        return 0.0;
    }
    max_lag = (int)(sr * 0.025);
    if (max_lag > n / 4) max_lag = n / 4;

    int step = (n > 16000) ? 4 : 1;
    for (int lag = -max_lag; lag <= max_lag; lag++) {
        int i0 = (lag < 0) ? -lag : 0;
        int i1 = (lag > 0) ? (n - lag) : n;
        double corr = 0.0;
        for (int i = i0; i < i1; i += step) {
            corr += (double)clean[i] * (double)proc[i + lag];
        }
        if (corr > best_corr) {
            best_corr = corr;
            best_lag = lag;
        }
    }

    int start_c = (best_lag < 0) ? -best_lag : 0;
    int start_p = (best_lag > 0) ? best_lag : 0;
    int len = n - abs(best_lag);
    if (len < 64) return 0.0;

    float *c_al = (float *)malloc((size_t)len * sizeof(float));
    float *p_al = (float *)malloc((size_t)len * sizeof(float));
    if (!c_al || !p_al) {
        free(c_al);
        free(p_al);
        return 0.0;
    }
    double rms_c = calc_rms(clean + start_c, len);
    double rms_p = calc_rms(proc + start_p, len);
    double gain_norm = (rms_p > 1e-12 && rms_c > 1e-12) ? (rms_c / rms_p) : 1.0;
    for (int i = 0; i < len; i++) {
        c_al[i] = clean[start_c + i];
        p_al[i] = (float)(proc[start_p + i] * gain_norm);
    }

    double fwsnr = calc_fwsnr(c_al, p_al, len, sr);
    free(c_al);
    free(p_al);
    return fwsnr;
}

int
wasm_get_last_io_len(void)
{
    int n = 0;
    const float *owav = mha_get_output_buf(&n, NULL, NULL);
    return (owav && n > 0) ? n : 0;
}

double
wasm_get_last_io_sr(void)
{
    double sr = 24000.0;
    mha_get_output_buf(NULL, NULL, &sr);
    return sr;
}

/*
 * Copy the most recent BTMHA input/output buffers (from a CLI `start` run)
 * normalized to a safe reference RMS (0.08 if calibrated to small Pascal units)
 * while preserving the exact relative insertion gain between input and output.
 */
int
wasm_copy_last_io(float *in_out, float *proc_out, int max_n)
{
    int n_in = 0, n_out = 0;
    const float *iwav = mha_get_input_buf(&n_in, NULL);
    const float *owav = mha_get_output_buf(&n_out, NULL, NULL);
    if (!iwav || !owav || n_in <= 0 || n_out <= 0 || max_n <= 0) {
        return -1;
    }
    int n = n_out < n_in ? n_out : n_in;
    if (n > max_n) n = max_n;

    double rms_in = calc_rms(iwav, n);
    double scale = 1.0;
    if (rms_in > 1e-12 && rms_in < 0.02) {
        // Restore Pascal-calibrated speech (~0.002) back to nominal audio range (~0.08 RMS)
        scale = 0.08 / rms_in;
    }
    for (int i = 0; i < n; i++) {
        if (in_out) in_out[i] = (float)((double)iwav[i] * scale);
        if (proc_out) proc_out[i] = (float)((double)owav[i] * scale);
    }
    return n;
}
