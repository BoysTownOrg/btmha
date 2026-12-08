from setuptools import setup, Extension
import sys
import os

sources = [
    'python_api.c',
    'btmha.c',
    'eval.c',
    'optimize.c',
    'state.c',
    'interactive.c',
    'var_list.c',
    'process.c',
    'stream.c',
    'export_firmware.c',
    'gr_headless.c',
    'metrics.c',
]

include_dirs = ['/usr/local/include']
chapro_lib = '../chapro/libchapro.a' if os.path.exists('../chapro/libchapro.a') else '/usr/local/lib/libchapro.a'
extra_objects = ['libbtmha.a', chapro_lib]

define_macros = [('BTMHA_LIB', None)]
extra_compile_args = []
if sys.platform == 'darwin':
    extra_objects.extend(['/usr/local/lib/libsigpro.a', '/usr/local/lib/libarsc.a'])
    extra_link_args = ['-lz']
    extra_compile_args = ['-std=gnu11']
    define_macros.extend([('MAC', None), ('linux', None), ('ALSA', None), ('ANSI_C', None)])
elif sys.platform.startswith('linux'):
    extra_link_args = ['-lsigpro', '-larsc', '-lasound', '-lz', '-lm']
    extra_compile_args = ['-std=gnu11']
    define_macros.extend([('linux', None), ('ALSA', None), ('ANSI_C', None)])
else:
    extra_link_args = ['-lsigpro', '-larsc', '-lz']

module = Extension('btmha',
                   sources=sources,
                   include_dirs=include_dirs,
                   extra_objects=extra_objects,
                   extra_compile_args=extra_compile_args,
                   extra_link_args=extra_link_args,
                   define_macros=define_macros)

setup(name='btmha',
      version='1.0',
      description='BTMHA Python API',
      ext_modules=[module])
