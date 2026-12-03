/* gr_sdl.c - SDL2 backend for BTMHA */

#include <SDL2/SDL.h>
#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "font8x8_basic.h"

// Globals used by display.c and interactive.c
int c0 = 15, c1 = 0, bx = 0, by = 0, bw = 0, bh = 0, cw = 8, ch = 8;
int xpix = 800, ypix = 600, ytop = 0, ybot = 0, ycmd = 0;
int pgm_terminate = 0;

static SDL_Window *window = NULL;
static SDL_Renderer *renderer = NULL;
static SDL_Texture *texture = NULL;
static Uint32 *pixels = NULL;

#ifndef __EMSCRIPTEN__
static pthread_mutex_t pixel_mutex = PTHREAD_MUTEX_INITIALIZER;
static volatile int needs_render = 0;
static volatile int btmha_done = 0;
static volatile int btmha_exit_code = 0;
#endif

static struct {
    Uint8 r, g, b;
} palette[16] = {
    {0, 0, 0},        /* black      */
    {0, 0, 170},      /* blue       */
    {0, 170, 0},      /* green      */
    {0, 170, 170},    /* cyan       */
    {170, 0, 0},      /* red        */
    {170, 0, 170},    /* magenta    */
    {170, 85, 0},     /* brown      */
    {170, 170, 170},  /* lt grey    */
    {85, 85, 85},     /* dk grey    */
    {85, 85, 255},    /* lt blue    */
    {85, 255, 85},    /* lt green   */
    {85, 255, 255},   /* lt cyan    */
    {255, 85, 85},    /* lt red     */
    {255, 85, 255},   /* lt magenta */
    {255, 255, 85},   /* yellow     */
    {255, 255, 255},  /* white      */
};

// Map color index to ARGB8888
static Uint32 get_color(int c) {
    if (c < 0 || c > 15) c = 0;
    return (0xFF000000 | (palette[c].r << 16) | (palette[c].g << 8) | palette[c].b);
}

static void draw_pixel(int x, int y, Uint32 color) {
    if (pixels && x >= 0 && x < xpix && y >= 0 && y < ypix) {
        pixels[y * xpix + x] = color;
    }
}

void gr_line(int x0, int y0, int x1, int y1, int c) {
    Uint32 col = get_color(c);
    int dx = abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    int dy = -abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    int err = dx + dy, e2;
#ifndef __EMSCRIPTEN__
    pthread_mutex_lock(&pixel_mutex);
#endif
    for (;;) {
        draw_pixel(x0, y0, col);
        if (x0 == x1 && y0 == y1) break;
        e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
    }
#ifndef __EMSCRIPTEN__
    pthread_mutex_unlock(&pixel_mutex);
#endif
}

void gr_clrb(int x1, int y1, int x2, int y2) {
    int x, y;
    int minx = x1 < x2 ? x1 : x2;
    int maxx = x1 > x2 ? x1 : x2;
    int miny = y1 < y2 ? y1 : y2;
    int maxy = y1 > y2 ? y1 : y2;
    Uint32 col = get_color(c0);

    if (minx < 0) minx = 0;
    if (maxx >= xpix) maxx = xpix - 1;
    if (miny < 0) miny = 0;
    if (maxy >= ypix) maxy = ypix - 1;

#ifndef __EMSCRIPTEN__
    pthread_mutex_lock(&pixel_mutex);
#endif
    if (pixels) {
        for (y = miny; y <= maxy; y++) {
            for (x = minx; x <= maxx; x++) {
                pixels[y * xpix + x] = col;
            }
        }
    }
#ifndef __EMSCRIPTEN__
    pthread_mutex_unlock(&pixel_mutex);
#endif
}

void gr_clrs(void) {
    gr_clrb(0, 0, xpix - 1, ypix - 1);
}

void gr_text(int x, int y, char *str) {
    Uint32 col = get_color(c1);
    int start_x = x;
#ifndef __EMSCRIPTEN__
    pthread_mutex_lock(&pixel_mutex);
#endif
    while (*str) {
        if (*str == '\n') {
            y += ch;
            x = start_x;
        } else {
            unsigned char ch_idx = (unsigned char)*str;
            char *bitmap = font8x8_basic[ch_idx];
            for (int r = 0; r < 8; r++) {
                for (int col_bit = 0; col_bit < 8; col_bit++) {
                    if (bitmap[r] & (1 << col_bit)) {
                        draw_pixel(x + col_bit, y + r, col);
                    }
                }
            }
            x += cw;
        }
        str++;
    }
#ifndef __EMSCRIPTEN__
    pthread_mutex_unlock(&pixel_mutex);
#endif
}

void gr_set_clip(int x1, int y1, int x2, int y2) {
    (void)x1;
    (void)y1;
    (void)x2;
    (void)y2;
}

void gr_tpcl(int x1, int y1, int x2, int y2, int c) {
    gr_line(x1, y1, x2, y2, c);
}

