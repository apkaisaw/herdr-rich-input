import AppKit
import ImageIO
import UniformTypeIdentifiers

func writePNG(_ image: CGImage, to url: URL) throws {
    guard let destination = CGImageDestinationCreateWithURL(
        url as CFURL, UTType.png.identifier as CFString, 1, nil
    ) else { throw CocoaError(.fileWriteUnknown) }
    CGImageDestinationAddImage(destination, image, nil)
    guard CGImageDestinationFinalize(destination) else { throw CocoaError(.fileWriteUnknown) }
}

func captureImage(from clipboard: NSPasteboard, in directory: URL) throws -> String? {
    guard let data = clipboard.data(forType: .png) ?? clipboard.data(forType: .tiff) else {
        return nil
    }
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
          let preview = CGImageSourceCreateThumbnailAtIndex(source, 0, [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 1280
          ] as CFDictionary) else { throw CocoaError(.fileReadCorruptFile) }

    let files = FileManager.default
    try files.createDirectory(at: directory, withIntermediateDirectories: true,
                              attributes: [.posixPermissions: 0o700])
    let name = "screenshot-\(UUID().uuidString.lowercased())"
    let full = directory.appendingPathComponent("\(name).png")
    let thumb = directory.appendingPathComponent("\(name)-preview.png")
    do {
        try writePNG(image, to: full)
        try writePNG(preview, to: thumb)
        return name
    } catch {
        try? files.removeItem(at: full)
        try? files.removeItem(at: thumb)
        throw error
    }
}

guard CommandLine.arguments.count == 2 else { exit(2) }
if CommandLine.arguments[1] == "--language" {
    print(Locale.preferredLanguages.first ?? "en")
    exit(0)
}

do {
    let directory = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
    if let name = try captureImage(from: .general, in: directory) {
        print(name)
    }
} catch {
    fputs("\(error.localizedDescription)\n", stderr)
    exit(1)
}
