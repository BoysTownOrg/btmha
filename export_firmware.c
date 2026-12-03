// export_firmware.c - Code generator for zero-code BTMHA firmware export

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "btmha.h"
#include "var_list.h"
#include "process.h"

#define FW_MAX_CHN 32

// Forward declarations
static void generate_chain(VAR *lvl, char *p, FILE *fc, FILE *fh);
static void generate_bank(VAR *lvl, char *p, FILE *fc, FILE *fh);
static void generate_plugin(VAR *lvl, char *p, int pn, FILE *fc, FILE *fh);
static void generate_plugin_process(VAR *lvl, char *p, int pn, FILE *fc);
static void generate_chain_process(VAR *lvl, char *p, FILE *fc);
static void generate_bank_process(VAR *lvl, char *p, FILE *fc);

static int cp_index = 0;

static const char *
path_basename(const char *path)
{
    const char *slash = strrchr(path, '/');
    const char *bslash = strrchr(path, '\\');
    const char *sep = (slash && bslash) ? (slash > bslash ? slash : bslash) : (slash ? slash : bslash);
    return sep ? sep + 1 : path;
}

static double
get_srate(VAR *lvl)
{
    double sr = var_list_f8n(lvl, "srate");
    return (sr > 0.0) ? sr : 24000.0;
}

static int
get_chunk(VAR *lvl)
{
    int cs = var_list_i4n(lvl, "chunk");
    return (cs > 0) ? cs : 32;
}

static int
get_cross_freq_nchan(VAR *pvl, int fallback)
{
    int ii = var_list_index(pvl, "cross_freq");
    if (ii >= 0 && pvl[ii].dtyp == SP_DTYP_F8) {
        int ncf = pvl[ii].rows * pvl[ii].cols;
        if (ncf > 0) return ncf + 1;
    }
    return fallback;
}

static void
export_f8n_prop(VAR *pvl, FILE *fc, const char *prefix, int index, const char *propname, const char *varname)
{
    double val = var_list_f8n(pvl, (char *)varname);
    fprintf(fc, "    %s_%d.%s = %f;\n", prefix, index, propname, val);
}

static void
export_i4n_prop(VAR *pvl, FILE *fc, const char *prefix, int index, const char *propname, const char *varname)
{
    int val = var_list_i4n(pvl, (char *)varname);
    fprintf(fc, "    %s_%d.%s = %d;\n", prefix, index, propname, val);
}

static void
export_f8a_prop(VAR *pvl, FILE *fc, const char *prefix, int index, const char *propname, const char *varname, int max_elems)
{
    int ii, nn, j;
    double *f8a;

    ii = var_list_index(pvl, (char *)varname);
    if (ii >= 0 && pvl[ii].dtyp == SP_DTYP_F8) {
        nn = pvl[ii].rows * pvl[ii].cols;
        if (max_elems > 0 && nn > max_elems) nn = max_elems;
        f8a = (double *)pvl[ii].data;
        for (j = 0; j < nn; j++) {
            if (strlen(propname) > 0)
                fprintf(fc, "    %s_%d.%s[%d] = %f;\n", prefix, index, propname, j, f8a[j]);
            else
                fprintf(fc, "    %s_%d[%d] = %f;\n", prefix, index, j, f8a[j]);
        }
    }
}

