/* What CMake finds out for iOS and macOS. No HTTPS and no SSH: the app brings its own connection (transport/). */
#ifndef INCLUDE_features_h__
#define INCLUDE_features_h__

#include <TargetConditionals.h>

#define GIT_THREADS 1
#define GIT_ARCH_64 1
#define GIT_USE_ICONV 1
#define GIT_USE_NSEC 1
#define GIT_USE_STAT_MTIMESPEC 1
#define GIT_USE_FUTIMENS 1
#if TARGET_OS_OSX
#define GIT_REGEX_REGCOMP_L 1
#else
#define GIT_REGEX_REGCOMP 1
#endif
#define GIT_QSORT_BSD 1
#define GIT_HTTPPARSER_BUILTIN 1
#define GIT_SHA1_COLLISIONDETECT 1
#define GIT_SHA256_BUILTIN 1
#define GIT_COMPRESSION_ZLIB 1
#define GIT_RAND_GETLOADAVG 1
#define GIT_IO_POLL 1

#endif
