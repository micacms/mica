// swift-tools-version: 6.1
import PackageDescription

let package = Package(
    name: "MicaGit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "MicaContent", targets: ["MicaContent"])],
    dependencies: [.package(name: "swift-libgit2-base", path: "Vendor/libgit2")],
    targets: [
        .target(name: "MicaGit", dependencies: [.product(name: "CLibgit2", package: "swift-libgit2-base"), .product(name: "CLibssh2", package: "swift-libgit2-base")]),
        .target(name: "MicaContent", dependencies: ["MicaGit"], resources: [.copy("Resources/mica.js")]),
        .executableTarget(name: "gitcheck", dependencies: ["MicaGit"]),
        .executableTarget(name: "contentcheck", dependencies: ["MicaContent", "MicaGit"]),
    ],
    swiftLanguageModes: [.v5]
)
