// swift-tools-version: 6.1
import PackageDescription

/// libgit2, built from its source. `scripts/libgit2.sh` puts that into `upstream`, at one fixed commit.
let package = Package(
    name: "libgit2",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "CLibgit2", targets: ["CLibgit2", "CMicaTransport"])],
    targets: [
        .target(
            name: "CLibgit2",
            path: "upstream",
            exclude: [
                "src/util/CMakeLists.txt", "src/util/git2_features.h.in", "src/util/win32", "src/util/hash/openssl.c", "src/util/hash/mbedtls.c",
                "src/util/hash/win32.c", "src/util/hash/common_crypto.c", "src/libgit2/CMakeLists.txt", "src/libgit2/git2.rc", "src/libgit2/config.cmake.in",
                "src/libgit2/experimental.h.in", "deps/xdiff/CMakeLists.txt", "deps/llhttp/CMakeLists.txt", "deps/llhttp/LICENSE-MIT",
            ],
            sources: ["src/libgit2", "src/util", "deps/xdiff", "deps/llhttp"],
            publicHeadersPath: "include",
            cSettings: [
                .headerSearchPath("../config"), .headerSearchPath("src/libgit2"), .headerSearchPath("src/util"), .headerSearchPath("deps/xdiff"),
                .headerSearchPath("deps/llhttp"),
                .define("SHA1DC_NO_STANDARD_INCLUDES", to: "1"), .define("SHA1DC_CUSTOM_INCLUDE_SHA1_C", to: "\"git2_util.h\""),
                .define("SHA1DC_CUSTOM_INCLUDE_UBC_CHECK_C", to: "\"git2_util.h\""),
                // Not our code, so no warnings. And a module of the system brings a `struct entry` that collides with the one of xdiff.
                .unsafeFlags(["-w", "-fno-modules"]),
            ],
            linkerSettings: [.linkedLibrary("z"), .linkedLibrary("iconv")]
        ),
        .target(name: "CMicaTransport", dependencies: ["CLibgit2"], path: "transport"),
    ]
)
