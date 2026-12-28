import SwiftUI

/// Picks up from the system launch screen (same logo, same place) and holds until the city is drawn.
struct LaunchView: View {
    var body: some View {
        ZStack {
            Theme.Light.haze
            Image("LaunchLogo")
                .overlay(alignment: .bottom) {
                    ProgressView()
                        .controlSize(.regular)
                        .tint(Theme.Light.pinkText)
                        .offset(y: 48)
                }
        }
        .ignoresSafeArea()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Chargement")
    }
}
