#ifndef PROCESS_H
#define PROCESS_H

#include "btmha.h"

int process_config(VAR *lvl, char *p, int quiet);
void process_cleanup(void);
void process_init(void);
void process_show(VAR *ovl, char *p, char *msg);
void process_prepare(STA *state, VAR *ovl, MHA *mha, char *prp, int *t_c, char *msg);
int is_processor(char *s, char *p, int *c);

int optimize_config(VAR *ovl, char *line);
void optimize_show(VAR *, char *);
void do_export_firmware(VAR *lvl, char *filename);
char* process_plugin_name(int pn);
VAR* process_get_pvl(void);
void optimize_plugin(I_O *iop, STA *stp, VAR *ovl, int nov, double t, char *msg);
void plugin_config(VAR *lvl, char *p, char *plug, int n);
void plugin_show(char mesg_type, char *line, char *p, int n);

#endif /* PROCESS_H */
