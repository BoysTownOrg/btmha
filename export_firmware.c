// export_firmware.c - Code generator for zero-code BTMHA firmware export

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "btmha.h"
#include "var_list.h"
#include "process.h"

// Forward declarations
static void generate_chain(VAR *lvl, char *p, FILE *fc, FILE *fh);
static void generate_bank(VAR *lvl, char *p, FILE *fc, FILE *fh);
static void generate_plugin(VAR *lvl, char *p, int pn, FILE *fc, FILE *fh);
static void generate_plugin_process(VAR *lvl, char *p, int pn, FILE *fc);
static void generate_chain_process(VAR *lvl, char *p, FILE *fc);
static void generate_bank_process(VAR *lvl, char *p, FILE *fc);

static int cp_index = 0;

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
export_f8a_prop(VAR *pvl, FILE *fc, const char *prefix, int index, const char *propname, const char *varname)
{
    int ii, nn, j;
    double *f8a;
    
    ii = var_list_index(pvl, (char *)varname);
    if (ii >= 0 && pvl[ii].dtyp == SP_DTYP_F8) {
        nn = pvl[ii].rows * pvl[ii].cols;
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
generate_plugin(VAR *lvl, char *p, int pn, FILE *fc, FILE *fh)
{
    char *name;
    VAR *pvl;

    name = process_plugin_name(pn);
    plugin_config(lvl, p, "plugin", pn); // populate pvl with current plugin variables
    pvl = process_get_pvl();
    
    fprintf(fc, "    // Plugin: %s (%s)\n", p, name);

    if (strcmp(name, "agc") == 0) {
        fprintf(fc, "    CHA_DSL dsl_%d = {0};\n", cp_index);
        export_f8n_prop(pvl, fc, "dsl", cp_index, "attack", "dsl_attack");
        export_f8n_prop(pvl, fc, "dsl", cp_index, "release", "dsl_release");
        export_f8n_prop(pvl, fc, "dsl", cp_index, "maxdB", "dsl_maxdB");
        export_i4n_prop(pvl, fc, "dsl", cp_index, "ear", "dsl_ear");
        export_i4n_prop(pvl, fc, "dsl", cp_index, "nchannel", "nchan");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "cross_freq", "cross_freq");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "tkgain", "dsl_tkgain");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "tk", "dsl_tk");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "cr", "dsl_cr");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "bolt", "dsl_bolt");
        
        fprintf(fc, "    CHA_WDRC wdrc_%d = {0};\n", cp_index);
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "attack", "agc_attack");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "release", "agc_release");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "maxdB", "agc_maxdB");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "tkgain", "agc_tkgain");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "tk", "agc_tk");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "cr", "agc_cr");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "bolt", "agc_bolt");
        
        fprintf(fc, "    cha_agc_prepare(cp_%d, &dsl_%d, &wdrc_%d);\n", cp_index, cp_index, cp_index);
        
    } else if (strcmp(name, "afc") == 0) {
        fprintf(fc, "    CHA_AFC afc_%d = {0};\n", cp_index);
        export_f8n_prop(pvl, fc, "afc", cp_index, "rho", "afc_rho");
        export_f8n_prop(pvl, fc, "afc", cp_index, "eps", "afc_eps");
        export_f8n_prop(pvl, fc, "afc", cp_index, "mu", "afc_mu");
        export_f8n_prop(pvl, fc, "afc", cp_index, "fbg", "afc_fbg");
        export_f8n_prop(pvl, fc, "afc", cp_index, "hdel", "afc_hdel");
        export_i4n_prop(pvl, fc, "afc", cp_index, "afl", "afc_afl");
        export_i4n_prop(pvl, fc, "afc", cp_index, "sqm", "afc_sqm");
        
        fprintf(fc, "    cha_afc_prepare(cp_%d, &afc_%d);\n", cp_index, cp_index);
        
    } else if (strcmp(name, "firfb") == 0 || strcmp(name, "iirfb") == 0 || strcmp(name, "cfirfb") == 0 || strcmp(name, "ciirfb") == 0) {
        fprintf(fc, "    double cf_%d[10];\n", cp_index);
        export_f8a_prop(pvl, fc, "cf", cp_index, "", "cross_freq");
        fprintf(fc, "    cha_%s_prepare(cp_%d, cf_%d, %d, %f, 256, 0, %d);\n", 
                name, cp_index, cp_index, 
                var_list_i4n(pvl, "nchan"), 
                var_list_f8n(lvl, "srate"),
                var_list_i4n(lvl, "chunk"));
                
    } else if (strcmp(name, "gha") == 0) {
        // GHA needs afc, agc, and cross_freq configured internally, it's essentially a wrapper.
        fprintf(fc, "    CHA_DSL dsl_%d = {0};\n", cp_index);
        export_f8n_prop(pvl, fc, "dsl", cp_index, "attack", "dsl_attack");
        export_f8n_prop(pvl, fc, "dsl", cp_index, "release", "dsl_release");
        export_f8n_prop(pvl, fc, "dsl", cp_index, "maxdB", "dsl_maxdB");
        export_i4n_prop(pvl, fc, "dsl", cp_index, "ear", "dsl_ear");
        export_i4n_prop(pvl, fc, "dsl", cp_index, "nchannel", "nchan");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "cross_freq", "cross_freq");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "tkgain", "dsl_tkgain");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "tk", "dsl_tk");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "cr", "dsl_cr");
        export_f8a_prop(pvl, fc, "dsl", cp_index, "bolt", "dsl_bolt");
        
        fprintf(fc, "    CHA_WDRC wdrc_%d = {0};\n", cp_index);
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "attack", "agc_attack");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "release", "agc_release");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "maxdB", "agc_maxdB");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "tkgain", "agc_tkgain");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "tk", "agc_tk");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "cr", "agc_cr");
        export_f8n_prop(pvl, fc, "wdrc", cp_index, "bolt", "agc_bolt");
        
        fprintf(fc, "    CHA_AFC afc_%d = {0};\n", cp_index);
        export_f8n_prop(pvl, fc, "afc", cp_index, "rho", "afc_rho");
        export_f8n_prop(pvl, fc, "afc", cp_index, "eps", "afc_eps");
        export_f8n_prop(pvl, fc, "afc", cp_index, "mu", "afc_mu");
        export_f8n_prop(pvl, fc, "afc", cp_index, "fbg", "afc_fbg");
        export_f8n_prop(pvl, fc, "afc", cp_index, "hdel", "afc_hdel");
        export_i4n_prop(pvl, fc, "afc", cp_index, "afl", "afc_afl");
        export_i4n_prop(pvl, fc, "afc", cp_index, "sqm", "afc_sqm");

        fprintf(fc, "    cha_gha_prepare(cp_%d, &dsl_%d, &wdrc_%d, &afc_%d);\n", cp_index, cp_index, cp_index, cp_index);
    } else if (strcmp(name, "icmp") == 0) {
        fprintf(fc, "    // ICMP prepare\n");
        fprintf(fc, "    double cf_%d[10];\n", cp_index);
        export_f8a_prop(pvl, fc, "cf", cp_index, "", "cross_freq");
        fprintf(fc, "    cha_icmp_prepare(cp_%d, cf_%d, %d, %f, %d);\n", 
                cp_index, cp_index, 
                var_list_i4n(pvl, "nchan"), 
                var_list_f8n(lvl, "srate"),
                var_list_i4n(lvl, "chunk"));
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

    name = process_plugin_name(pn);
    
    if (strcmp(name, "agc") == 0) {
        fprintf(fc, "    cha_agc_input(cp_%d, xx, yy, cs);\n", cp_index);
        fprintf(fc, "    xx = yy;\n");
        fprintf(fc, "    cha_agc_channel(cp_%d, xx, yy, cs);\n", cp_index);
        fprintf(fc, "    xx = yy;\n");
        fprintf(fc, "    cha_agc_output(cp_%d, xx, yy, cs);\n", cp_index);
        fprintf(fc, "    xx = yy;\n");
    } else if (strcmp(name, "afc") == 0 || strcmp(name, "gha") == 0 || strcmp(name, "icmp") == 0) {
        fprintf(fc, "    cha_%s_process(cp_%d, xx, yy, cs);\n", name, cp_index);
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
    fprintf(fh, "void firmware_process(float *x, float *y, int cs);\n\n");

    fprintf(fc, "// Generated by BTMHA Firmware Export\n");
    fprintf(fc, "#include \"%s\"\n\n", fname_h);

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
        fprintf(fh, "extern void *cp_%d[10];\n", i);
        fprintf(fc, "void *cp_%d[10];\n", i);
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

    // Generate firmware process function
    fprintf(fc, "void firmware_process(float *x, float *y, int cs) {\n");
    fprintf(fc, "    float *xx = x;\n");
    fprintf(fc, "    float *yy = y;\n");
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
    fprintf(fc, "    memcpy(y, yy, cs * sizeof(float));\n");
    fprintf(fc, "}\n");

    fprintf(fh, "\n#endif /* BTMHA_FIRMWARE_H */\n");

    fclose(fc);
    fclose(fh);
    printf("Exported Firmware C code to %s.c and %s.h\n", filename, filename);
}
