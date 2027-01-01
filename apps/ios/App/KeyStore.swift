import Foundation
import MicaGit
import Security

/// Keeps the deploy keys in the Keychain of this device, one for each project: GitHub accepts a key for one project only. And the access of the person who signed in.
/// They are not in a backup and do not sync.
enum KeyStore {
    private static func item(_ account: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "mica-iphone", kSecAttrAccount: account]
    }

    static func key(for address: Address) throws -> DeployKey {
        let account = address.text.lowercased()
        if let key = try read(account) { return key }
        let key = DeployKey()
        try add(key.rawRepresentation, account)
        return key
    }

    /// Of GitHub. A project has a slash in its name, so this is another one.
    private static let person = "github.com"
    static func token() throws -> String? { try data(person).map { String(decoding: $0, as: UTF8.self) } }
    static func setToken(_ token: String?) throws {
        let removed = SecItemDelete(item(person) as CFDictionary)
        guard removed == errSecSuccess || removed == errSecItemNotFound else { throw error(removed) }
        guard let token else { return }
        try add(Data(token.utf8), person)
    }

    private static func error(_ status: OSStatus) -> NSError { NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }

    private static func add(_ data: Data, _ account: String) throws {
        // The app sends what waits also when iOS starts it on a locked phone.
        let facts: [CFString: Any] = [kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        let added = SecItemAdd(item(account).merging(facts) { $1 } as CFDictionary, nil)
        guard added == errSecSuccess else { throw error(added) }
    }

    private static func read(_ account: String) throws -> DeployKey? { try data(account).map(DeployKey.init(rawRepresentation:)) }

    private static func data(_ account: String) throws -> Data? {
        var found: CFTypeRef?
        let status = SecItemCopyMatching(item(account).merging([kSecReturnData: true]) { $1 } as CFDictionary, &found)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = found as? Data else { throw error(status) }
        return data
    }
}
