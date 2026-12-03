#!/bin/sh
# Automated compile, web-shell, and runtime regression tests for BTMHA
set -eu

CC="${CC:-gcc}"
INCDIR="${INCDIR:-/usr/local/include}"
LIBDIR="${LIBDIR:-/usr/local/lib}"

TMPDIR_TEST="$(mktemp -d "${TMPDIR:-/tmp}/btmha_test.XXXXXX")"
trap 'rm -rf "$TMPDIR_TEST"' EXIT INT TERM

UNAME_S="$(uname -s)"
PLAT_FLAGS="-Dlinux -DALSA -DANSI_C"
LINK_FRAMEWORKS=""
if [ "$UNAME_S" = "Darwin" ]; then
    PLAT_FLAGS="-DMAC $PLAT_FLAGS"
    LINK_FRAMEWORKS="-framework CoreServices -framework CoreAudio -framework AudioUnit -framework AudioToolbox -framework Cocoa"
fi

CORE_SRCS="btmha.c eval.c optimize.c state.c interactive.c var_list.c process.c stream.c export_firmware.c metrics.c"
PLUGIN_SRCS="afc.c agc.c cfirfb.c ciirfb.c firfb.c gha.c icmp.c iirfb.c plugin.c plugin_ver.c"

echo "[1/4] Checking headless CLI C compilation (-Wall)..."
$CC -fsyntax-only -Wall $PLAT_FLAGS -I"$INCDIR" $CORE_SRCS gr_headless.c $PLUGIN_SRCS
echo "  PASS: headless CLI syntax check"

echo "[2/4] Checking SDL2 desktop C compilation (-Wall)..."
SDL2_CFLAGS=""
if command -v sdl2-config >/dev/null 2>&1; then
    SDL2_CFLAGS="$(sdl2-config --cflags)"
elif [ -d /opt/homebrew/include/SDL2 ]; then
    SDL2_CFLAGS="-I/opt/homebrew/include"
fi
if [ -n "$SDL2_CFLAGS" ] || [ -f "$INCDIR/SDL2/SDL.h" ]; then
    $CC -fsyntax-only -Wall $PLAT_FLAGS -DUSE_SDL -I"$INCDIR" $SDL2_CFLAGS $CORE_SRCS gr_sdl.c $PLUGIN_SRCS
    echo "  PASS: SDL2 desktop syntax check"
else
    echo "  SKIP: SDL2 headers not found"
fi

echo "[3/4] Checking Python C-extension compilation & web shell..."
if command -v python3 >/dev/null 2>&1; then
    PYINC="$(python3 -c 'import sysconfig; print(sysconfig.get_path("include") or "")')"
    if [ -n "$PYINC" ] && [ -f "$PYINC/Python.h" ]; then
        $CC -fsyntax-only -Wall -DBTMHA_LIB $PLAT_FLAGS -I"$INCDIR" -I"$PYINC" python_api.c $CORE_SRCS gr_headless.c
        echo "  PASS: Python C-extension syntax check"
    else
        echo "  SKIP: Python.h not found"
    fi

    python3 - <<'PYEOF'
import re, shutil, subprocess

html = open("shell_minimal.html", encoding="utf-8").read()
assert html.count("locateFile:") == 1, "Expected exactly one locateFile definition in shell_minimal.html"
assert "function escapeHtml(" in html, "Expected escapeHtml helper in shell_minimal.html"
scripts = re.findall(r"<script[^>]*>(.*?)</script>", html, re.S)
assert len(scripts) == 1, "Expected one inline script block in shell_minimal.html"
if shutil.which("node"):
    proc = subprocess.run(["node", "--check"], input=scripts[0], text=True, capture_output=True)
    assert proc.returncode == 0, f"node --check failed:\n{proc.stderr}"
    print("  PASS: shell_minimal.html JS syntax & structure (node --check)")
else:
    print("  PASS: shell_minimal.html structure check (node not installed)")
PYEOF
else
    echo "  SKIP: python3 not found"
fi

echo "[4/4] Running CLI, export, and firmware codegen smoke tests..."
TEST_BIN="${BTMHA_BIN:-}"
if [ -z "$TEST_BIN" ] && [ -x ./btmha ]; then
    TEST_BIN="./btmha"
fi

if [ -z "$TEST_BIN" ] && [ -f "$LIBDIR/libsigpro.a" ] && [ -f "$LIBDIR/libarsc.a" ]; then
    cat <<'EOF' >"$TMPDIR_TEST/cha_stub.c"