static void
emit_dsl_wdrc_setup(VAR *pvl, FILE *fc, int idx, double sr, int nc)
{
    fprintf(fc, "    CHA_DSL dsl_%d = {0};\n", idx);
    export_f8n_prop(pvl, fc, "dsl", idx, "attack", "dsl_attack");
    export_f8n_prop(pvl, fc, "dsl", idx, "release", "dsl_release");
    export_f8n_prop(pvl, fc, "dsl", idx, "maxdB", "dsl_maxdB");
    export_i4n_prop(pvl, fc, "dsl", idx, "ear", "dsl_ear");
    fprintf(fc, "    dsl_%d.nchannel = %d;\n", idx, nc);
    export_f8a_prop(pvl, fc, "dsl", idx, "cross_freq", "cross_freq", FW_MAX_CHN);
    export_f8a_prop(pvl, fc, "dsl", idx, "tkgain", "dsl_tkgain", FW_MAX_CHN);
    export_f8a_prop(pvl, fc, "dsl", idx, "tk", "dsl_tk", FW_MAX_CHN);
    export_f8a_prop(pvl, fc, "dsl", idx, "cr", "dsl_cr", FW_MAX_CHN);
    export_f8a_prop(pvl, fc, "dsl", idx, "bolt", "dsl_bolt", FW_MAX_CHN);

    fprintf(fc, "    CHA_WDRC wdrc_%d = {0};\n", idx);
    export_f8n_prop(pvl, fc, "wdrc", idx, "attack", "agc_attack");
    export_f8n_prop(pvl, fc, "wdrc", idx, "release", "agc_release");
    fprintf(fc, "    wdrc_%d.fs = %f;\n", idx, sr);
    export_f8n_prop(pvl, fc, "wdrc", idx, "maxdB", "agc_maxdB");
    export_f8n_prop(pvl, fc, "wdrc", idx, "tkgain", "agc_tkgain");
    export_f8n_prop(pvl, fc, "wdrc", idx, "tk", "agc_tk");
    export_f8n_prop(pvl, fc, "wdrc", idx, "cr", "agc_cr");
    export_f8n_prop(pvl, fc, "wdrc", idx, "bolt", "agc_bolt");
}

static void
emit_afc_setup(VAR *pvl, FILE *fc, int idx)
{
    int afc_manage = 1;
    if (var_list_index(pvl, "afc_manage") >= 0) {
        afc_manage = var_list_i4n(pvl, "afc_manage");
    }
    fprintf(fc, "    CHA_AFC afc_%d = {0};\n", idx);
    export_f8n_prop(pvl, fc, "afc", idx, "rho", "afc_rho");
    export_f8n_prop(pvl, fc, "afc", idx, "eps", "afc_eps");
    export_f8n_prop(pvl, fc, "afc", idx, "mu", "afc_mu");
    export_f8n_prop(pvl, fc, "afc", idx, "fbg", "afc_fbg");
    export_f8n_prop(pvl, fc, "afc", idx, "hdel", "afc_hdel");
    export_i4n_prop(pvl, fc, "afc", idx, "afl", "afc_afl");
    export_i4n_prop(pvl, fc, "afc", idx, "wfl", "afc_wfl");
    export_i4n_prop(pvl, fc, "afc", idx, "pfl", "afc_pfl");
    export_i4n_prop(pvl, fc, "afc", idx, "sqm", "afc_sqm");
    if (!afc_manage) {
        fprintf(fc, "    afc_%d.fbg = 0;\n", idx);
        fprintf(fc, "    afc_%d.afl = 0;\n", idx);
        fprintf(fc, "    afc_%d.nqm = 0;\n", idx);
    }
}

