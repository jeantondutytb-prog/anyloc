import SwiftUI

/// Icon, name and address of a place, as shown in every list.
struct PlaceLabel: View {
    let symbol: String
    let title: String
    let detail: String
    var isOn = false

    var body: some View {
        HStack(spacing: 13) {
            Image(systemName: symbol)
                .font(.system(size: 19, weight: .medium))
                .foregroundColor(isOn ? .white : Theme.Light.icon)
                .frame(width: 46, height: 46)
                .background(RoundedRectangle(cornerRadius: 15, style: .continuous).fill(isOn ? Theme.Light.pink : Theme.Light.well))
            VStack(alignment: .leading, spacing: 1) {
                Text(title)
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundColor(Theme.Light.text)
                Text(detail)
                    .font(.system(size: 14))
                    .foregroundColor(Theme.Light.muted)
            }
            .lineLimit(1)
            Spacer(minLength: 0)
        }
    }
}

/// Places are stored with an emoji (older versions and the website use it); the app draws an icon.
enum PlaceIcon {
    static let choices: [(emoji: String, symbol: String, name: String)] = [
        ("📍", "mappin.and.ellipse", "Repère"), ("🏠", "house", "Maison"), ("💼", "briefcase", "Travail"), ("🎓", "graduationcap", "École"),
        ("✈️", "airplane", "Aéroport"), ("🏋️", "dumbbell", "Sport"), ("🍔", "fork.knife", "Restaurant"), ("☕", "cup.and.saucer", "Café"),
        ("🏖️", "beach.umbrella", "Plage"), ("🏔️", "mountain.2", "Montagne"), ("🌆", "building.2", "Ville"), ("🚗", "car", "Voiture"),
        ("🎉", "party.popper", "Fête"), ("🎮", "gamecontroller", "Jeu"), ("❤️", "heart", "Cœur"), ("⭐", "star", "Favori"),
    ]

    static func symbol(for emoji: String?) -> String {
        choices.first { $0.emoji == emoji }?.symbol ?? "mappin.and.ellipse"
    }

    static func symbol(forCategory category: String) -> String {
        switch category {
        case "plages": return "beach.umbrella"
        case "fetes": return "party.popper"
        case "luxe": return "star"
        case "aeroports": return "airplane"
        default: return "building.2"
        }
    }
}

// MARK: - Name + icon editor

struct PlaceDraft: Identifiable {
    let id = UUID()
    let title: String
    var name: String
    var emoji: String
    let onSave: (String, String) -> Void
}

struct PlaceEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State var draft: PlaceDraft
    @FocusState private var focused: Bool

    private var name: String { draft.name.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(draft.title)
                .font(.system(size: 23, weight: .bold))
                .foregroundColor(Theme.Light.text)

            TextField("", text: $draft.name, prompt: Text("Nom du lieu").foregroundColor(Theme.Light.muted))
                .focused($focused)
                .font(.system(size: 17))
                .foregroundColor(Theme.Light.text)
                .tint(Theme.Light.pink)
                .padding(.horizontal, 18)
                .frame(height: 52)
                .background(Capsule().fill(Theme.Light.well))

            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 8), spacing: 8) {
                ForEach(PlaceIcon.choices, id: \.emoji) { choice in
                    let on = draft.emoji == choice.emoji
                    Button { draft.emoji = choice.emoji } label: {
                        Image(systemName: choice.symbol)
                            .font(.system(size: 17, weight: .medium))
                            .foregroundColor(on ? .white : Theme.Light.icon)
                            .frame(maxWidth: .infinity)
                            .frame(height: 44)
                            .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(on ? Theme.Light.pink : Theme.Light.well))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(choice.name)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }

            PinkButton(title: "Enregistrer", isDisabled: name.isEmpty) {
                draft.onSave(name, draft.emoji)
                dismiss()
            }
        }
        .padding(20)
        .padding(.top, 8)
        .frame(maxHeight: .infinity, alignment: .top)
        .presentationDetents([.height(340)])
        .presentationBackground(.white)
        .presentationCornerRadius(34)
        .preferredColorScheme(.light)
        .onAppear { focused = true }
    }
}

/// The one main action of a screen.
struct PinkButton: View {
    let title: String
    var isDisabled = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 18, weight: .semibold))
                .foregroundColor(.white)
                .frame(maxWidth: .infinity)
                .frame(height: 54)
                .background(Capsule().fill(Theme.Light.pinkText))
                .opacity(isDisabled ? 0.4 : 1)
        }
        .buttonStyle(.plain)
        .disabled(isDisabled)
    }
}
