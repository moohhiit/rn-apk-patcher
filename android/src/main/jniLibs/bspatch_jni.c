/*
 * bspatch_jni.c — JNI bridge between Java and the bspatch C library
 *
 * bspatch source (BSD licensed) must be placed alongside this file:
 *   bspatch.c, bspatch.h, and the bzip2/ folder
 *
 * Source: https://github.com/mendsley/bsdiff
 */

#include <jni.h>
#include "bspatch.h"

JNIEXPORT jint JNICALL
Java_com_rnApkPatcher_RnApkPatcherModule_nativeApplyBsPatch(
    JNIEnv *env, jobject thiz,
    jstring oldPath, jstring patchPath, jstring newPath)
{
    const char *old_p   = (*env)->GetStringUTFChars(env, oldPath,   NULL);
    const char *patch_p = (*env)->GetStringUTFChars(env, patchPath, NULL);
    const char *new_p   = (*env)->GetStringUTFChars(env, newPath,   NULL);

    int result = bspatch_main(old_p, new_p, patch_p);

    (*env)->ReleaseStringUTFChars(env, oldPath,   old_p);
    (*env)->ReleaseStringUTFChars(env, patchPath, patch_p);
    (*env)->ReleaseStringUTFChars(env, newPath,   new_p);

    return (jint)result;
}
