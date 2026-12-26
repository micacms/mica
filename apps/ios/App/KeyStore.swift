import Foundation
import MicaGit
import Security

/// Keeps the deploy key in the Keychain of this device. It is not in a backup and does not sync.
enum KeyStore {
    private static let item: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword,
        kSecAttrService: "mica-iphone",
        kSecAttrAccount: "deploy-key",
    ]

    static func key() throws -> DeployKey {
        var found: CFTypeRef?
        let status = SecItemCopyMatching(item.merging([kSecReturnData: true]) { $1 } as CFDictionary, &found)
        if status == errSecSuccess, let data = found as? Data { return try DeployKey(rawRepresentation: data) }
        guard status == errSecItemNotFound else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
        let key = DeployKey()
        let added = SecItemAdd(item.merging([
            kSecValueData: key.rawRepresentation,
            kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        ]) { $1 } as CFDictionary, nil)
        guard added == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(added)) }
        return key
    }
}
