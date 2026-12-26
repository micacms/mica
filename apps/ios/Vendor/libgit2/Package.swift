// swift-tools-version: 6.1

//===----------------------------------------------------------------------===//
//
// This source file is part of the swift-libgit2-base project.
//
// Copyright (c) Margins Technologies LLC.
//
//===----------------------------------------------------------------------===//

import PackageDescription

// The binaries are not in this repository. They come from one fixed commit of swift-libgit2, and each has a checksum.
let libraries = "https://raw.githubusercontent.com/swift-developer-tools/swift-libgit2/2c58c9b3d70168b5118d8020937e4e652c18be80/swift-libgit2-base/lib"

let package = Package(
    name: "swift-libgit2-base",
    platforms:
    [
        .iOS(.v15),
        .macOS(.v13)
    ],
    products:
    [
        .library(
            name:       "CLibgit2",
            targets:    ["CLibgit2"]
        ),
        // Not in the original: a command over SSH, for Git LFS.
        .library(
            name:       "CLibssh2",
            targets:    ["CLibssh2"]
        )
    ],
    targets:
    [
        .target(
            name: "CLibgit2",
            dependencies:
            [
                "libgit2",
                "libssh2",
                "libssl",
                "libcrypto"
            ]
        ),
        
        .target(
            name: "CLibssh2",
            dependencies:
            [
                "libssh2",
                "libssl",
                "libcrypto"
            ]
        ),
        
        .binaryTarget(
            name:   "libgit2",
            url:   "\(libraries)/libgit2.zip",
            checksum: "ce79659d81426d6ebfd49cb05a37b8792a8ea459276ed1fb69f09ca0b501f20b"
        ),
        
        .binaryTarget(
            name:   "libssh2",
            url:   "\(libraries)/libssh2.zip",
            checksum: "728ec284f5fb27ea71da85027e29314eb7d8aa6022ccee55e4f9f69ddec9bd74"
        ),
        
        .binaryTarget(
            name:   "libssl",
            url:   "\(libraries)/libssl.zip",
            checksum: "168aa8d3f299ab27bf8d3930f87f5b5883f3dfc3090e389c7bd030ede3052582"
        ),
        
        .binaryTarget(
            name:   "libcrypto",
            url:   "\(libraries)/libcrypto.zip",
            checksum: "c3bc28f0a252b60189e931540e1efaad7e3479e69b3fa9acf1d134835f9a1fb7"
        )
    ]
)
