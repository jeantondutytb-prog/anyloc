import SwiftUI

@main
struct AnylocApp: App {
    @ObservedObject private var auth = AuthService.shared
    @ObservedObject private var subscription = SubscriptionService.shared
    @Environment(\.scenePhase) private var scenePhase
    /// The launch check above already ran: skip the first "active" to avoid a double check.
    @State private var hasLaunched = false

    /// Debug-only: `-UIPreviewHome` opens the map without signing in, for simulator UI checks.
    private static var isUIPreview: Bool {
        #if DEBUG
        ProcessInfo.processInfo.arguments.contains("-UIPreviewHome")
        #else
        false
        #endif
    }

    /// Debug-only: `-UIPreviewSetup code` opens one screen of the iPhone setup.
    private static var previewedSetupPhase: OnDevicePairing.Phase? {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        guard let index = args.firstIndex(of: "-UIPreviewSetup"), index + 1 < args.count else { return nil }
        switch args[index + 1] {
        case "waiting": return .waiting
        case "code": return .code("482913")
        case "connecting": return .connecting
        case "done": return .done
        case "failed": return .failed("iPhone injoignable : allume le Wi-Fi, vérifie que le mode développeur est activé, puis réessaie.")
        default: return .idle
        }
        #else
        return nil
        #endif
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if let phase = Self.previewedSetupPhase {
                    PhoneSetupView(phase: phase)
                } else if Self.isUIPreview {
                    MainTabView()
                } else if !auth.isLoggedIn {
                    LoginView()
                } else if !subscription.hasAccess, let details = subscription.inactiveDetails {
                    SubscriptionExpiredView(details: details)
                } else {
                    MainTabView()
                }
            }
            .task {
                await auth.verifySession()
                if auth.isLoggedIn {
                    await subscription.refresh()
                }
                hasLaunched = true
            }
            .onChange(of: scenePhase) { _, phase in
                // A subscription can lapse while the app sits in the background for days.
                guard phase == .active, hasLaunched, auth.isLoggedIn else { return }
                Task {
                    await auth.verifySession()
                    if auth.isLoggedIn { await subscription.refresh() }
                }
            }
            .onChange(of: auth.isLoggedIn) { _, loggedIn in
                if loggedIn {
                    Task { await subscription.refresh() }
                } else {
                    subscription.reset()
                }
            }
        }
    }
}
