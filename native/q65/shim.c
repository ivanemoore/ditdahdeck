// The few C library pieces WSJT-X's Q65 codec needs, for WebAssembly: a bump allocator (the codec allocates once),
// memcpy/memset, and math from JavaScript.
typedef unsigned long size_t;
extern unsigned char __heap_base;
static unsigned long top = 0;
void *malloc(size_t n) {
  if (!top) top = (unsigned long)&__heap_base;
  top = (top + 15) & ~15UL;
  void *p = (void *)top;
  top += n;
  unsigned long have = __builtin_wasm_memory_size(0) * 65536UL;
  if (top > have) __builtin_wasm_memory_grow(0, (top - have + 65535) / 65536);
  return p;
}
void free(void *p) { (void)p; }
void *memcpy(void *d, const void *s, size_t n) { unsigned char *a = d; const unsigned char *b = s; while (n--) *a++ = *b++; return d; }
void *memset(void *d, int c, size_t n) { unsigned char *a = d; while (n--) *a++ = (unsigned char)c; return d; }
int printf(const char *f, ...) { (void)f; return 0; }
void exit(int c) { (void)c; __builtin_trap(); }
float sqrtf(float x) { return __builtin_sqrtf(x); }
double sqrt(double x) { return __builtin_sqrt(x); }
float fabsf(float x) { return __builtin_fabsf(x); }
double fabs(double x) { return __builtin_fabs(x); }