static void
generate_plugin(VAR *lvl, char *p, int pn, FILE *fc, FILE *fh)
{
    char *name;
    VAR *pvl;
    double sr = get_srate(lvl);
    int cs = get_chunk(lvl);

    (void)fh;
    plugin_config(lvl, p, "plugin", pn); // populate plugin[pn] and pvl
    name = process_plugin_name(pn);
    pvl = process_get_pvl();
    if (!name || !*name) {
        fprintf(fc, "    // Unconfigured plugin: %s\n", p);
        cp_index++;
        return;
    }

    fprintf(fc, "    // Plugin: %s (%s)\n", p, name);
    fprintf(fc, "    memset(cp_%d, 0, sizeof(cp_%d));\n", cp_index, cp_index);
    fprintf(fc, "    cha_prepare(cp_%d);\n", cp_index);

    if (strcmp(name, "agc") == 0) {
        int nc = get_cross_freq_nchan(pvl, 8);
        emit_dsl_wdrc_setup(pvl, fc, cp_index, sr, nc);
        fprintf(fc, "    cha_chunk_size(cp_%d, %d);\n", cp_index, cs);
        fprintf(fc, "    cha_agc_prepare(cp_%d, &dsl_%d, &wdrc_%d);\n", cp_index, cp_index, cp_index);

    } else if (strcmp(name, "afc") == 0) {
        emit_afc_setup(pvl, fc, cp_index);
        fprintf(fc, "    cha_afc_prepare(cp_%d, &afc_%d);\n", cp_index, cp_index);

    } else if (strcmp(name, "firfb") == 0 || strcmp(name, "cfirfb") == 0) {
        int nc = get_cross_freq_nchan(pvl, 8);
        int nw = 256, wt = 0;
        if (var_list_index(pvl, "fir_nw") >= 0) nw = var_list_i4n(pvl, "fir_nw");
        if (var_list_index(pvl, "fir_wt") >= 0) wt = var_list_i4n(pvl, "fir_wt");
        if (nw <= 0) nw = 256;
        fprintf(fc, "    double cf_%d[%d] = {0};\n", cp_index, FW_MAX_CHN);
        export_f8a_prop(pvl, fc, "cf", cp_index, "", "cross_freq", FW_MAX_CHN);
        fprintf(fc, "    cha_%s_prepare(cp_%d, cf_%d, %d, %f, %d, %d, %d);\n",
                name, cp_index, cp_index, nc, sr, nw, wt, cs);

    } else if (strcmp(name, "iirfb") == 0) {
        int nc = get_cross_freq_nchan(pvl, 8);
        fprintf(fc, "    double cf_%d[%d] = {0};\n", cp_index, FW_MAX_CHN);
        export_f8a_prop(pvl, fc, "cf", cp_index, "", "cross_freq", FW_MAX_CHN);
        fprintf(fc, "    float z_%d[64] = {0}, p_%d[64] = {0}, g_%d[8] = {0};\n", cp_index, cp_index, cp_index);
        fprintf(fc, "    int d_%d[8] = {0};\n", cp_index);
        fprintf(fc, "    cha_iirfb_design(z_%d, p_%d, g_%d, d_%d, cf_%d, %d, 4, %f, 2.5);\n",
                cp_index, cp_index, cp_index, cp_index, cp_index, nc, sr);
        fprintf(fc, "    cha_iirfb_prepare(cp_%d, z_%d, p_%d, g_%d, d_%d, %d, 4, %f, %d);\n",
                cp_index, cp_index, cp_index, cp_index, cp_index, nc, sr, cs);

    } else if (strcmp(name, "ciirfb") == 0) {
        int nc = get_cross_freq_nchan(pvl, 16);
        int ii = var_list_index(pvl, "cross_freq");
        double cf[FW_MAX_CHN] = {0};
        double fc_arr[FW_MAX_CHN] = {0}, bw_arr[FW_MAX_CHN] = {0};
        double lfbw, smbw = 0.0, fmax = sr / 2.0, gd = 0.0;
        int i, ncf = 0;

        if (ii >= 0 && pvl[ii].dtyp == SP_DTYP_F8) {
            ncf = pvl[ii].rows * pvl[ii].cols;
            if (ncf > FW_MAX_CHN) ncf = FW_MAX_CHN;
            memcpy(cf, pvl[ii].data, (size_t)ncf * sizeof(double));
        }
        if (nc >= 2 && nc <= FW_MAX_CHN) {
            for (i = 1; i < nc - 1; i++) {
                fc_arr[i] = 1000.0 * (cf[i] + cf[i - 1]) / 2.0;
                bw_arr[i] = 1000.0 * (cf[i] - cf[i - 1]);
            }
            fc_arr[nc - 1] = (fmax + 1000.0 * cf[nc - 2]) / 2.0;
            bw_arr[nc - 1] = fmax - 1000.0 * cf[nc - 2];
            for (i = 1; i < nc; i++) {
                smbw += bw_arr[i];
                if (fc_arr[i] >= 1000.0) break;
            }
            lfbw = (i > 0) ? (smbw / i) : 100.0;
            fc_arr[0] = bw_arr[0] = lfbw;
            gd = (lfbw > 0.0) ? (400.0 / lfbw) : 4.0;
        }
        fprintf(fc, "    double fc_%d[%d] = {0}, bw_%d[%d] = {0};\n", cp_index, FW_MAX_CHN, cp_index, FW_MAX_CHN);
        for (i = 0; i < nc && i < FW_MAX_CHN; i++) {
            fprintf(fc, "    fc_%d[%d] = %f; bw_%d[%d] = %f;\n", cp_index, i, fc_arr[i], cp_index, i, bw_arr[i]);
        }
        fprintf(fc, "    float z_%d[256] = {0}, p_%d[256] = {0}, g_%d[64] = {0};\n", cp_index, cp_index, cp_index);
        fprintf(fc, "    int d_%d[32] = {0};\n", cp_index);
        fprintf(fc, "    cha_ciirfb_design(z_%d, p_%d, g_%d, d_%d, %d, fc_%d, bw_%d, %f, %f);\n",
                cp_index, cp_index, cp_index, cp_index, nc, cp_index, cp_index, sr, gd);
        fprintf(fc, "    cha_ciirfb_prepare(cp_%d, z_%d, p_%d, g_%d, d_%d, %d, 4, %f, %d);\n",
                cp_index, cp_index, cp_index, cp_index, cp_index, nc, sr, cs);

    } else if (strcmp(name, "gha") == 0) {
        int nc = get_cross_freq_nchan(pvl, 8);
        int fir_filter = (var_list_index(pvl, "fir_filter") >= 0) ? var_list_i4n(pvl, "fir_filter") : 0;
        emit_dsl_wdrc_setup(pvl, fc, cp_index, sr, nc);
        emit_afc_setup(pvl, fc, cp_index);
        if (fir_filter) {
            fprintf(fc, "    if (wdrc_%d.nw == 0) wdrc_%d.nw = 256;\n", cp_index, cp_index);
            fprintf(fc, "    cha_firfb_prepare(cp_%d, dsl_%d.cross_freq, dsl_%d.nchannel, %f, wdrc_%d.nw, wdrc_%d.wt, %d);\n",
                    cp_index, cp_index, cp_index, sr, cp_index, cp_index, cs);
        } else {
            fprintf(fc, "    wdrc_%d.nz = 4;\n", cp_index);
            fprintf(fc, "    wdrc_%d.td = 2.5;\n", cp_index);
            fprintf(fc, "    float z_%d[64] = {0}, p_%d[64] = {0}, g_%d[8] = {0};\n", cp_index, cp_index, cp_index);
            fprintf(fc, "    int d_%d[8] = {0};\n", cp_index);
            fprintf(fc, "    cha_iirfb_design(z_%d, p_%d, g_%d, d_%d, dsl_%d.cross_freq, dsl_%d.nchannel, wdrc_%d.nz, %f, wdrc_%d.td);\n",
                    cp_index, cp_index, cp_index, cp_index, cp_index, cp_index, cp_index, sr, cp_index);
            fprintf(fc, "    cha_iirfb_prepare(cp_%d, z_%d, p_%d, g_%d, d_%d, dsl_%d.nchannel, wdrc_%d.nz, %f, %d);\n",
                    cp_index, cp_index, cp_index, cp_index, cp_index, cp_index, cp_index, sr, cs);
        }
        fprintf(fc, "    cha_chunk_size(cp_%d, %d);\n", cp_index, cs);
        fprintf(fc, "    cha_agc_prepare(cp_%d, &dsl_%d, &wdrc_%d);\n", cp_index, cp_index, cp_index);
        fprintf(fc, "    cha_afc_prepare(cp_%d, &afc_%d);\n", cp_index, cp_index);

    } else if (strcmp(name, "icmp") == 0) {
        double gn = (var_list_index(pvl, "icmp_gn") >= 0) ? var_list_f8n(pvl, "icmp_gn") : 20.0;
        int nm = 5, nh = (int)floor(log2((float)sr / 2000.0f) * 3.0);
        int nc = nh + nm + 1;
        double cf[FW_MAX_CHN] = {0};
        int k;
        if (nc > FW_MAX_CHN) nc = FW_MAX_CHN;
        for (k = 0; k < nm && k < FW_MAX_CHN; k++) {
            cf[k] = 250.0 + k * (1000.0 - 250.0) / (nm - 0.5);
        }
        for (k = 0; k < nh && (k + nm) < FW_MAX_CHN; k++) {
            cf[k + nm] = 1000.0 * pow(2.0, (k + 0.5) / 3.0);
        }
        fprintf(fc, "    CHA_CLS cls_%d = {0};\n", cp_index);
        fprintf(fc, "    cls_%d.cm = 1;\n", cp_index);
        fprintf(fc, "    cls_%d.nc = %d;\n", cp_index, nc);
        for (k = 0; k < nc; k++) {
            double f1 = (k > 0) ? cf[k - 1] : 0.0;
            double f2 = (k < nc - 1) ? cf[k] : (sr / 2.0);
            fprintf(fc, "    cls_%d.fc[%d] = %f; cls_%d.bw[%d] = %f;\n",
                    cp_index, k, cf[k], cp_index, k, f2 - f1);
            fprintf(fc, "    cls_%d.Lcs[%d] = 0; cls_%d.Lcm[%d] = 50; cls_%d.Lce[%d] = 100; cls_%d.Lmx[%d] = 120;\n",
                    cp_index, k, cp_index, k, cp_index, k, cp_index, k);
            fprintf(fc, "    cls_%d.Gcs[%d] = %.6ff; cls_%d.Gcm[%d] = %.6ff; cls_%d.Gce[%d] = 0; cls_%d.Gmx[%d] = 90;\n",
                    cp_index, k, (float)gn, cp_index, k, (float)(gn / 2.0), cp_index, k, cp_index, k);
        }
        fprintf(fc, "    cha_icmp_prepare(cp_%d, &cls_%d, %f, 2e-5, 24);\n", cp_index, cp_index, sr);

    } else {
        fprintf(fc, "    // Unsupported plugin: %s\n", name);
    }

    cp_index++;
}

