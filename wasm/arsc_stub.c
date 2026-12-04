// wasm/arsc_stub.c - Headless ARSC stub for lightweight WebAssembly BTMHA builds
// Browser audio playback is handled directly via WebAudio in app.js (no SDL2/Asyncify).

#include <stdint.h>
#include <string.h>

int ar_out_open(int dev, double rate, int nchn) {
    (void)dev; (void)rate; (void)nchn;
    return 0;
}

void ar_err_msg(int err, char *msg, int maxlen) {
    (void)err;
    if (msg && maxlen > 0) {
        strncpy(msg, "WebAudio host", (size_t)maxlen - 1);
        msg[maxlen - 1] = '\0';
    }
}

int ar_dev_name(int dev, char *name, int maxlen) {
    (void)dev;
    if (name && maxlen > 0) {
        strncpy(name, "WebAudio Host", (size_t)maxlen - 1);
        name[maxlen - 1] = '\0';
    }
    return 0;
}

int ar_set_fmt(int dev, int *fmt) {
    (void)dev; (void)fmt;
    return 0;
}

int ar_out_prepare(int dev, void *out, int32_t *siz, int nseg, int nswp) {
    (void)dev; (void)out; (void)siz; (void)nseg; (void)nswp;
    return 0;
}

int ar_io_start(int dev) {
    (void)dev;
    return 0;
}

int ar_io_cur_seg(int dev) {
    (void)dev;
    return 1000000;
}

int ar_find_dev(int pref) {
    (void)pref;
    return 0;
}

int ar_num_devs(void) {
    return 1;
}

char *ar_version(void) {
    return "ARSC WebAudio Bridge 1.0";
}

int ar_io_close(int dev) {
    (void)dev;
    return 0;
}
