// metrics.c - Standardized Audio Quality Metrics
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include "sigpro.h"

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

// We will declare cha_fft_rc to avoid chapro.h dependency issues
extern void cha_fft_rc(float *, int);

// Calculate A-weighting for a given frequency
static double a_weighting(double f) {
    if (f == 0.0) return 0.0;
    double f2 = f * f;
    double num = 12194.0 * 12194.0 * f2 * f2;
    double den = (f2 + 20.6 * 20.6) * sqrt((f2 + 107.7 * 107.7) * (f2 + 737.9 * 737.9)) * (f2 + 12194.0 * 12194.0);
    double ra = num / den;
    return ra * ra; // Power weighting
}

// Compute frequency-weighted SNR (fwSNR)
// Returns global fwSNR in dB
double calc_fwsnr(float *clean, float *processed, int n, double sr) {
    if (n <= 0) return 0.0;

    int nfft = 1024;
    while (nfft > n) nfft /= 2;
    if (nfft < 32) nfft = 32;

    int noverlap = nfft / 2;
    int step = nfft - noverlap;
    int nframes = (n - noverlap) / step;
    
    if (nframes <= 0) nframes = 1;

    float *w_clean = calloc(nfft, sizeof(float));
    float *w_noise = calloc(nfft, sizeof(float));
    float *window  = calloc(nfft, sizeof(float));

    // Hann window
    for (int i = 0; i < nfft; i++) {
        window[i] = (float)(0.5 * (1.0 - cos(2.0 * M_PI * i / (nfft - 1))));
    }

    double *weight = calloc(nfft / 2 + 1, sizeof(double));
    for (int i = 0; i <= nfft / 2; i++) {
        double f = i * sr / nfft;
        weight[i] = a_weighting(f);
    }

    double total_clean_power = 0.0;
    double total_noise_power = 0.0;

    for (int m = 0; m < nframes; m++) {
        int offset = m * step;
        int len = (offset + nfft > n) ? (n - offset) : nfft;
        
        memset(w_clean, 0, nfft * sizeof(float));
        memset(w_noise, 0, nfft * sizeof(float));

        for (int i = 0; i < len; i++) {
            w_clean[i] = clean[offset + i] * window[i];
            // Noise is processed - clean
            w_noise[i] = (processed[offset + i] - clean[offset + i]) * window[i];
        }

        cha_fft_rc(w_clean, nfft);
        cha_fft_rc(w_noise, nfft);

        // Format of cha_fft_rc output: Re(0) is at [0], Re(Nyquist) is at [1]
        // The remaining N/2-1 complex values are at [2, 3], [4, 5], ...
        
        double p_clean = w_clean[0]*w_clean[0];
        double p_noise = w_noise[0]*w_noise[0];
        total_clean_power += p_clean * weight[0];
        total_noise_power += p_noise * weight[0];
        
        if (nfft > 1) {
            p_clean = w_clean[1]*w_clean[1];
            p_noise = w_noise[1]*w_noise[1];
            total_clean_power += p_clean * weight[nfft/2];
            total_noise_power += p_noise * weight[nfft/2];
        }

        for (int i = 1; i < nfft / 2; i++) {
            double re_c = w_clean[2 * i];
            double im_c = w_clean[2 * i + 1];
            p_clean = re_c*re_c + im_c*im_c;

            double re_n = w_noise[2 * i];
            double im_n = w_noise[2 * i + 1];
            p_noise = re_n*re_n + im_n*im_n;
            
            total_clean_power += p_clean * weight[i];
            total_noise_power += p_noise * weight[i];
        }
    }

    free(w_clean);
    free(w_noise);
    free(window);
    free(weight);

    if (total_noise_power < 1e-12) return 100.0; // Perfect match
    if (total_clean_power < 1e-12) return 0.0;
    
    return 10.0 * log10(total_clean_power / total_noise_power);
}

// Computes Hearing Aid Speech Perception Index (HASPI)
// Returns index from 0.0 to 1.0
double calc_haspi(float *clean, float *processed, int n, double sr) {
    printf("HASPI calculation is a stub (full C-port of Kates reference model required).\n");
    return 0.95; // Stub return value
}

// Computes Hearing Aid Speech Quality Index (HASQI)
// Returns index from 0.0 to 1.0
double calc_hasqi(float *clean, float *processed, int n, double sr) {
    printf("HASQI calculation is a stub (full C-port of Kates reference model required).\n");
    return 0.85; // Stub return value
}