static void
generate_chain(VAR *lvl, char *p, FILE *fc, FILE *fh)
{
    int ii, nr, nc, i, n;
    char *pn, *spnm;

    ii = var_list_index(lvl, p);
    if (ii < 0 && strcmp(p, "chain") == 0) ii = var_list_index(lvl, "chain0");
    if (ii < 0) return;

    nr = lvl[ii].rows;
    nc = lvl[ii].cols;
    pn = (char *)lvl[ii].data;

    fprintf(fc, "    // Chain: %s\n", p);
    for (i = 0; i < nc; i++) {
        spnm = pn + i * nr;
        if (is_processor(spnm, "plugin", &n)) {
            generate_plugin(lvl, spnm, n, fc, fh);
        } else if (is_processor(spnm, "chain", &n)) {
            generate_chain(lvl, spnm, fc, fh);
        } else if (is_processor(spnm, "bank", &n)) {
            generate_bank(lvl, spnm, fc, fh);
        }
    }
}

static void
generate_bank(VAR *lvl, char *p, FILE *fc, FILE *fh)
{
    int ii, nr, nc, i, n;
    char *pn, *spnm;

    ii = var_list_index(lvl, p);
    if (ii < 0 && strcmp(p, "bank") == 0) ii = var_list_index(lvl, "bank0");
    if (ii < 0) return;

    nr = lvl[ii].rows;
    nc = lvl[ii].cols;
    pn = (char *)lvl[ii].data;

    fprintf(fc, "    // Bank: %s\n", p);
    for (i = 0; i < nc; i++) {
        spnm = pn + i * nr;
        if (is_processor(spnm, "plugin", &n)) {
            generate_plugin(lvl, spnm, n, fc, fh);
        } else if (is_processor(spnm, "chain", &n)) {
            generate_chain(lvl, spnm, fc, fh);
        } else if (is_processor(spnm, "bank", &n)) {
            generate_bank(lvl, spnm, fc, fh);
        }
    }
}

