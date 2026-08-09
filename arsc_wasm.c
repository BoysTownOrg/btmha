#include <stdint.h>
#include <string.h>
#include <stdio.h>
#include <SDL2/SDL.h>
#include <emscripten.h>

static SDL_AudioDeviceID audio_dev = 0;
static int num_channels = 2;
static double sample_rate = 24000;

static void **out_ptrs = NULL;
static int32_t *out_siz = NULL;
static int num_segs = 0;
static int num_swp = 0;

static volatile int segments_played = 0;
static int current_segment = 0;
static int current_sample_in_seg = 0;
static int is_playing = 0;

static void audio_callback(void *userdata, Uint8 *stream, int len) {
    float *out = (float *)stream;
    int frames = len / (sizeof(float) * num_channels);
    static int logged = 0;
    if (logged < 10) {
        EM_ASM({
            console.log("audio_callback called, frames=", $0);
        }, frames);
        logged++;
    }

    if (!is_playing || num_segs == 0) {
        memset(stream, 0, len);
        return;
    }

    for (int i = 0; i < frames; i++) {
        if (num_swp > 0 && current_segment >= (num_segs * num_swp)) {
            // Reached end of sweeps
            for (int c = 0; c < num_channels; c++) {
                out[i * num_channels + c] = 0.0f;
            }
            continue;
        }

        int seg_idx = current_segment % num_segs;
        int seg_size = out_siz[seg_idx];

        for (int c = 0; c < num_channels; c++) {
            if (out_ptrs) {
                float *channel_data = (float *)out_ptrs[seg_idx * num_channels + c];
                if (channel_data) {
                    out[i * num_channels + c] = channel_data[current_sample_in_seg];
                } else {
                    out[i * num_channels + c] = 0.0f;
                }
            } else {
                out[i * num_channels + c] = 0.0f;
            }
        }

        current_sample_in_seg++;
        if (current_sample_in_seg >= seg_size) {
            current_sample_in_seg = 0;
            current_segment++;
            segments_played++;
        }
    }
}

int ar_out_open(int dev, double rate, int nchn) {
    if (audio_dev != 0) {
        return 0; // Already open
    }
    
    if (SDL_InitSubSystem(SDL_INIT_AUDIO) < 0) {
        return 1;
    }
    
    num_channels = nchn;
    sample_rate = rate;
    
    SDL_AudioSpec want, have;
    SDL_zero(want);
    want.freq = (int)rate;
    want.format = AUDIO_F32SYS;
    want.channels = nchn;
    want.samples = 1024;
    want.callback = audio_callback;
    want.userdata = NULL;

    audio_dev = SDL_OpenAudioDevice(NULL, 0, &want, &have, 0);
    if (audio_dev == 0) {
        return 1;
    }
    return 0;
}

void ar_err_msg(int err, char *msg, int maxlen) {
    strncpy(msg, SDL_GetError(), maxlen);
}

int ar_dev_name(int dev, char *name, int maxlen) {
    strncpy(name, "WASM Audio", maxlen);
    return 0;
}

int ar_set_fmt(int dev, int *fmt) {
    // Ignored, we enforce AUDIO_F32SYS
    return 0;
}

#define MAX_SEG 16
#define MAX_CHN 8
static void *copied_out_ptrs[MAX_SEG * MAX_CHN];
static int32_t copied_out_siz[MAX_SEG];

int ar_out_prepare(int dev, void *out, int32_t *siz, int nseg, int nswp) {
    SDL_LockAudioDevice(audio_dev);
    void **in_out = (void **)out;
    for (int i = 0; i < nseg; i++) {
        copied_out_siz[i] = siz[i];
        for (int c = 0; c < num_channels; c++) {
            copied_out_ptrs[i * num_channels + c] = in_out[i * num_channels + c];
        }
    }
    out_ptrs = copied_out_ptrs;
    out_siz = copied_out_siz;
    num_segs = nseg;
    num_swp = nswp;
    current_segment = 0;
    current_sample_in_seg = 0;
    segments_played = 0;
    SDL_UnlockAudioDevice(audio_dev);
    return 0;
}

int ar_io_start(int dev) {
    is_playing = 1;
    if (audio_dev) {
        SDL_PauseAudioDevice(audio_dev, 0);
    }
    EM_ASM({
        console.log("ar_io_start: unpaused audio device");
        if (typeof SDL2 !== 'undefined' && SDL2.audioContext) {
            console.log("AudioContext state:", SDL2.audioContext.state);
        }
    });
    return 0;
}

int ar_io_cur_seg(int dev) {
    EM_ASM({
        console.log("ar_io_cur_seg called, segments_played=", $0);
    }, segments_played);
    return segments_played;
}

int ar_find_dev(int pref) { return 0; }
int ar_num_devs(void) { return 1; }
char *ar_version(void) { return "ARSC WASM SDL2 1.0"; }

int ar_io_close(int dev) {
    is_playing = 0;
    if (audio_dev) {
        SDL_CloseAudioDevice(audio_dev);
        audio_dev = 0;
    }
    return 0;
}
