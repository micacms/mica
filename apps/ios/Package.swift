// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "MicaGit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "MicaContent", targets: ["MicaContent", "MicaPreview"])],
    dependencies: [
        .package(path: "Vendor/libgit2"),
        .package(url: "https://github.com/apple/swift-nio-ssh", from: "0.15.5"),
        .package(url: "https://github.com/apple/swift-nio", from: "2.80.0"),
    ],
    targets: [
        .target(
            name: "MicaGit",
            dependencies: [
                .product(name: "CLibgit2", package: "libgit2"), .product(name: "NIOSSH", package: "swift-nio-ssh"),
                .product(name: "NIOCore", package: "swift-nio"), .product(name: "NIOPosix", package: "swift-nio"),
            ]),
        .target(name: "MicaContent", dependencies: ["MicaGit"], resources: [.copy("Resources/mica.js")]),
        .target(name: "MicaPreview", dependencies: ["MicaContent"]),
        .executableTarget(name: "gitcheck", dependencies: ["MicaGit"], swiftSettings: [.defaultIsolation(MainActor.self)]),
        .executableTarget(name: "contentcheck", dependencies: ["MicaContent", "MicaGit"]),
        .executableTarget(name: "previewcheck", dependencies: ["MicaPreview", "MicaContent", "MicaGit"]),
    ],
    swiftLanguageModes: [.v6]
)
