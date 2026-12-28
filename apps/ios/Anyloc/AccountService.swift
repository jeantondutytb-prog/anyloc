import Foundation

struct AccountDetails: Decodable {
    let planId: String?
    let planName: String?
    let hasActiveSubscription: Bool
    let isAdmin: Bool
    let isClipper: Bool
    let canManageBilling: Bool
    let cancelsAt: String?

    /// Paid once: there is nothing to cancel.
    private static let oneTimePlans: Set<String> = ["lifetime"]

    var canCancel: Bool {
        hasActiveSubscription && canManageBilling && !isAdmin && !isClipper && !Self.oneTimePlans.contains(planId ?? "")
    }

    var endDate: String? { cancelsAt.flatMap(Self.day) }

    /// "2027-03-03T10:00:00.000Z" → "3 mars 2027".
    static func day(_ iso: String) -> String? {
        let parser = ISO8601DateFormatter()
        parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let date = parser.date(from: iso) else { return nil }
        return date.formatted(.dateTime.day().month(.wide).year().locale(Locale(identifier: "fr_FR")))
    }
}

/// The subscription, read and changed through the same routes as "Mon compte" on the website.
@MainActor
final class AccountService: ObservableObject {
    @Published private(set) var details: AccountDetails?
    @Published private(set) var hasFailed = false

    struct Failure: LocalizedError {
        let errorDescription: String?
    }

    private struct Offer: Decodable { let eligible: Bool; let label: String? }
    private struct Cancelled: Decodable { let cancelsAt: String? }
    private struct Portal: Decodable { let url: URL }
    private struct ServerError: Decodable { let error: String? }
    private struct Empty: Decodable {}

    /// Debug-only: `-UIPreviewSettings` opens the settings on a made-up subscriber and never calls the website.
    static var isPreview: Bool { opensSettings && !ProcessInfo.processInfo.arguments.contains("-RealAccount") }

    /// Debug-only: add `-RealAccount` to open them on the signed-in account.
    static var opensSettings: Bool {
        #if DEBUG
        ProcessInfo.processInfo.arguments.contains("-UIPreviewSettings")
        #else
        false
        #endif
    }

    func load() async {
        if Self.isPreview {
            details = AccountDetails(planId: "annual", planName: "1 an", hasActiveSubscription: true, isAdmin: false,
                                     isClipper: false, canManageBilling: true, cancelsAt: details?.cancelsAt)
            return
        }
        do {
            details = try await call("account")
            hasFailed = false
        } catch {
            hasFailed = details == nil
        }
    }

    /// The one-time discount the website also shows before a cancellation.
    func retentionOffer() async -> String? {
        if Self.isPreview { return "-50 % sur ton prochain renouvellement" }
        let offer: Offer? = try? await call("subscription/retention-offer", timeout: 6)
        return offer?.eligible == true ? offer?.label : nil
    }

    func acceptOffer() async throws {
        if Self.isPreview { return }
        let _: Empty = try await call("subscription/retention-offer", method: "POST")
    }

    /// Stops the renewal; the access stays until the returned day.
    func cancel() async throws {
        if Self.isPreview {
            details = AccountDetails(planId: "annual", planName: "1 an", hasActiveSubscription: true, isAdmin: false,
                                     isClipper: false, canManageBilling: true, cancelsAt: "2027-09-14T10:00:00.000Z")
            return
        }
        let result: Cancelled = try await call("subscription/cancel", method: "POST")
        if let d = details {
            details = AccountDetails(planId: d.planId, planName: d.planName, hasActiveSubscription: d.hasActiveSubscription,
                                     isAdmin: d.isAdmin, isClipper: d.isClipper, canManageBilling: d.canManageBilling,
                                     cancelsAt: result.cancelsAt)
        }
        await load()
    }

    func resume() async throws {
        if Self.isPreview { details = nil } else {
            let _: Empty = try await call("subscription/resume", method: "POST")
        }
        await load()
    }

    /// Stripe's own page, to change the card.
    func cardPage() async throws -> URL {
        let portal: Portal = try await call("stripe/billing-portal", method: "POST", body: ["flow": "payment_method"])
        return portal.url
    }

    private func call<T: Decodable>(_ path: String, method: String = "GET", body: [String: String]? = nil,
                                    timeout: TimeInterval = 25, isRetry: Bool = false) async throws -> T {
        guard let session = AuthService.shared.session else { throw Failure(errorDescription: "Reconnecte-toi, puis réessaie.") }
        var request = URLRequest(url: URL(string: "https://www.anyloc.io/api/\(path)")!, timeoutInterval: timeout)
        request.httpMethod = method
        request.setValue("Bearer \(session.accessToken)", forHTTPHeaderField: "Authorization")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }

        let data: Data
        let status: Int
        do {
            let (received, response) = try await URLSession.shared.data(for: request)
            data = received
            status = (response as? HTTPURLResponse)?.statusCode ?? 0
        } catch {
            throw Failure(errorDescription: "Pas de connexion. Vérifie internet, puis réessaie.")
        }

        // Refused before anything was done: the session may just need a refresh.
        if status == 401, !isRetry {
            await AuthService.shared.verifySession()
            return try await call(path, method: method, body: body, timeout: timeout, isRetry: true)
        }
        guard status == 200 else {
            AppErrorReporter.report("account/\(path)", message: "HTTP \(status)", context: ["http_status": status])
            let message = (try? JSONDecoder().decode(ServerError.self, from: data))?.error
            throw Failure(errorDescription: message ?? "Ça n'a pas marché. Réessaie dans un instant.")
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}
