import SafariServices
import SwiftUI

/// Everything one can do with the iPhone and the subscription, said in plain words, on one screen.
struct SettingsView: View {
    private enum Page: Identifiable {
        case newPhone, cancel, card(URL), journal(URL)

        var id: String {
            switch self {
            case .newPhone: return "newPhone"
            case .cancel: return "cancel"
            case .card: return "card"
            case .journal: return "journal"
            }
        }
    }

    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var auth = AuthService.shared
    @ObservedObject private var subscription = SubscriptionService.shared
    @StateObject private var account = AccountService()
    @AppStorage(FilmingMode.key) private var filmingMode = false
    @State private var page: Page?
    @State private var showSetup = false
    @State private var isPaired = OnDeviceLocationService.shared.hasPairing
    @State private var confirmsLogout = false
    @State private var busyRow: String?
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 4) {
                header

                section("Mon iPhone")
                row(isPaired ? "Reconnecter cet iPhone" : "Connecter cet iPhone",
                    isPaired ? "Si ta position ne change plus" : "À faire une seule fois, sans ordi",
                    symbol: "iphone", isOn: !isPaired) { showSetup = true }
                row("Changer d'iPhone", "J'ai un nouveau téléphone", symbol: "arrow.triangle.2.circlepath") { page = .newPhone }

                section("Mon abonnement")
                subscriptionRows

                section("Aide")
                row("Écrire au support", Support.email, symbol: "bubble.left") { Support.write(about: "Aide app iPhone") }
                row("Envoyer le journal", "Si le support te le demande", symbol: "doc.text") {
                    page = AppErrorReporter.makeJournalFile().map(Page.journal)
                }
                filmingRow

                Button("Se déconnecter") { confirmsLogout = true }
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundColor(Theme.Light.pinkText)
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .padding(.top, 20)
                Text("Version \(AppErrorReporter.appVersion)")
                    .font(.system(size: 13))
                    .foregroundColor(Theme.Light.muted)
                    .frame(maxWidth: .infinity)
            }
            .padding(.horizontal, 20)
            .padding(.top, 22)
            .padding(.bottom, 24)
        }
        .presentationBackground(.white)
        .presentationCornerRadius(34)
        .preferredColorScheme(.light)
        .task { await account.load() }
        .fullScreenCover(isPresented: $showSetup, onDismiss: { isPaired = OnDeviceLocationService.shared.hasPairing }) { PhoneSetupView() }
        .sheet(item: $page, onDismiss: { Task { await account.load() } }) { page in
            switch page {
            case .newPhone: NewPhoneView()
            case .cancel: CancelView(account: account)
            case .card(let url): SafariPage(url: url).ignoresSafeArea()
            case .journal(let url): ShareSheet(items: [url])
            }
        }
        .confirmationDialog("Se déconnecter ?", isPresented: $confirmsLogout, titleVisibility: .visible) {
            Button("Se déconnecter", role: .destructive) { auth.logout() }
            Button("Annuler", role: .cancel) {}
        }
        .alert("Ça n'a pas marché", isPresented: Binding(get: { error != nil }, set: { if !$0 { error = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(error ?? "")
        }
    }

    private var header: some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Réglages")
                    .font(.system(size: 28, weight: .bold))
                    .foregroundColor(Theme.Light.text)
                Text(AccountService.isPreview ? "toi@exemple.fr" : auth.session?.user.email ?? "")
                    .font(.system(size: 15))
                    .foregroundColor(Theme.Light.muted)
                    .lineLimit(1)
            }
            Spacer()
            Button { dismiss() } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundColor(Theme.Light.icon)
                    .frame(width: 44, height: 44)
                    .background(Circle().fill(Theme.Light.well))
            }
            .accessibilityLabel("Fermer")
        }
    }

    // MARK: - Subscription

    @ViewBuilder
    private var subscriptionRows: some View {
        PlaceLabel(symbol: "checkmark.seal", title: planName, detail: planDetail)
            .padding(.vertical, 6)
            .accessibilityElement(children: .combine)

        if account.hasFailed {
            row("Réessayer", "Ton abonnement n'a pas pu être chargé", symbol: "arrow.clockwise") { Task { await account.load() } }
        }
        if let details = account.details, details.canCancel {
            if details.cancelsAt != nil {
                row("Garder mon abonnement", "Annule ta résiliation", symbol: "arrow.uturn.backward", isBusy: busyRow == "resume") {
                    run("resume") { try await account.resume() }
                }
            } else {
                row("Changer de carte", "Pour les prochains paiements", symbol: "creditcard", isBusy: busyRow == "card") {
                    run("card") { page = .card(try await account.cardPage()) }
                }
                row("Résilier", "Tu gardes l'accès déjà payé", symbol: "xmark") { page = .cancel }
            }
        }
    }

    private var planName: String {
        switch account.details?.planId ?? subscription.planId {
        case "admin": return "Compte admin"
        case "clipper": return "Compte clippeur"
        case let id?: return account.details?.planName.map { "Formule \($0)" } ?? Self.knownPlans[id] ?? "Abonnement actif"
        case nil: return account.details == nil ? "Abonnement" : "Aucun abonnement"
        }
    }

    private static let knownPlans = ["monthly": "Formule Mensuel", "6months": "Formule 6 mois", "annual": "Formule Annuel"]

    private var planDetail: String {
        guard let details = account.details else { return account.hasFailed ? "Pas de connexion" : "Chargement…" }
        if details.isAdmin || details.isClipper { return "Accès complet, sans abonnement" }
        if details.cancelsAt != nil { return details.endDate.map { "Résilié, accès jusqu'au \($0)" } ?? "Résilié" }
        return details.hasActiveSubscription ? "Actif" : "Inactif"
    }

    // MARK: - Pieces

    private var filmingRow: some View {
        Toggle(isOn: $filmingMode) {
            PlaceLabel(symbol: "video", title: "Mode tournage", detail: "Écran anyloc.io à chaque ville")
        }
        .tint(Theme.Light.pink)
        .padding(.vertical, 6)
    }

    private func section(_ title: String) -> some View {
        Text(title)
            .font(.system(size: 18, weight: .bold))
            .foregroundColor(Theme.Light.text)
            .padding(.top, 22)
            .padding(.bottom, 4)
            .accessibilityAddTraits(.isHeader)
    }

    private func row(_ title: String, _ detail: String, symbol: String, isOn: Bool = false, isBusy: Bool = false,
                     action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 8) {
                PlaceLabel(symbol: symbol, title: title, detail: detail, isOn: isOn)
                if isBusy {
                    ProgressView().tint(Theme.Light.pinkText)
                } else {
                    Image(systemName: "chevron.right")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundColor(Theme.Light.muted)
                }
            }
            .padding(.vertical, 6)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(busyRow != nil)
    }

    private func run(_ name: String, _ work: @escaping () async throws -> Void) {
        busyRow = name
        Task {
            do { try await work() } catch { self.error = error.localizedDescription }
            busyRow = nil
        }
    }
}