static void
generate_plugin_process(VAR *lvl, char *p, int pn, FILE *fc)
{
    char *name;
    VAR *pvl;

    plugin_config(lvl, p, "plugin", pn);
    name = process_plugin_name(pn);
    pvl = process_get_pvl();
    if (!name || !*name) {
        fprintf(fc, "    // Unconfigured plugin: %s\n", p);
        cp_index++;
        return;
    }

    if (strcmp(name, "agc") == 0) {
        fprintf(fc, "    cha_agc_input(cp_%d, xx, yy, cs);\n", cp_index);
        fprintf(fc, "    xx = yy;\n");
        fprintf(fc, "    cha_agc_channel(cp_%d, xx, yy, cs);\n", cp_index);
        fprintf(fc, "    xx = yy;\n");
        fprintf(fc, "    cha_agc_output(cp_%d, xx, yy, cs);\n", cp_index);
        fprintf(fc, "    xx = yy;\n");
    } else if (strcmp(name, "afc") == 0) {
        fprintf(fc, "    cha_afc_input(cp_%d, xx, yy, cs);\n", cp_index);
        fprintf(fc, "    xx = yy;\n");
        fprintf(fc, "    cha_afc_output(cp_%d, yy, cs);\n", cp_index);
    } else if (strcmp(name, "gha") == 0) {
        int fir_filter = (var_list_index(pvl, "fir_filter") >= 0) ? var_list_i4n(pvl, "fir_filter") : 0;
        fprintf(fc, "    {\n");
        fprintf(fc, "        float *z_%d = (float *)cp_%d[_cc];\n", cp_index, cp_index);
        fprintf(fc, "        cha_afc_input(cp_%d, xx, xx, cs);\n", cp_index);
        fprintf(fc, "        cha_agc_input(cp_%d, xx, xx, cs);\n", cp_index);
        if (fir_filter) {
            fprintf(fc, "        cha_firfb_analyze(cp_%d, xx, z_%d, cs);\n", cp_index, cp_index);
            fprintf(fc, "        cha_agc_channel(cp_%d, z_%d, z_%d, cs);\n", cp_index, cp_index, cp_index);
            fprintf(fc, "        cha_firfb_synthesize(cp_%d, z_%d, yy, cs);\n", cp_index, cp_index);
        } else {
            fprintf(fc, "        cha_iirfb_analyze(cp_%d, xx, z_%d, cs);\n", cp_index, cp_index);
            fprintf(fc, "        cha_agc_channel(cp_%d, z_%d, z_%d, cs);\n", cp_index, cp_index, cp_index);
            fprintf(fc, "        cha_iirfb_synthesize(cp_%d, z_%d, yy, cs);\n", cp_index, cp_index);
        }
        fprintf(fc, "        cha_agc_output(cp_%d, yy, yy, cs);\n", cp_index);
        fprintf(fc, "        cha_afc_output(cp_%d, yy, cs);\n", cp_index);
        fprintf(fc, "        xx = yy;\n");
        fprintf(fc, "    }\n");
    } else if (strcmp(name, "icmp") == 0) {
        fprintf(fc, "    cha_icmp_process(cp_%d, xx, yy, cs);\n", cp_index);
        fprintf(fc, "    xx = yy;\n");
    } else if (strcmp(name, "firfb") == 0 || strcmp(name, "iirfb") == 0 || strcmp(name, "cfirfb") == 0 || strcmp(name, "ciirfb") == 0) {
        fprintf(fc, "    cha_%s_analyze(cp_%d, xx, yy, cs);\n", name, cp_index);
        fprintf(fc, "    xx = yy;\n");
        fprintf(fc, "    cha_%s_synthesize(cp_%d, xx, yy, cs);\n", name, cp_index);
        fprintf(fc, "    xx = yy;\n");
    }

    cp_index++;
}

