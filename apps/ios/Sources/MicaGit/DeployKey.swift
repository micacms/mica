import CryptoKit
import Foundation

/// An SSH key pair that is made on the device. The host gets only the public line.
public struct DeployKey: Sendable {
    private let key: Curve25519.Signing.PrivateKey

    public init() { key = .init() }
    public init(rawRepresentation: Data) throws { key = try .init(rawRepresentation: rawRepresentation) }

    /// The secret bytes, for the Keychain.
    public var rawRepresentation: Data { key.rawRepresentation }

    public var publicLine: String { "ssh-ed25519 \(publicBlob.base64EncodedString()) mica-iphone" }

    /// The private key in the OpenSSH format, which libssh2 reads from memory.
    var privatePEM: String {
        let pub = key.publicKey.rawRepresentation
        let check = withUnsafeBytes(of: UInt32.random(in: .min ... .max)) { Data($0) }
        var secret = check + check + field("ssh-ed25519") + field(pub) + field(key.rawRepresentation + pub) + field("mica-iphone")
        var pad: UInt8 = 1
        while secret.count % 8 != 0 {
            secret.append(pad)
            pad += 1
        }
        let blob =
            Data("openssh-key-v1\0".utf8) + field("none") + field("none") + field("")
            + number(1) + field(publicBlob) + field(secret)
        let body = blob.base64EncodedString(options: [.lineLength64Characters, .endLineWithLineFeed])
        return "-----BEGIN OPENSSH PRIVATE KEY-----\n\(body)\n-----END OPENSSH PRIVATE KEY-----\n"
    }

    private var publicBlob: Data { field("ssh-ed25519") + field(key.publicKey.rawRepresentation) }
    private func field(_ text: String) -> Data { field(Data(text.utf8)) }
    private func field(_ data: Data) -> Data { number(UInt32(data.count)) + data }
    private func number(_ value: UInt32) -> Data { withUnsafeBytes(of: value.bigEndian) { Data($0) } }
}
