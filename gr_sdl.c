/* gr_sdl.c - SDL2 backend for BTMHA */

#include <SDL2/SDL.h>
#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif

#include "font8x8_basic.h"

// Globals used by display.c and interactive.c
int c0 = 15, c1 = 0, bx = 0, by = 0, bw = 0, bh = 0, cw = 8, ch = 8;
int xpix = 800, ypix = 600, ytop = 0, ybot = 0, ycmd = 0;
int pgm_terminate = 0;

static SDL_Window *window = NULL;
static SDL_Renderer *renderer = NULL;
static SDL_Texture *texture = NULL;
static Uint32 *pixels = NULL;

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
    if (x >= 0 && x < xpix && y >= 0 && y < ypix) {
        pixels[y * xpix + x] = color;
    }
}

void gr_line(int x0, int y0, int x1, int y1, int c) {
    Uint32 col = get_color(c);
    int dx = abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    int dy = -abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    int err = dx + dy, e2;
    for (;;) {
        draw_pixel(x0, y0, col);
        if (x0 == x1 && y0 == y1) break;
        e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
    }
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

    for (y = miny; y <= maxy; y++) {
        for (x = minx; x <= maxx; x++) {
            pixels[y * xpix + x] = col;
        }
    }
}

void gr_clrs() {
    gr_clrb(0, 0, xpix - 1, ypix - 1);
}

void gr_text(int x, int y, char *str) {
    Uint32 col = get_color(c1);
    int start_x = x;
    while (*str) {
        if (*str == '\n') {
            y += ch;
            x = start_x;
        } else {
            unsigned char c = (unsigned char)*str;
            char *bitmap = font8x8_basic[c];
            for (int r = 0; r < 8; r++) {
                for (int c = 0; c < 8; c++) {
                    if (bitmap[r] & (1 << c)) {
                        draw_pixel(x + c, y + r, col);
                    }
                }
            }
            x += cw;
        }
        str++;
    }
}

void gr_set_clip(int x1, int y1, int x2, int y2) {
}

void gr_tpcl(int x1, int y1, int x2, int y2, int c) {
    gr_line(x1, y1, x2, y2, c);
}

void gr_update(int mstatus) {
    SDL_UpdateTexture(texture, NULL, pixels, xpix * sizeof(Uint32));
    SDL_RenderClear(renderer);
    SDL_RenderCopy(renderer, texture, NULL, NULL);
    SDL_RenderPresent(renderer);
}

int chk_event() {
    SDL_Event event;
    while (SDL_PollEvent(&event)) {
        if (event.type == SDL_QUIT) {
            pgm_terminate = 1;
            exit(0);
        }
    }
    return !pgm_terminate;
}

int chk_escape() {
    return 0; // Stub
}

void gr_cinit() {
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

void gr_close() {
    if (pixels) free(pixels);
    if (texture) SDL_DestroyTexture(texture);
    if (renderer) SDL_DestroyRenderer(renderer);
    if (window) SDL_DestroyWindow(window);
    SDL_Quit();
}

extern int btmha_main(int argc, char *argv[]);

static void* btmha_thread(void *arg) {
    char **argv = (char **)arg;
    btmha_main(1, argv);
    exit(0);
    return NULL;
}

int main(int argc, char *argv[]) {
#ifdef __EMSCRIPTEN__
    int is_node = EM_ASM_INT({ return ENVIRONMENT_IS_NODE ? 1 : 0; });
    if (is_node) {
        btmha_main(1, argv);
        return 0;
    }
    SDL_SetHint(SDL_HINT_EMSCRIPTEN_KEYBOARD_ELEMENT, "#canvas");
#endif
    if (SDL_Init(SDL_INIT_VIDEO) < 0) {
        printf("SDL Init failed: %s\n", SDL_GetError());
        return 1;
    }

    window = SDL_CreateWindow("BTMHA (SDL2)", SDL_WINDOWPOS_UNDEFINED, SDL_WINDOWPOS_UNDEFINED, xpix, ypix, SDL_WINDOW_SHOWN);
    renderer = SDL_CreateRenderer(window, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
    texture = SDL_CreateTexture(renderer, SDL_PIXELFORMAT_ARGB8888, SDL_TEXTUREACCESS_STREAMING, xpix, ypix);
    pixels = (Uint32 *)malloc(xpix * ypix * sizeof(Uint32));

#ifdef __EMSCRIPTEN__
    btmha_main(1, argv);
#else
    pthread_t tid;
    pthread_create(&tid, NULL, btmha_thread, (void*)argv);
    while (1) {
        chk_event();
        SDL_Delay(16); // ~60fps
    }
#endif

    return 0;
}
