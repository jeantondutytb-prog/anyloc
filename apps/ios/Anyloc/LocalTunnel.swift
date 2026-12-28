import Foundation
import NetworkExtension

/// Turns Anyloc's own loopback VPN on and off (see AnylocTunnel). It replaces
/// LocalDevVPN, which left the App Store in December 2026.
@MainActor
final class LocalTunnel {
    static let shared = LocalTunnel()

    enum Failure: LocalizedError {
        case notAllowed
        case didNotStart(String)

        var errorDescription: String? {
            switch self {
            case .notAllowed:
                return "Anyloc a besoin de ton accord : réessaie et touche « Autoriser »."
            case .didNotStart(let detail):
                return "La connexion locale n'a pas démarré (\(detail)). Coupe tes autres VPN, puis réessaie."
            }
        }
    }

    private var manager: NETunnelProviderManager?
    private static let startTimeout: TimeInterval = 10

    private init() {}

    /// Returns once 10.7.0.1 is routed. The first time, iOS asks the user to
    /// allow the VPN; with `mayAsk` false, nothing is shown and it throws.
    func start(mayAsk: Bool) async throws {
        do {
            try await connect(mayAsk: mayAsk)
        } catch {
            // The user may have deleted the VPN in Settings: look it up again next time.
            manager = nil
            throw error
        }
    }

    private func connect(mayAsk: Bool) async throws {
        let manager = try await loadManager(mayAsk: mayAsk)
        if manager.connection.status == .connected { return }

        if !manager.isEnabled {
            // Another VPN app took over since: selecting ours again asks nothing.
            manager.isEnabled = true
            try await manager.saveToPreferences()
            try await manager.loadFromPreferences()
        }
        do {
            try manager.connection.startVPNTunnel()
        } catch {
            throw Failure.didNotStart(error.localizedDescription)
        }

        let end = Date().addingTimeInterval(Self.startTimeout)
        while manager.connection.status != .connected {
            guard Date() < end else { throw Failure.didNotStart("statut \(manager.connection.status.rawValue)") }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
    }

    func stop() {
        manager?.connection.stopVPNTunnel()
    }

    private func loadManager(mayAsk: Bool) async throws -> NETunnelProviderManager {
        if let manager { return manager }
        if let saved = try await NETunnelProviderManager.loadAllFromPreferences().first {
            manager = saved
            return saved
        }
        guard mayAsk else { throw Failure.notAllowed }

        let config = NETunnelProviderProtocol()
        config.providerBundleIdentifier = "\(Bundle.main.bundleIdentifier ?? "io.anyloc.app").tunnel"
        config.serverAddress = "Cet iPhone"
        let created = NETunnelProviderManager()
        created.protocolConfiguration = config
        created.localizedDescription = "Anyloc"
        created.isEnabled = true
        do {
            try await created.saveToPreferences()
        } catch let error as NEVPNError where error.code == .configurationReadWriteFailed {
            throw Failure.notAllowed
        }
        // A freshly saved configuration can't start until it is read back.
        try await created.loadFromPreferences()
        manager = created
        return created
    }
}
