import CryptoKit
import Foundation
import NIOSSH

/// An SSH key pair that is made on the device. The host gets only the public line.
public struct DeployKey: Sendable {
    private let key: Curve25519.Signing.PrivateKey

    public init() { key = .init() }
    public init(rawRepresentation: Data) throws { key = try .init(rawRepresentation: rawRepresentation) }

    /// The secret bytes, for the Keychain.
    public var rawRepresentation: Data { key.rawRepresentation }

    public var publicLine: String { "ssh-ed25519 \(publicBlob.base64EncodedString()) mica-iphone" }

    var shellKey: NIOSSHPrivateKey { NIOSSHPrivateKey(ed25519Key: key) }

    private var publicBlob: Data { field("ssh-ed25519") + field(key.publicKey.rawRepresentation) }
    private func field(_ text: String) -> Data { field(Data(text.utf8)) }
    private func field(_ data: Data) -> Data { number(UInt32(data.count)) + data }
    private func number(_ value: UInt32) -> Data { withUnsafeBytes(of: value.bigEndian) { Data($0) } }
}
