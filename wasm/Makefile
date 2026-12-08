-include .env
-include ../../../2026_Quick_Tests/Web_Apps/qCLS/.env

CC = emcc
NODE = node

CHAPRO_DIR ?= ../../chapro
SIGPRO_DIR ?= ../../sigpro

FTP_HOST ?= audres.org
PUBLIC_HOST ?= audres.org
FTP_DIR ?= btmha
ASSET_VER ?= $(shell date -u +%Y%m%d%H%M%S)

COMMON_CFLAGS = -Os -DANSI_C -DBTMHA_LIB

BTMHA_SRCS = \
	../btmha.c ../eval.c ../optimize.c ../state.c ../interactive.c \
	../var_list.c ../process.c ../stream.c ../export_firmware.c \
	../gr_headless.c ../metrics.c \
	../afc.c ../agc.c ../cfirfb.c ../ciirfb.c ../firfb.c ../gha.c \
	../icmp.c ../iirfb.c ../plugin.c ../plugin_ver.c \
	arsc_stub.c main.c

CHAPRO_SRCS = \
	$(CHAPRO_DIR)/cha_core.c $(CHAPRO_DIR)/cha_scale.c $(CHAPRO_DIR)/db.c \
	$(CHAPRO_DIR)/fft.c $(CHAPRO_DIR)/rfft.c \
	$(CHAPRO_DIR)/agc_prepare.c $(CHAPRO_DIR)/agc_process.c \
	$(CHAPRO_DIR)/cfirfb_prepare.c $(CHAPRO_DIR)/cfirfb_process.c \
	$(CHAPRO_DIR)/firfb_prepare.c $(CHAPRO_DIR)/firfb_process.c \
	$(CHAPRO_DIR)/iirfb_design.c $(CHAPRO_DIR)/iirfb_prepare.c $(CHAPRO_DIR)/iirfb_process.c \
	$(CHAPRO_DIR)/ciirfb_design.c $(CHAPRO_DIR)/ciirfb_prepare.c $(CHAPRO_DIR)/ciirfb_process.c \
	$(CHAPRO_DIR)/dciirfb_prepare.c $(CHAPRO_DIR)/dciirfb_process.c \
	$(CHAPRO_DIR)/afc_prepare.c $(CHAPRO_DIR)/afc_filters.c $(CHAPRO_DIR)/afc_process.c \
	$(CHAPRO_DIR)/icmp_prepare.c $(CHAPRO_DIR)/icmp_process.c

SIGPRO_SRCS = \
	$(SIGPRO_DIR)/fft.c $(SIGPRO_DIR)/rcfft.c $(SIGPRO_DIR)/crfft.c \
	$(SIGPRO_DIR)/cdb.c $(SIGPRO_DIR)/linspace.c $(SIGPRO_DIR)/rand.c \
	$(SIGPRO_DIR)/randflat.c $(SIGPRO_DIR)/fftfilt.c $(SIGPRO_DIR)/freqshape.c \
	$(SIGPRO_DIR)/chirp.c $(SIGPRO_DIR)/scalar.c $(SIGPRO_DIR)/vector.c \
	$(SIGPRO_DIR)/interp.c $(SIGPRO_DIR)/convert.c $(SIGPRO_DIR)/window.c \
	$(SIGPRO_DIR)/matvar.c $(SIGPRO_DIR)/filter.c $(SIGPRO_DIR)/anafilt.c \
	$(SIGPRO_DIR)/wavrw.c $(SIGPRO_DIR)/fminsearch.c \
	$(SIGPRO_DIR)/version.c $(SIGPRO_DIR)/tictoc.c

BTMHA_OBJS = $(patsubst %.c,obj/btmha/%.o,$(notdir $(BTMHA_SRCS)))
CHAPRO_OBJS = $(patsubst %.c,obj/chapro/%.o,$(notdir $(CHAPRO_SRCS)))
SIGPRO_OBJS = $(patsubst %.c,obj/sigpro/%.o,$(notdir $(SIGPRO_SRCS)))

