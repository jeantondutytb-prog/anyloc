import SwiftUI

struct MainTabView: View {
    @State private var showSetup = false

    var body: some View {
        // The keyboard must slide over the map screen, never push it up. A plain
        // `ignoresSafeArea(.keyboard)` still let the layout shift; laying the screen
        // out inside a GeometryReader that ignores the keyboard pins it in place.
        GeometryReader { _ in
            VStack(spacing: 0) {
                MapHomeView()
            }
        }
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .background(Theme.Light.map.ignoresSafeArea())
        .task {
            await PairingService.shared.refreshPairingStatus()
            // Nothing can move the position yet: do the one-time setup first.
            showSetup = !OnDeviceLocationService.shared.hasPairing
        }
        .fullScreenCover(isPresented: $showSetup) { PhoneSetupView() }
    }
}