static int ensure_sdl_window(void) {
    if (window != NULL) {
        return 0;
    }
    if (SDL_Init(SDL_INIT_VIDEO) < 0) {
        printf("SDL Init failed: %s\n", SDL_GetError());
        return 1;
    }
    window = SDL_CreateWindow("BTMHA (SDL2)", SDL_WINDOWPOS_UNDEFINED, SDL_WINDOWPOS_UNDEFINED, xpix, ypix, SDL_WINDOW_SHOWN);
    if (!window) {
        printf("SDL CreateWindow failed: %s\n", SDL_GetError());
        return 1;
    }
    renderer = SDL_CreateRenderer(window, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
    if (!renderer) {
        renderer = SDL_CreateRenderer(window, -1, SDL_RENDERER_SOFTWARE);
    }
    if (!renderer) {
        printf("SDL CreateRenderer failed: %s\n", SDL_GetError());
        return 1;
    }
    texture = SDL_CreateTexture(renderer, SDL_PIXELFORMAT_ARGB8888, SDL_TEXTUREACCESS_STREAMING, xpix, ypix);
    if (!texture) {
        printf("SDL CreateTexture failed: %s\n", SDL_GetError());
        return 1;
    }
    return 0;
}

static void present_pixels_main_thread(void) {
    if (ensure_sdl_window() != 0 || !pixels) {
        return;
    }
    SDL_UpdateTexture(texture, NULL, pixels, xpix * (int)sizeof(Uint32));
    SDL_RenderClear(renderer);
    SDL_RenderCopy(renderer, texture, NULL, NULL);
    SDL_RenderPresent(renderer);
}

void gr_update(int mstatus) {
    (void)mstatus;
#ifdef __EMSCRIPTEN__
    present_pixels_main_thread();
#else
    pthread_mutex_lock(&pixel_mutex);
    needs_render = 1;
    pthread_mutex_unlock(&pixel_mutex);
#endif
}

int chk_event(void) {
    SDL_Event event;
    if (!window) {
        return !pgm_terminate;
    }
    while (SDL_PollEvent(&event)) {
        if (event.type == SDL_QUIT) {
            pgm_terminate = 1;
            return 0;
        }
    }
    return !pgm_terminate;
}

int chk_escape(void) {
    return 0; // Stub
}

void gr_cinit(void) {
    cw = 8;
    ch = 8;
    bx = 8 * cw;
    by = ypix - 4 * ch;
    bw = xpix - bx - 2 * cw;
    bh = by - 4 * ch;
    ytop = 3 * ch + ch / 2;
    ybot = by + ch + ch / 2;
    ycmd = ybot + ch;

    // Clear screen buffer
    gr_clrs();
}

void gr_close(void) {
    if (texture) { SDL_DestroyTexture(texture); texture = NULL; }
    if (renderer) { SDL_DestroyRenderer(renderer); renderer = NULL; }
    if (window) { SDL_DestroyWindow(window); window = NULL; SDL_Quit(); }
    if (pixels) { free(pixels); pixels = NULL; }
}

extern int btmha_main(int argc, char *argv[]);

#ifndef __EMSCRIPTEN__
typedef struct {
    int argc;
    char **argv;
} BtmhaArgs;

static void* btmha_thread(void *arg) {
    BtmhaArgs *a = (BtmhaArgs *)arg;
    btmha_exit_code = btmha_main(a->argc, a->argv);
    btmha_done = 1;
    return NULL;
}
#endif

int main(int argc, char *argv[]) {
    pixels = (Uint32 *)calloc((size_t)xpix * (size_t)ypix, sizeof(Uint32));
    if (!pixels) {
        fprintf(stderr, "Failed to allocate pixel buffer\n");
        return 1;
    }

#ifdef __EMSCRIPTEN__
    int is_node = EM_ASM_INT({ return ENVIRONMENT_IS_NODE ? 1 : 0; });
    if (is_node) {
        int rc = btmha_main(argc, argv);
        gr_close();
        return rc;
    }
    SDL_SetHint(SDL_HINT_EMSCRIPTEN_KEYBOARD_ELEMENT, "#canvas");
    if (ensure_sdl_window() != 0) {
        gr_close();
        return 1;
    }
    btmha_main(argc, argv);
    return 0;
#else
    BtmhaArgs args = { argc, argv };
    pthread_t tid;
    if (pthread_create(&tid, NULL, btmha_thread, &args) != 0) {
        fprintf(stderr, "Failed to start BTMHA worker thread\n");
        gr_close();
        return 1;
    }
    while (!btmha_done && !pgm_terminate) {
        pthread_mutex_lock(&pixel_mutex);
        int do_render = needs_render;
        needs_render = 0;
        if (do_render) {
            present_pixels_main_thread();
        }
        pthread_mutex_unlock(&pixel_mutex);

        if (window) {
            chk_event();
            SDL_Delay(16); // ~60fps when window is active
        } else {
            SDL_Delay(5);
        }
    }
    if (btmha_done) {
        pthread_join(tid, NULL);
    }
    gr_close();
    return btmha_exit_code;
#endif
}