static void
generate_chain_process(VAR *lvl, char *p, FILE *fc)
{
    int ii, nr, nc, i, n;
    char *pn, *spnm;

    ii = var_list_index(lvl, p);
    if (ii < 0 && strcmp(p, "chain") == 0) ii = var_list_index(lvl, "chain0");
    if (ii < 0) return;

    nr = lvl[ii].rows;
    nc = lvl[ii].cols;
    pn = (char *)lvl[ii].data;

    for (i = 0; i < nc; i++) {
        spnm = pn + i * nr;
        if (is_processor(spnm, "plugin", &n)) {
            generate_plugin_process(lvl, spnm, n, fc);
        } else if (is_processor(spnm, "chain", &n)) {
            generate_chain_process(lvl, spnm, fc);
        } else if (is_processor(spnm, "bank", &n)) {
            generate_bank_process(lvl, spnm, fc);
        }
    }
}

static void
generate_bank_process(VAR *lvl, char *p, FILE *fc)
{
    int ii, nr, nc, i, n;
    char *pn, *spnm;

    ii = var_list_index(lvl, p);
    if (ii < 0 && strcmp(p, "bank") == 0) ii = var_list_index(lvl, "bank0");
    if (ii < 0) return;

    nr = lvl[ii].rows;
    nc = lvl[ii].cols;
    pn = (char *)lvl[ii].data;

    for (i = 0; i < nc; i++) {
        spnm = pn + i * nr;
        if (is_processor(spnm, "plugin", &n)) {
            generate_plugin_process(lvl, spnm, n, fc);
        } else if (is_processor(spnm, "chain", &n)) {
            generate_chain_process(lvl, spnm, fc);
        } else if (is_processor(spnm, "bank", &n)) {
            generate_bank_process(lvl, spnm, fc);
        }
    }
}

