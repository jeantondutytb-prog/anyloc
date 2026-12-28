import SwiftUI

/// The one-time setup that lets Anyloc move this iPhone's position by itself.
/// One thing to do per screen.
struct PhoneSetupView: View {
    @StateObject private var pairing: OnDevicePairing
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    /// `phase` only differs from idle in the debug previews.
    init(phase: OnDevicePairing.Phase = .idle) {
        _pairing = StateObject(wrappedValue: OnDevicePairing(phase: phase))
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Spacer()
                if pairing.phase != .done {
                    Button("Plus tard") {
                        pairing.cancel()
                        dismiss()
                    }
                    .font(.system(size: 16, weight: .medium))
                    .foregroundColor(Theme.Light.muted)
                    .frame(minHeight: 44)
                }
            }
            .frame(height: 44)

            Spacer(minLength: 16)
            content
            Spacer(minLength: 16)
            action
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.white.ignoresSafeArea())
        .preferredColorScheme(.light)
        .animation(.easeInOut(duration: 0.2), value: pairing.phase)
    }

    @ViewBuilder
    private var content: some View {
        if !OnDevicePairing.isSupported {
            message("Mets ton iPhone à jour",
                    "Avec iOS 27, Anyloc se prépare sans ordi : Réglages de l'iPhone › Général › Mise à jour logicielle.\n\nTu ne peux pas ? Branche ton iPhone à un ordi et ouvre anyloc.io/dashboard dessus.")
        } else {
            switch pairing.phase {
            case .idle:
                message("Prépare ton iPhone",
                        "Anyloc a besoin de ton accord pour changer ta position. Ça se fait une seule fois, sans ordi.")
            case .waiting:
                instructions
            case .code(let code):
                codeView(code)
            case .connecting:
                VStack(spacing: 24) {
                    ProgressView().controlSize(.large).tint(Theme.Light.pinkText)
                    message("Presque fini", "Si l'iPhone te demande d'ajouter un VPN, touche « Autoriser ».")
                }
            case .done:
                message("C'est prêt", "Choisis une ville : ton iPhone y sera.")
            case .failed(let error):
                message("Ça n'a pas marché", error)
            }
        }
    }

    @ViewBuilder
    private var action: some View {
        if OnDevicePairing.isSupported {
            switch pairing.phase {
            case .idle:
                PinkButton(title: "Commencer") { pairing.start() }
            case .waiting, .code:
                PinkButton(title: "Ouvrir les Réglages de l'iPhone", action: openDeviceSettings)
            case .connecting:
                EmptyView()
            case .done:
                PinkButton(title: "Choisir une ville") { dismiss() }
            case .failed:
                PinkButton(title: "Réessayer") {
                    if pairing.canRetryConnection {
                        pairing.retryConnection()
                    } else {
                        pairing.start()
                    }
                }
            }
        }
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

    private var instructions: some View {
        VStack(alignment: .leading, spacing: 24) {
            Text("Réglages de l'iPhone")
                .font(.system(size: 28, weight: .bold))
                .foregroundColor(Theme.Light.text)
            VStack(alignment: .leading, spacing: 20) {
                step(1, "Ouvre **Confidentialité et sécurité**, puis **Mode développeur** (vers le bas, sous « Sécurité »). Tu arrives sur une autre page ? Reviens d'abord en arrière.")
                step(2, "Active-le s'il est éteint. L'iPhone redémarre : rouvre ensuite Anyloc.")
                step(3, "En bas de la page, sous « Autres appareils », touche **Pair with Anyloc**.")
                step(4, "Tape le code à 6 chiffres qu'on t'envoie en notification.")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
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

    private func codeView(_ code: String) -> some View {
        VStack(spacing: 20) {
            Text("Tape ce code dans les Réglages de l'iPhone")
                .font(.system(size: 22, weight: .bold))
                .foregroundColor(Theme.Light.text)
                .multilineTextAlignment(.center)
            Text(code)
                .font(.system(size: 52, weight: .bold, design: .monospaced))
                .foregroundColor(Theme.Light.text)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
                .accessibilityLabel(code.map(String.init).joined(separator: " "))
        }
    }

    /// Opens the iPhone's Settings where they were left, usually the front page; the steps above give the path.
    /// iOS 27 says yes to a longer link (`App-prefs:Privacy…`) but lands on Settings › Apps instead.
    /// This one isn't documented by Apple either: fall back to Anyloc's own page.
    private func openDeviceSettings() {
        guard let settings = URL(string: "App-prefs:") else { return }
        UIApplication.shared.open(settings) { opened in
            if !opened, let own = URL(string: UIApplication.openSettingsURLString) { openURL(own) }
        }
    }
}
