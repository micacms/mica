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

    public var publicLine: String { "\(String(openSSHPublicKey: shellKey.publicKey)) mica-iphone" }

    var shellKey: NIOSSHPrivateKey { NIOSSHPrivateKey(ed25519Key: key) }
}