EXPORTS = -s EXPORTED_FUNCTIONS="['_wasm_init','_wasm_reset','_wasm_version','_wasm_exec','_wasm_process_buffer','_wasm_calc_fwsnr','_wasm_get_last_io_len','_wasm_get_last_io_sr','_wasm_copy_last_io','_malloc','_free']"
METHODS = -s EXPORTED_RUNTIME_METHODS="['ccall','cwrap','HEAPF32','FS']"
WASM_FLAGS = -s MODULARIZE=1 -s EXPORT_NAME="createBtmha" -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=33554432

WEB_FILES = index.html app.js btmha.js btmha.wasm carrots.wav

.PHONY: all test clean em deploy

all: btmha.js carrots.wav

obj/btmha obj/chapro obj/sigpro:
	mkdir -p $@

obj/btmha/%.o: ../%.c | obj/btmha
	$(CC) $(COMMON_CFLAGS) -I.. -I$(CHAPRO_DIR) -I$(SIGPRO_DIR) -c $< -o $@

obj/btmha/%.o: %.c | obj/btmha
	$(CC) $(COMMON_CFLAGS) -I.. -I$(CHAPRO_DIR) -I$(SIGPRO_DIR) -c $< -o $@

obj/chapro/%.o: $(CHAPRO_DIR)/%.c | obj/chapro
	$(CC) -Os -std=c99 -I$(CHAPRO_DIR) -c $< -o $@

obj/sigpro/%.o: $(SIGPRO_DIR)/%.c | obj/sigpro
	$(CC) -Os -DMXNV=21 -I$(SIGPRO_DIR) -Wno-unused-local-typedef -Wno-macro-redefined -c $< -o $@

btmha.js btmha.wasm: $(BTMHA_OBJS) $(CHAPRO_OBJS) $(SIGPRO_OBJS)
	$(CC) -Os $(BTMHA_OBJS) $(CHAPRO_OBJS) $(SIGPRO_OBJS) -o btmha.js $(EXPORTS) $(METHODS) $(WASM_FLAGS) -lm

carrots.wav: ../test/carrots.wav
	cp ../test/carrots.wav carrots.wav

test: all
	$(NODE) --check app.js
	$(NODE) test_wasm.mjs

clean:
	rm -rf obj btmha.js btmha.wasm

em:
	@echo "source ~/emsdk/emsdk_env.sh"

deploy: all
	@if [ -z "$(FTP_CREDS)" ]; then \
		echo "Error: FTP_CREDS environment variable is not set. Use: FTP_CREDS='user:pass' make deploy"; \
		exit 1; \
	fi
	@mkdir -p obj
	@sed -e 's/BTMHA_ASSET_VER = "[^"]*"/BTMHA_ASSET_VER = "$(ASSET_VER)"/' \
	     -e 's/btmha\.js?v=[^"]*/btmha.js?v=$(ASSET_VER)/g' \
	     -e 's/app\.js?v=[^"]*/app.js?v=$(ASSET_VER)/g' \
	     index.html > obj/index.html
	@echo "Deploying with asset version $(ASSET_VER)..."
	@echo "Uploading index.html (v=$(ASSET_VER)) -> ftp://$(FTP_HOST)/$(FTP_DIR)/index.html"
	@curl -sS --ftp-create-dirs -T obj/index.html "ftp://$(FTP_CREDS)@$(FTP_HOST)/$(FTP_DIR)/index.html"
	@set -e; for f in app.js btmha.js btmha.wasm carrots.wav; do \
		echo "Uploading $$f -> ftp://$(FTP_HOST)/$(FTP_DIR)/$$f"; \
		curl -sS --ftp-create-dirs -T $$f "ftp://$(FTP_CREDS)@$(FTP_HOST)/$(FTP_DIR)/$$f"; \
	done
	@echo "Verify HTTP status:"
	@curl -sS -I "http://$(PUBLIC_HOST)/$(FTP_DIR)/" | head -n 5 || true
