# BTMHA — Boys Town Master Hearing Aid Simulation

[![BTMHA CI](https://github.com/BoysTownOrg/btmha/actions/workflows/ci.yml/badge.svg)](https://github.com/BoysTownOrg/btmha/actions/workflows/ci.yml)
**Live Web App (zero-install WebAssembly):** [http://audres.org/btmha/](http://audres.org/btmha/)

## Introduction

BTMHA provides a modular C software platform for exploring, prototyping, and exporting hearing-aid signal processing algorithms.

The BTMHA engine performs three primary tasks:

1. Establishes input and output streams (WAV files, built-in stimuli, or live audio devices).
2. Configures a signal processor between input and output (a single plugin, or chains and banks of plugins connected by mixers).
3. Runs the stream—offline or in real time—with interactive parameter tuning, plotting, and standalone C/firmware export.

The design supports three levels of users:

1. **Research Audiologists** who want to adjust signal-processing parameters interactively or via `.lst` scripts.
2. **Application Engineers** who want to reconfigure existing plugins into custom chains/banks or export standalone C firmware without rewriting DSP code.
3. **Signal-Processing Engineers** who want to implement and benchmark new hearing-aid algorithms.

## Dependencies

BTMHA relies on three open-source BTNRH libraries:

1. **ARSC** (`https://github.com/BoysTownOrg/arsc`) — platform-independent audio device I/O.
2. **SIGPRO** (`https://github.com/BoysTownOrg/sigpro`) — core signal-processing, WAV/MAT file I/O, and variable utilities.
3. **CHAPRO** (`https://github.com/BoysTownOrg/chapro`) — hearing-aid DSP modules (filterbanks, WDRC/AGC, instantaneous compression, adaptive feedback cancellation).

Desktop graphical builds (`makefile.mac`, `makefile.lnx`, `makefile.w32`) also use **SDL2** (`libSDL2`). Headless CLI (`makefile.arm`, `VS16`) and Python (`setup.py`) builds do not require SDL2.

## Building from Source

### 1. Build and Install the BTNRH Libraries (macOS / Linux)

On macOS, install Xcode Command Line Tools (`xcode-select --install`) and SDL2 (e.g., `brew install sdl2`). On Debian/Ubuntu Linux, install `build-essential`, `zlib1g-dev`, and `libsdl2-dev`.

Clone and install the three libraries:

```sh
git clone https://github.com/BoysTownOrg/arsc
git clone https://github.com/BoysTownOrg/sigpro
git clone https://github.com/BoysTownOrg/chapro
```

In each library folder (`arsc`, `sigpro`, `chapro`), build and install using the matching platform makefile (`makefile.mac` on macOS, `makefile.lnx` on Linux):

```sh
cd <library>
make -f makefile.mac        # or makefile.lnx on Linux
sudo make -f makefile.mac install
```

### 2. Build BTMHA

```sh
git clone https://github.com/BoysTownOrg/btmha
cd btmha
```

- **macOS (SDL2 GUI + CLI):**
  ```sh
  make -f makefile.mac
  sudo make -f makefile.mac install
  ```
- **Linux (SDL2 GUI + CLI):**
  ```sh
  make -f makefile.lnx
  sudo make -f makefile.lnx install
  ```
- **Windows (Visual Studio / headless CLI):** Open `VS16/btmha.sln` and build `btmha_lib` + `btmha`.
- **Windows (MinGW + SDL2):**
  ```sh
  make -f makefile.w32
  ```
- **Linux/ARM (cross-compiled headless CLI):**
  ```sh
  make -f makefile.arm
  ```
- **WebAssembly Web App (zero-install — live at `http://audres.org/btmha/`):**
  ```sh
  source ~/emsdk/emsdk_env.sh
  make -C wasm all
  make -C wasm test
  ```
  Produces a lightweight (~150 KB `.wasm`) modular WebAssembly app (`wasm/index.html`, `wasm/app.js`, `wasm/btmha.js`, `wasm/btmha.wasm`) with zero SDL2/Asyncify overhead, synchronized A/B WebAudio playback, Waveform / Spectrum (LTASS) / Insertion Gain / Input-Output (I/O) WDRC compression plots, audiogram presets + 8-band DSL gain sliders, built-in test stimuli, `.lst` script editor & shareable URL links, multi-line interactive CLI + tutorial modal, and C/firmware export. Deploy to `audres.org/btmha` (with automatic cache-busting) via `FTP_CREDS='user:pass' make -C wasm deploy` (or set `FTP_CREDS` in `wasm/.env`).
- **Python C-Extension (`btmha` module):**
  ```sh
  make -f makefile.mac libbtmha.a   # or makefile.lnx
  python3 setup.py build_ext --inplace
  python3 test_python_api.py
  ```

## Command-Line & Interactive Usage

BTMHA accepts input from command-line arguments, `.lst` script files, and an interactive prompt.

```sh
btmha -h
```

```text
usage: btmha [-options] [list_file] ...
options
-h    display usage info
-i    interactive mode
-q    quiet mode
-v    display version
```

Start an interactive session:

```sh
btmha -i
```

Key interactive commands (run `help` inside BTMHA for the full list):

| Command | Description |
| --- | --- |
| `list` / `stream` | Inspect list variables or I/O stream settings |
| `plugin` / `chain` / `bank` / `mixer` | Inspect processor definitions |
| `prepare` / `start` | Prepare state and run signal processing |
| `play` | Stream input (or `@` output) WAV to the audio device |
| `plot <var>` | Plot a float or double array variable |
| `optimize` | Optimize AFC parameters (see `tst_gha.lst`) |
| `export [name]` | Export list variables to `<name>.c` / `<name>.h` |
| `export_fw [name]` | Export standalone CHAPRO firmware C source/header files |
| `intersect` | Show intersections between list variables and plugin parameters |
| `device` / `sndchk` | List audio devices or run a sound check |
| `cd` / `clear` / `reset` / `ver` / `quit` | Directory, state management, version, and exit |

See the [User Manual](btmha.pdf) for a full tutorial and example scripts (`gha_demo.lst`, `tst_gha.lst`, `tst_ifio.lst`, etc.).

## Testing

Run the automated compile, web-shell, and smoke test script:

```sh
./run_tests.sh
# or via make:
make -f makefile.mac test
```

If a built `./btmha` executable is present (or specified via `BTMHA_BIN=/path/to/btmha`), `run_tests.sh` also runs end-to-end CLI checks, verifies `export` and `export_fw` C code generation across all 8 plugins and chains against `chapro.h`, and checks generated WAV output.

## Contributors

Contact `Stephen.Neely@boystown.org` or `Daniel.Rasetshwane@boystown.org` to contribute code to the repository.

## Copyright & Redistribution

Copyright Boys Town National Research Hospital. Non-profit redistribution permitted (see `version.h`).
