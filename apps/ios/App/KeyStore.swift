import Foundation
import MicaGit
import Security

/// Keeps the deploy keys in the Keychain of this device, one for each project: GitHub accepts a key for one project only.
/// They are not in a backup and do not sync.
enum KeyStore {
    /// The one key from the time of one website. Only the project that used it can take it.
    private static let old = "deploy-key"

    private static func item(_ account: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "mica-iphone", kSecAttrAccount: account]
    }

    static func key(for address: Address, takesOld: Bool = false) throws -> DeployKey {
        let account = address.text.lowercased()
        if let key = try read(account) { return key }
        if takesOld {
            let moved = SecItemUpdate(item(old) as CFDictionary, [kSecAttrAccount: account] as CFDictionary)
            if moved == errSecSuccess, let key = try read(account) { return key }
            guard moved == errSecItemNotFound else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(moved)) }
        }
        let key = DeployKey()
        let added = SecItemAdd(item(account).merging([
            kSecValueData: key.rawRepresentation,
            kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        ]) { $1 } as CFDictionary, nil)
        guard added == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(added)) }
        return key
    }

    private static func read(_ account: String) throws -> DeployKey? {
        var found: CFTypeRef?
        let status = SecItemCopyMatching(item(account).merging([kSecReturnData: true]) { $1 } as CFDictionary, &found)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = found as? Data else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
        return try DeployKey(rawRepresentation: data)
    }
}
