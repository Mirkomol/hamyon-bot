/* hamyon-asr: stdin'dan 16 kHz mono float32 ovozni o'qib, matnini stdout'ga chiqaradi.
 * Ishlatilishi: hamyon-asr <model.tzf> <silero_vad.onnx> <til>
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tinyasr.h"

/* tinyasr_file_next qaytargan JSON massividagi "text" qiymatlarini chiqaradi. */
static void print_texts(const char *json) {
    const char *p = json;
    while ((p = strstr(p, "\"text\":\"")) != NULL) {
        for (p += 8; *p && *p != '"'; p++) {
            if (*p == '\\' && p[1]) {
                p++;
                putchar(*p == 'n' || *p == 't' ? ' ' : *p);
            } else {
                putchar(*p);
            }
        }
        putchar(' ');
    }
}

static void drain(tinyasr_file *file) {
    const char *json;
    while ((json = tinyasr_file_next(file)) != NULL) print_texts(json);
}

int main(int argc, char **argv) {
    char error[512] = "";
    float buffer[16000];
    size_t n;

    if (argc != 4) {
        fprintf(stderr, "usage: hamyon-asr <model.tzf> <vad.onnx> <lang>\n");
        return 2;
    }
    tinyasr_models *models = tinyasr_load_file(argv[1], argv[2], error, sizeof error);
    if (models == NULL) {
        fprintf(stderr, "model: %s\n", error);
        return 1;
    }
    tinyasr_set_threads(models, 4);
    tinyasr_file *file = tinyasr_file_new(models, argv[3], 0, error, sizeof error);
    if (file == NULL) {
        fprintf(stderr, "session: %s\n", error);
        tinyasr_free(models);
        return 1;
    }
    while ((n = fread(buffer, sizeof(float), 16000, stdin)) > 0) {
        tinyasr_file_push(file, buffer, n);
        drain(file);
    }
    tinyasr_file_finish(file);
    drain(file);
    putchar('\n');
    tinyasr_file_free(file);
    tinyasr_free(models);
    return 0;
}