static int
count_plugins(VAR *lvl, char *p)
{
    int ii, nr, nc, i, n, count = 0;
    char *pn, *spnm;

    ii = var_list_index(lvl, p);
    if (ii < 0 && (strcmp(p, "chain") == 0 || strcmp(p, "bank") == 0)) {
        char def_name[32];
        snprintf(def_name, sizeof(def_name), "%s0", p);
        ii = var_list_index(lvl, def_name);
    }
    if (ii < 0) return 0;

    nr = lvl[ii].rows;
    nc = lvl[ii].cols;
    pn = (char *)lvl[ii].data;

    for (i = 0; i < nc; i++) {
        spnm = pn + i * nr;
        if (is_processor(spnm, "plugin", &n)) {
            count++;
        } else if (is_processor(spnm, "chain", &n) || is_processor(spnm, "bank", &n)) {
            count += count_plugins(lvl, spnm);
        }
    }
    return count;
}

void
do_export_firmware(VAR *lvl, char *filename)
{
    FILE *fc, *fh;
    char fname_c[256], fname_h[256];
    int ii, nr, nc, i, n, num_cp = 0;
    char *pn, *spnm;

    snprintf(fname_c, sizeof(fname_c), "%s.c", filename);
    snprintf(fname_h, sizeof(fname_h), "%s.h", filename);

    fc = fopen(fname_c, "w");
    fh = fopen(fname_h, "w");
    if (!fc || !fh) {
        printf("Error: Could not open firmware export files %s.c / .h\n", filename);
        if (fc) fclose(fc);
        if (fh) fclose(fh);
        return;
    }

    cp_index = 0;

    fprintf(fh, "// Generated by BTMHA Firmware Export\n");
    fprintf(fh, "#ifndef BTMHA_FIRMWARE_H\n#define BTMHA_FIRMWARE_H\n\n");
    fprintf(fh, "#include <stdint.h>\n");
    fprintf(fh, "#include <string.h>\n");
    fprintf(fh, "#include <chapro.h>\n\n");
    fprintf(fh, "void firmware_prepare(void);\n");
    fprintf(fh, "void firmware_process(float *x, float *y, int cs);\n");
    fprintf(fh, "void firmware_cleanup(void);\n\n");

    fprintf(fc, "// Generated by BTMHA Firmware Export\n");
    fprintf(fc, "#include \"%s\"\n\n", path_basename(fname_h));

    ii = var_list_index(lvl, "process");
    if (ii >= 0) {
        nr = lvl[ii].rows;
        nc = lvl[ii].cols;
        pn = (char *)lvl[ii].data;
        for (i = 0; i < nc; i++) {
            spnm = pn + i * nr;
            if (is_processor(spnm, "plugin", &n)) {
                num_cp++;
            } else if (is_processor(spnm, "chain", &n) || is_processor(spnm, "bank", &n)) {
                num_cp += count_plugins(lvl, spnm);
            }
        }
    }

    for (i = 0; i < num_cp; i++) {
        fprintf(fh, "extern void *cp_%d[NPTR];\n", i);
        fprintf(fc, "void *cp_%d[NPTR];\n", i);
    }
    fprintf(fc, "\n");

    fprintf(fc, "void firmware_prepare(void) {\n");
    ii = var_list_index(lvl, "process");
    if (ii >= 0) {
        nr = lvl[ii].rows;
        nc = lvl[ii].cols;
        pn = (char *)lvl[ii].data;
        for (i = 0; i < nc; i++) {
            spnm = pn + i * nr;
            if (is_processor(spnm, "plugin", &n)) {
                generate_plugin(lvl, spnm, n, fc, fh);
            } else if (is_processor(spnm, "chain", &n)) {
                generate_chain(lvl, spnm, fc, fh);
            } else if (is_processor(spnm, "bank", &n)) {
                generate_bank(lvl, spnm, fc, fh);
            }
        }
    }
    fprintf(fc, "}\n\n");

    fprintf(fc, "void firmware_process(float *x, float *y, int cs) {\n");
    fprintf(fc, "    float *xx = x;\n");
    fprintf(fc, "    float *yy = y;\n");
    fprintf(fc, "    (void)xx;\n");
    cp_index = 0;

    ii = var_list_index(lvl, "process");
    if (ii >= 0) {
        nr = lvl[ii].rows;
        nc = lvl[ii].cols;
        pn = (char *)lvl[ii].data;
        for (i = 0; i < nc; i++) {
            spnm = pn + i * nr;
            if (is_processor(spnm, "plugin", &n)) {
                generate_plugin_process(lvl, spnm, n, fc);
            } else if (is_processor(spnm, "chain", &n)) {
                generate_chain_process(lvl, spnm, fc);
            } else if (is_processor(spnm, "bank", &n)) {
                generate_bank_process(lvl, spnm, fc);
            }
        }
    }
    fprintf(fc, "    // Copy output\n");
    fprintf(fc, "    if (y != yy) memcpy(y, yy, (size_t)cs * sizeof(float));\n");
    fprintf(fc, "}\n\n");

    fprintf(fc, "void firmware_cleanup(void) {\n");
    for (i = 0; i < num_cp; i++) {
        fprintf(fc, "    cha_cleanup(cp_%d);\n", i);
    }
    fprintf(fc, "}\n");

    fprintf(fh, "\n#endif /* BTMHA_FIRMWARE_H */\n");

    fclose(fc);
    fclose(fh);
    printf("Exported Firmware C code to %s.c and %s.h\n", filename, filename);
}