#include <stdio.h>
char *cha_version(void) { return "CHAPRO-stub"; }
void cha_fft_rc(float *x, int n) { (void)x; (void)n; }
void cha_prepare(void **cp) { (void)cp; }
void cha_cleanup(void **cp) { (void)cp; }
int cha_state_save(void **cp, void *s) { (void)cp; (void)s; return 0; }
void cha_chunk_size(void **cp, int cs) { (void)cp; (void)cs; }
int cha_agc_prepare(void **cp, void *d, void *w) { (void)cp; (void)d; (void)w; return 0; }
void cha_agc_input(void **cp, float *x, float *y, int cs) { (void)cp; (void)x; (void)y; (void)cs; }
void cha_agc_channel(void **cp, float *x, float *y, int cs) { (void)cp; (void)x; (void)y; (void)cs; }
void cha_agc_output(void **cp, float *x, float *y, int cs) { (void)cp; (void)x; (void)y; (void)cs; }
int cha_afc_prepare(void **cp, void *a) { (void)cp; (void)a; return 0; }
void cha_afc_input(void **cp, float *x, float *y, int cs) { (void)cp; (void)x; (void)y; (void)cs; }
void cha_afc_output(void **cp, float *y, int cs) { (void)cp; (void)y; (void)cs; }
void cha_afc_filters(void **cp, void *a) { (void)cp; (void)a; }
int cha_firfb_prepare(void **cp, double *cf, int nc, double sr, int nw, int wt, int cs) { (void)cp;(void)cf;(void)nc;(void)sr;(void)nw;(void)wt;(void)cs; return 0; }
void cha_firfb_analyze(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
void cha_firfb_synthesize(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
int cha_cfirfb_prepare(void **cp, double *cf, int nc, double sr, int nw, int wt, int cs) { (void)cp;(void)cf;(void)nc;(void)sr;(void)nw;(void)wt;(void)cs; return 0; }
void cha_cfirfb_analyze(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
void cha_cfirfb_synthesize(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
int cha_iirfb_design(float *a, float *b, float *c, int *d, double *cf, int nc, int nz, double sr, double td) { (void)a;(void)b;(void)c;(void)d;(void)cf;(void)nc;(void)nz;(void)sr;(void)td; return 0; }
int cha_iirfb_prepare(void **cp, float *z, float *p, float *g, int *d, int nc, int nz, double sr, int cs) { (void)cp;(void)z;(void)p;(void)g;(void)d;(void)nc;(void)nz;(void)sr;(void)cs; return 0; }
void cha_iirfb_analyze(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
void cha_iirfb_synthesize(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
int cha_ciirfb_design(float *a, float *b, float *c, int *d, int nc, double *fc, double *bw, double sr, double gd) { (void)a;(void)b;(void)c;(void)d;(void)nc;(void)fc;(void)bw;(void)sr;(void)gd; return 0; }
int cha_ciirfb_prepare(void **cp, float *z, float *p, float *g, int *d, int nc, int nz, double sr, int cs) { (void)cp;(void)z;(void)p;(void)g;(void)d;(void)nc;(void)nz;(void)sr;(void)cs; return 0; }
void cha_ciirfb_analyze(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
void cha_ciirfb_synthesize(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
int cha_icmp_prepare(void **cp, void *cls, double sr, double lr, int ds) { (void)cp;(void)cls;(void)sr;(void)lr;(void)ds; return 0; }
void cha_icmp_process(void **cp, float *x, float *y, int cs) { (void)cp;(void)x;(void)y;(void)cs; }
EOF
    if $CC -Wall $PLAT_FLAGS -I"$INCDIR" -o "$TMPDIR_TEST/btmha_headless" \
        $CORE_SRCS gr_headless.c $PLUGIN_SRCS "$TMPDIR_TEST/cha_stub.c" \
        "$LIBDIR/libsigpro.a" "$LIBDIR/libarsc.a" -lz -lm $LINK_FRAMEWORKS 2>/dev/null; then
        TEST_BIN="$TMPDIR_TEST/btmha_headless"
    fi
fi

if [ -n "$TEST_BIN" ]; then
    "$TEST_BIN" -h | grep -q "usage: btmha"
    "$TEST_BIN" "help" "quit" | grep -q "export_fw"
    "$TEST_BIN" "x = [0 0.1 1]" "y = sin(x)" "plot y" "rms_lev = 75" "stream" "quit" | grep -q "rms_lev *= 75"

    # Test variable C export and compile generated code
    "$TEST_BIN" "x = [1 2 3]" "export $TMPDIR_TEST/vars_out" "quit" >/dev/null
    test -f "$TMPDIR_TEST/vars_out.c" && test -f "$TMPDIR_TEST/vars_out.h"
    $CC -fsyntax-only -Wall -Wextra -I"$TMPDIR_TEST" "$TMPDIR_TEST/vars_out.c"

    # Test firmware export for all 8 plugins + chains and compile against chapro.h
    for plug in gha agc afc firfb cfirfb iirfb ciirfb icmp; do
        "$TEST_BIN" "process = plugin" "plugin = $plug" "export_fw $TMPDIR_TEST/fw_$plug" "quit" >/dev/null
        $CC -fsyntax-only -Wall -Wextra -I"$INCDIR" -I"$TMPDIR_TEST" "$TMPDIR_TEST/fw_$plug.c"
    done
    "$TEST_BIN" "process = chain" "chain = [p0.0 p1.0 p0.1]" "plugin0 = ciirfb" "plugin1 = icmp" "export_fw $TMPDIR_TEST/fw_chain" "quit" >/dev/null
    $CC -fsyntax-only -Wall -Wextra -I"$INCDIR" -I"$TMPDIR_TEST" "$TMPDIR_TEST/fw_chain.c"

    # Test repeat=3 mixer processing to WAV
    OUT_LOG="$("$TEST_BIN" "repeat = 3" "process = mixer" "mixer = 1" "input = ~tone" "output = $TMPDIR_TEST/out.wav" "start")"
    printf '%s\n' "$OUT_LOG" | grep -q "(3/"
    test -s "$TMPDIR_TEST/out.wav"

    echo "  PASS: CLI, export, all 8 plugin + chain firmware codegen, repeat, and WAV output"
else
    echo "  SKIP: no btmha executable available for runtime smoke tests"
fi

echo "All BTMHA tests passed!"