enum Support {
    static let email = "support@anyloc.io"

    static func write(about subject: String) {
        var link = URLComponents()
        link.scheme = "mailto"
        link.path = email
        link.queryItems = [URLQueryItem(name: "subject", value: subject)]
        guard let url = link.url else { return }
        UIApplication.shared.open(url) { opened in
            // No mail app set up: the website has the chat.
            if !opened { UIApplication.shared.open(URL(string: "https://www.anyloc.io/contact")!) }
        }
    }
}

// MARK: - New iPhone

/// The app is signed for one iPhone per account: only support can move it to another.
private struct NewPhoneView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Text("Changer d'iPhone")
                .font(.system(size: 28, weight: .bold))
                .foregroundColor(Theme.Light.text)
            step(1, "Écris-nous que tu as un nouvel iPhone.")
            step(2, "On détache l'ancien de ton compte.")
            step(3, "Sur le nouveau, va sur **anyloc.io/dashboard** et suis l'installation.")
            Spacer(minLength: 0)
            PinkButton(title: "Écrire au support") { Support.write(about: "J'ai un nouvel iPhone") }
        }
        .padding(24)
        .padding(.top, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .presentationDetents([.height(390)])
        .presentationDragIndicator(.visible)
        .presentationBackground(.white)
        .presentationCornerRadius(34)
        .preferredColorScheme(.light)
    }

    private func step(_ number: Int, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 14) {
            Text("\(number)")
                .font(.system(size: 17, weight: .bold).monospacedDigit())
                .foregroundColor(Theme.Light.pinkText)
                .frame(width: 16)
            Text(text)
                .font(.system(size: 17))
                .foregroundColor(Theme.Light.icon)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Cancellation

/// Same steps as the website: the one-time discount if there is one, then what cancelling means.
private struct CancelView: View {
    private enum Step: Equatable { case loading, offer(String), confirm, cancelled, kept(String) }

    @ObservedObject var account: AccountService
    @Environment(\.dismiss) private var dismiss
    @State private var step = Step.loading
    @State private var isBusy = false
    @State private var error: String?

    var body: some View {
        VStack(spacing: 14) {
            Spacer(minLength: 0)
            switch step {
            case .loading:
                ProgressView().controlSize(.large).tint(Theme.Light.pinkText)
            case .offer(let label):
                message("Avant de partir", "On te propose \(label). Une seule fois, sans rien changer d'autre.")
            case .confirm:
                message("Résilier ton abonnement ?",
                        "Il ne sera plus renouvelé. Tu gardes l'accès jusqu'à la fin de la période déjà payée.\n\nElle n'est pas remboursée, et résilier met fin à la garantie 48 h : si tu veux la demander, fais-le avant.")
            case .cancelled:
                message("C'est résilié", account.details?.endDate.map { "Tu gardes l'accès jusqu'au \($0). Rien d'autre à faire." }
                    ?? "Tu gardes l'accès jusqu'à la fin de la période payée. Rien d'autre à faire.")
            case .kept(let label):
                message("C'est noté", "Ta réduction est appliquée : \(label).")
            }
            if let error {
                Text(error)
                    .font(.system(size: 15, weight: .medium))
                    .foregroundColor(Theme.Light.pinkText)
                    .multilineTextAlignment(.center)
            }
            Spacer(minLength: 0)
            buttons
        }
        .padding(24)
        .frame(maxWidth: .infinity)
        .presentationDetents([.height(470)])
        .presentationDragIndicator(.visible)
        .presentationBackground(.white)
        .presentationCornerRadius(34)
        .preferredColorScheme(.light)
        .interactiveDismissDisabled(isBusy)
        .animation(.easeInOut(duration: 0.2), value: step)
        .task {
            let label = await account.retentionOffer()
            step = label.map(Step.offer) ?? .confirm
        }
    }

    @ViewBuilder
    private var buttons: some View {
        switch step {
        case .loading:
            EmptyView()
        case .offer(let label):
            main("J'en profite") {
                try await account.acceptOffer()
                step = .kept(label)
            }
            second("Non merci, je veux résilier") { error = nil; step = .confirm }
        case .confirm:
            main("Résilier mon abonnement") {
                try await account.cancel()
                step = .cancelled
            }
            second("Garder mon abonnement") { dismiss() }
        case .cancelled, .kept:
            PinkButton(title: "OK") { dismiss() }
        }
    }

    private func main(_ title: String, _ work: @escaping () async throws -> Void) -> some View {
        PinkButton(title: isBusy ? "Un instant…" : title, isDisabled: isBusy) {
            isBusy = true
            error = nil
            Task {
                do { try await work() } catch { self.error = error.localizedDescription }
                isBusy = false
            }
        }
    }

    private func second(_ title: String, action: @escaping () -> Void) -> some View {
        Button(title, action: action)
            .font(.system(size: 17, weight: .semibold))
            .foregroundColor(Theme.Light.icon)
            .frame(maxWidth: .infinity, minHeight: 44)
            .disabled(isBusy)
    }

    private func message(_ title: String, _ text: String) -> some View {
        VStack(spacing: 12) {
            Text(title)
                .font(.system(size: 28, weight: .bold))
                .foregroundColor(Theme.Light.text)
            Text(text)
                .font(.system(size: 17))
                .foregroundColor(Theme.Light.icon)
        }
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
    }
}

private struct SafariPage: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController { SFSafariViewController(url: url) }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
