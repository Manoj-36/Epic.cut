// swift-tools-version: 5.10
// The iPhone and iPad app: a thin native shell around the web app. Built with xtool on Linux or Windows, see docs/ios.md.
import PackageDescription

let package = Package(
    name: "EpicCut",
    platforms: [.iOS(.v17), .macOS(.v13)], // macOS only so that the tests may run there too
    // xtool turns the one library product into the app.
    products: [.library(name: "EpicCut", targets: ["EpicCut"])],
    targets: [
        .target(name: "Shell"), // plain Swift without UIKit: tested on any computer
        .target(name: "EpicCut", dependencies: ["Shell"]),
        .testTarget(name: "ShellTests", dependencies: ["Shell"]),
    ]
)
