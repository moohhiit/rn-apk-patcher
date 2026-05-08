cmake_minimum_required(VERSION 3.18.1)
project("bspatch")

add_library(bspatch SHARED
    src/main/jniLibs/bspatch_jni.c
    src/main/jniLibs/bspatch.c
    src/main/jniLibs/bzip2/blocksort.c
    src/main/jniLibs/bzip2/huffman.c
    src/main/jniLibs/bzip2/crctable.c
    src/main/jniLibs/bzip2/randtable.c
    src/main/jniLibs/bzip2/compress.c
    src/main/jniLibs/bzip2/decompress.c
    src/main/jniLibs/bzip2/bzlib.c
)

find_library(log-lib log)
target_link_libraries(bspatch ${log-lib})
target_include_directories(bspatch PRIVATE
    src/main/jniLibs
    src/main/jniLibs/bzip2
)
