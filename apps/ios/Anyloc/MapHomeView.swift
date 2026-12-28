import SwiftUI

/// Main screen: the white city full screen, the search on top and "Mes lieux" below.
/// Touching a place, or a search result, moves the iPhone there right away.
struct MapHomeView: View {
    @StateObject private var vm = MapHomeViewModel()
    @ObservedObject private var onDevice = OnDeviceLocationService.shared
    @ObservedObject private var store = FavoritesStore.shared
    @Environment(\.scenePhase) private var scenePhase

    @State private var isExpanded = false
    @State private var drag: CGFloat = 0
    @State private var spotCategory = "all"
    @State private var isAdding = false
    @State private var showSettings = AccountService.opensSettings
    @State private var isLaunching = true
    @State private var draft: PlaceDraft?
    @FocusState private var searchFocused: Bool

    private static let pinSymbol = PlaceIcon.symbol(for: nil)
    private static let sheetHeight: CGFloat = 338
    private static let cardHeight: CGFloat = 176

    var body: some View {
        GeometryReader { geo in
            let bottom = geo.safeAreaInsets.bottom
            let resting = (vm.candidate == nil ? Self.sheetHeight : Self.cardHeight) + bottom
            let tallest = geo.size.height + bottom - 76

            ZStack(alignment: .top) {
                CityMap(controller: vm.map, pin: vm.pin,
                        // Always framed for the resting list: the map never moves because a panel did.
                        insets: UIEdgeInsets(top: geo.safeAreaInsets.top + 150, left: 0, bottom: Self.sheetHeight + bottom, right: 0),
                        onTap: tapMap)
                    .ignoresSafeArea()

                LinearGradient(stops: [.init(color: Theme.Light.haze, location: 0.2), .init(color: Theme.Light.haze.opacity(0), location: 1)],
                               startPoint: .top, endPoint: .bottom)
                    .frame(height: 160 + geo.safeAreaInsets.top)
                    .ignoresSafeArea()
                    .allowsHitTesting(false)

                VStack(alignment: .leading, spacing: 6) {
                    Spacer()
                    Text("OpenFreeMap © OpenMapTiles © OpenStreetMap")
                        .font(.system(size: 9))
                        .foregroundColor(Theme.Light.icon)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3)
                        .background(Capsule().fill(.white.opacity(0.7)))
                        .padding(.leading, 14)
                    panel(bottom: bottom)
                        .frame(height: isExpanded && vm.candidate == nil ? min(max(tallest - drag, resting), tallest) : min(resting - drag, tallest), alignment: .top)
                        .frame(maxWidth: .infinity)
                        .background(UnevenRoundedRectangle(topLeadingRadius: 34, topTrailingRadius: 34, style: .continuous)
                            .fill(Theme.Light.sheet)
                            .shadow(color: Theme.Light.shadow.opacity(0.12), radius: 20, y: -6))
                }
                .ignoresSafeArea(edges: .bottom)

                VStack(spacing: 10) {
                    topBar
                    if searchFocused || !vm.results.isEmpty { resultList }
                    if let message = vm.message {
                        Text(message.text)
                            .font(.system(size: 15, weight: .medium))
                            .foregroundColor(.white)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 18)
                            .padding(.vertical, 12)
                            .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Theme.Light.text))
                            .transition(.opacity)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)

                if isLaunching {
                    LaunchView()
                        .transition(.opacity)
                        .zIndex(2)
                }

                if let showcase = vm.showcase {
                    TeleportShowcaseView(showcase: showcase)
                        .transition(.opacity)
                        .zIndex(1)
                }
            }
        }
        // The keyboard slides over the panel instead of pushing the whole screen up.
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .animation(.easeInOut(duration: 0.7), value: vm.showcase == nil)
        .animation(.spring(duration: 0.35), value: isExpanded)
        .animation(.spring(duration: 0.3), value: vm.candidate)
        .animation(.easeOut(duration: 0.2), value: vm.message)
        .preferredColorScheme(.light)
        .task { await vm.loadCurrentLocation() }
        .task { await onDevice.warmUp() }
        .task {
            // Long enough not to flash, short enough when the network is slow.
            try? await Task.sleep(for: .seconds(0.8))
            for _ in 0..<44 where !vm.map.isDrawn { try? await Task.sleep(for: .seconds(0.05)) }
            withAnimation(.easeOut(duration: 0.3)) { isLaunching = false }
        }
        .task(id: store.places.map(\.id)) { await CityCache.shared.keep(placesToKeep) }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { OnDeviceLocationService.trace("App en arrière-plan") }
            if phase == .active { Task { await onDevice.warmUp() } }
        }
        .onChange(of: searchFocused) { _, focused in
            if !focused, vm.searchQuery.isEmpty { isAdding = false }
        }
        .sheet(isPresented: $showSettings) {
            SettingsView()
        }
        .sheet(item: $draft) { PlaceEditor(draft: $0) }
    }

    /// The person's places first, then the first ideas of the list.
    private var placesToKeep: [Coord] {
        store.places.prefix(12).map { Coord(lat: $0.lat, lng: $0.lng) } + allSpots.prefix(4).map { Coord(lat: $0.lat, lng: $0.lng) }
    }

    // MARK: - Search

    private var topBar: some View {
        HStack(spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 17, weight: .medium))
                    .foregroundColor(Theme.Light.muted)
                TextField("", text: $vm.searchQuery,
                          prompt: Text(isAdding ? "Quel lieu ajouter ?" : "Ville, adresse, lieu").foregroundColor(Theme.Light.muted))
                    .focused($searchFocused)
                    .font(.system(size: 17))
                    .foregroundColor(Theme.Light.text)
                    .tint(Theme.Light.pink)
                    .autocorrectionDisabled()
                    .submitLabel(.search)
                    .onChange(of: vm.searchQuery) { _, _ in vm.search() }
                if searchFocused || !vm.searchQuery.isEmpty {
                    Button(action: endSearch) {
                        Image(systemName: "xmark.circle.fill")
                            .font(.system(size: 18))
                            .foregroundColor(Theme.Light.muted)
                            .frame(width: 44, height: 50)
                    }
                    .accessibilityLabel("Fermer la recherche")
                    .padding(.trailing, -14)
                }
            }
            .padding(.horizontal, 18)
            .frame(height: 50)
            .background(Capsule().fill(.white))
            .contentShape(Capsule())
            .onTapGesture { searchFocused = true }

            Button { showSettings = true } label: {
                Image(systemName: "gearshape")
                    .font(.system(size: 19, weight: .medium))
                    .foregroundColor(Theme.Light.icon)
                    .frame(width: 50, height: 50)
                    .background(Circle().fill(.white))
            }
            .accessibilityLabel("Réglages")
        }
        .shadow(color: Theme.Light.shadow.opacity(0.1), radius: 11, y: 6)
    }

    @ViewBuilder
    private var resultList: some View {
        if !vm.results.isEmpty {
            VStack(spacing: 0) {
                ForEach(vm.results) { result in
                    let place = SelectedPosition(name: result.name, coord: Coord(lat: result.lat, lng: result.lng))
                    Button { pick(place) } label: {
                        PlaceLabel(symbol: Self.pinSymbol, title: place.title, detail: place.detail)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.vertical, 6)
            .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(.white))
            .shadow(color: Theme.Light.shadow.opacity(0.14), radius: 18, y: 10)
        } else if vm.foundNothing {
            Text("Aucun lieu trouvé. Vérifie l'orthographe ou ajoute la ville.")
                .font(.system(size: 15))
                .foregroundColor(Theme.Light.muted)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(18)
                .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(.white))
        }
    }

    private func endSearch() {
        searchFocused = false
        isAdding = false
        vm.clearSearch()
    }

    private func pick(_ place: SelectedPosition) {
        let adding = isAdding
        endSearch()
        if adding { edit(place) } else { go(place) }
    }

    // MARK: - Panel

    @ViewBuilder
    private func panel(bottom: CGFloat) -> some View {
        if let place = vm.candidate {
            candidateCard(place)
        } else {
            VStack(spacing: 0) {
                VStack(spacing: 0) {
                    Capsule().fill(Theme.Light.grab).frame(width: 38, height: 5).padding(.top, 10).padding(.bottom, 12)
                    HStack {
                        Text(store.places.isEmpty ? "Où aller ?" : "Mes lieux")
                            .font(.system(size: 23, weight: .bold))
                            .foregroundColor(Theme.Light.text)
                        Spacer()
                        Button {
                            isAdding = true
                            isExpanded = false
                            searchFocused = true
                        } label: {
                            Text(store.places.isEmpty ? "Ajouter un lieu" : "Ajouter")
                                .font(.system(size: 16, weight: .semibold))
                                .foregroundColor(Theme.Light.pinkText)
                                .frame(minHeight: 44)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.horizontal, 20)
                }
                .contentShape(Rectangle())
                .onTapGesture { isExpanded.toggle() }
                .gesture(sheetDrag)

                placeList(bottom: bottom)
            }
        }
    }

    private var sheetDrag: some Gesture {
        DragGesture(minimumDistance: 8, coordinateSpace: .global)
            .onChanged { drag = $0.translation.height }
            .onEnded { value in
                let push = value.predictedEndTranslation.height
                withAnimation(.spring(duration: 0.35)) {
                    if push < -80 { isExpanded = true } else if push > 80 { isExpanded = false }
                    drag = 0
                }
            }
    }

    private func placeList(bottom: CGFloat) -> some View {
        List {
            Group {
                // Always in sight, so "Arrêter" is too.
                if let active = vm.active, !store.places.prefix(3).contains(where: { $0.lat == active.coord.lat && $0.lng == active.coord.lng }) {
                    row(active, symbol: Self.pinSymbol)
                }
                ForEach(store.places) { place in
                    row(SelectedPosition(favorite: place), symbol: PlaceIcon.symbol(for: place.emoji))
                        .swipeActions {
                            Button(role: .destructive) { store.deletePlace(place) } label: { Label("Supprimer", systemImage: "trash") }
                            Button { edit(place) } label: { Label("Modifier", systemImage: "pencil") }.tint(Theme.Light.icon)
                        }
                        .contextMenu {
                            Button { edit(place) } label: { Label("Modifier", systemImage: "pencil") }
                            Button(role: .destructive) { store.deletePlace(place) } label: { Label("Supprimer", systemImage: "trash") }
                        }
                }

                if !store.places.isEmpty {
                    Text("Idées")
                        .font(.system(size: 18, weight: .bold))
                        .foregroundColor(Theme.Light.text)
                        .padding(.top, 14)
                        .padding(.bottom, 4)
                }
                categories
                ForEach(ideas) { spot in
                    row(SelectedPosition(name: "\(spot.name), \(spot.country)", coord: Coord(lat: spot.lat, lng: spot.lng)),
                        symbol: PlaceIcon.symbol(forCategory: spot.category))
                }
            }
            .listRowInsets(EdgeInsets(top: 0, leading: 20, bottom: 0, trailing: 20))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.white)
        }
        .listStyle(.plain)
        .environment(\.defaultMinListRowHeight, 0)
        .scrollContentBackground(.hidden)
        .scrollIndicators(.hidden)
        .contentMargins(.bottom, bottom + 16, for: .scrollContent)
    }

    private var categories: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(spotCategories) { category in
                    let on = spotCategory == category.id
                    Button { spotCategory = category.id } label: {
                        Text(category.label)
                            .font(.system(size: 15, weight: .medium))
                            .foregroundColor(on ? .white : Theme.Light.icon)
                            .padding(.horizontal, 15)
                            .frame(height: 36)
                            .background(Capsule().fill(on ? Theme.Light.text : Theme.Light.well))
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 20)
        }
        .padding(.horizontal, -20)
        .padding(.bottom, 6)
    }

    private func row(_ place: SelectedPosition, symbol: String) -> some View {
        let isHere = (vm.applying ?? vm.active)?.coord == place.coord
        let isActive = vm.active?.coord == place.coord
        return HStack(spacing: 0) {
            Button { go(place) } label: {
                PlaceLabel(symbol: symbol, title: place.title, detail: place.detail, isOn: isHere)
                    .padding(.vertical, 8)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if isHere, vm.isSlow {
                ProgressView().tint(Theme.Light.pink)
            } else if isActive {
                Button { Task { await vm.stop() } } label: {
                    Text("Arrêter")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(Theme.Light.pinkText)
                        .frame(minHeight: 46)
                        .padding(.leading, 12)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    /// A place touched on the map: nothing moves until "Y aller".
    private func candidateCard(_ place: SelectedPosition) -> some View {
        VStack(spacing: 16) {
            HStack(spacing: 4) {
                PlaceLabel(symbol: Self.pinSymbol, title: place.title, detail: place.detail, isOn: true)
                iconButton("bookmark", "Garder dans Mes lieux") { edit(place) }
                iconButton("xmark", "Annuler") { vm.dropCandidate() }
            }
            PinkButton(title: "Y aller") { go(place) }
        }
        .padding(.horizontal, 20)
        .padding(.top, 24)
    }

    private func iconButton(_ symbol: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .medium))
                .foregroundColor(Theme.Light.icon)
                .frame(width: 44, height: 46)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }

    /// The active one is already at the top of the list.
    private var ideas: [Spot] {
        allSpots.filter {
            (spotCategory == "all" || $0.category == spotCategory) && Coord(lat: $0.lat, lng: $0.lng) != vm.active?.coord
        }
    }

    // MARK: - Actions

    private func tapMap(_ c: Coord) {
        if searchFocused || !vm.results.isEmpty { return endSearch() }
        isExpanded = false
        vm.propose(c)
    }

    private func go(_ place: SelectedPosition) {
        isExpanded = false
        Task { await vm.go(to: place) }
    }

    private func edit(_ place: SelectedPosition) {
        draft = PlaceDraft(title: "Ajouter à Mes lieux", name: place.title, emoji: "📍") { name, emoji in
            store.upsertPlace(FavoriteLocation(name: name, lat: place.coord.lat, lng: place.coord.lng, emoji: emoji,
                                               detail: name == place.title ? place.detail : place.name))
            vm.dropCandidate()
        }
    }

    private func edit(_ place: FavoriteLocation) {
        draft = PlaceDraft(title: "Modifier le lieu", name: place.name, emoji: place.emoji ?? "📍") { name, emoji in
            var updated = place
            updated.name = name
            updated.emoji = emoji
            store.upsertPlace(updated)
        }
    }
}

// MARK: - ViewModel

struct SelectedPosition: Codable, Equatable {
    var name: String
    var coord: Coord
    private var ownDetail: String?

    init(name: String, coord: Coord) {
        self.name = name
        self.coord = coord
    }

    init(favorite: FavoriteLocation) {
        name = favorite.name
        coord = Coord(lat: favorite.lat, lng: favorite.lng)
        ownDetail = favorite.detail ?? Format.coords(favorite.lat, favorite.lng)
    }

    /// "Colisée, Rome, Italie" reads as "Colisée" over "Rome, Italie".
    var title: String {
        ownDetail != nil ? name : String(name.split(separator: ",").first ?? "")
    }

    var detail: String {
        if let ownDetail { return ownDetail }
        let rest = name.split(separator: ",").dropFirst().joined(separator: ",").trimmingCharacters(in: .whitespaces)
        return rest.isEmpty ? Format.coords(coord.lat, coord.lng) : rest
    }
}

@MainActor
final class MapHomeViewModel: ObservableObject {
    struct Message: Equatable {
        let id = UUID()
        let text: String
    }

    let map = CityMapController()

    /// Where the iPhone is set to be.
    @Published private(set) var active: SelectedPosition? {
        didSet {
            UserDefaults.standard.set(active.flatMap { try? JSONEncoder().encode($0) }, forKey: Self.activeKey)
        }
    }
    private static let activeKey = "anyloc.activePlace"
    /// Where it is being moved.
    @Published private(set) var applying: SelectedPosition?
    /// Touched on the map, not confirmed yet.
    @Published private(set) var candidate: SelectedPosition?
    /// The move takes long enough to say so.
    @Published private(set) var isSlow = false
    /// Branded full-screen loading, only in filming mode.
    @Published private(set) var showcase: TeleportShowcase?
    @Published private(set) var message: Message?
    @Published var searchQuery = ""
    @Published private(set) var results: [NominatimResult] = []
    @Published private(set) var foundNothing = false

    var pin: MapPin? {
        guard let place = applying ?? candidate ?? active else { return nil }
        return MapPin(name: place.title, coord: place.coord, isActive: place.coord == active?.coord && applying == nil,
                      isCandidate: applying == nil && candidate != nil)
    }

    private let api = LocationAPI()
    private var searchTask: Task<Void, Never>?
    private var geocodeTask: Task<Void, Never>?
    /// Tells the dashboard where the iPhone is, one update at a time.
    private var syncTask: Task<Void, Never>?

    /// Opens on the last known place, then checks it with the dashboard.
    init() {
        if let data = UserDefaults.standard.data(forKey: Self.activeKey),
           let last = try? JSONDecoder().decode(SelectedPosition.self, from: data) {
            active = last
            map.show(last.coord)
        }
    }

    func loadCurrentLocation() async {
        let known = active
        guard let loc = try? await api.fetchLocation(), applying == nil, active == known else { return }
        let coord = Coord(lat: loc.lat, lng: loc.lng)
        if !loc.isActive {
            active = nil
        } else if active?.coord != coord {
            active = SelectedPosition(name: loc.name, coord: coord)
            map.show(coord)
        }
    }

    func propose(_ c: Coord) {
        guard applying == nil else { return }
        candidate = SelectedPosition(name: "Point sur la carte", coord: c)
        geocodeTask?.cancel()
        geocodeTask = Task {
            if let name = await placeName(c), !Task.isCancelled, candidate?.coord == c { candidate?.name = name }
        }
    }

    func dropCandidate() { candidate = nil }

    func go(to place: SelectedPosition) async {
        guard applying == nil else { return }
        candidate = nil
        map.show(place.coord)
        guard active?.coord != place.coord else { return }
        applying = place
        let start = Date()
        let move = Task { try await self.apply(place) }

        // In filming mode the branded card covers the wait.
        let filming = FilmingMode.isOn
        let slow = Task {
            try await Task.sleep(for: .milliseconds(500))
            isSlow = true
        }
        if filming, await playShowcase(place, until: move) { await map.land(on: place.coord) }
        let result = await move.result
        slow.cancel()
        isSlow = false
        applying = nil

        switch result {
        case .success:
            active = place
            if !filming { UINotificationFeedbackGenerator().notificationOccurred(.success) }
            OnDeviceLocationService.trace(String(format: "Position changée en %.2f s", Date().timeIntervalSince(start)))
        case .failure(let error):
            // Back to where the iPhone still is.
            if let active { map.show(active.coord) }
            say(error.localizedDescription)
        }
    }

    /// Shows the branded card for at least ~4 s (so it reads on camera), until the
    /// position is applied. Returns whether it succeeded.
    private func playShowcase(_ place: SelectedPosition, until move: Task<Void, Error>) async -> Bool {
        let start = Date()
        showcase = TeleportShowcase(destination: place.title)
        try? await Task.sleep(for: .seconds(2.2))
        showcase?.step = .sending
        let ok = (try? await move.value) != nil
        let remaining = 4.2 - Date().timeIntervalSince(start)
        if remaining > 0 { try? await Task.sleep(for: .seconds(remaining)) }
        if ok {
            showcase?.step = .done
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            // Behind the card: wait high above the city, so it fades into the descent.
            map.hover(over: place.coord)
            try? await Task.sleep(for: .seconds(1.6))
        }
        showcase = nil
        return ok
    }

    private func apply(_ p: SelectedPosition) async throws {
        let onDevice = OnDeviceLocationService.shared
        if onDevice.hasPairing {
            // No computer: the iPhone moves itself. The sync only keeps the
            // dashboard up to date, so it may fail (e.g. Wi-Fi with no internet).
            try await onDevice.setLocation(lat: p.coord.lat, lng: p.coord.lng)
            sync(p, isActive: true)
        } else {
            try await api.upsertLocation(name: p.name, lat: p.coord.lat, lng: p.coord.lng, isActive: true)
        }
    }

    /// In the background, so nobody waits for the server; in order, so the last one wins.
    private func sync(_ p: SelectedPosition, isActive: Bool) {
        let previous = syncTask
        syncTask = Task {
            await previous?.value
            try? await api.upsertLocation(name: p.name, lat: p.coord.lat, lng: p.coord.lng, isActive: isActive)
        }
    }

    func stop() async {
        guard let p = active else { return }
        do {
            let onDevice = OnDeviceLocationService.shared
            if onDevice.hasPairing {
                await onDevice.clearLocation()
                sync(p, isActive: false)
            } else {
                try await api.upsertLocation(name: p.name, lat: p.coord.lat, lng: p.coord.lng, isActive: false)
            }
            active = nil
            say("Ta vraie position est de retour")
        } catch {
            say(error.localizedDescription)
        }
    }

    func search() {
        searchTask?.cancel()
        foundNothing = false
        let q = searchQuery.trimmingCharacters(in: .whitespacesAndNewlines)
        guard q.count >= 2 else { results = []; return }
        searchTask = Task {
            try? await Task.sleep(for: .milliseconds(350))
            guard !Task.isCancelled else { return }
            let found = try? await api.searchPlaces(query: q)
            guard !Task.isCancelled else { return }
            results = found ?? []
            foundNothing = found?.isEmpty == true
            if found == nil { say("Recherche impossible : vérifie ta connexion.") }
        }
    }

    func clearSearch() {
        searchTask?.cancel()
        searchQuery = ""
        results = []
        foundNothing = false
    }

    private func placeName(_ c: Coord) async -> String? {
        let url = URL(string: "https://nominatim.openstreetmap.org/reverse?lat=\(c.lat)&lon=\(c.lng)&format=json&zoom=17&addressdetails=0")!
        var request = URLRequest(url: url)
        request.setValue("fr", forHTTPHeaderField: "Accept-Language")
        request.setValue("Anyloc/1.0", forHTTPHeaderField: "User-Agent")
        guard let (data, _) = try? await URLSession.shared.data(for: request),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let displayName = json["display_name"] as? String else { return nil }
        return displayName.split(separator: ",").prefix(3).joined(separator: ",").trimmingCharacters(in: .whitespaces)
    }

    private func say(_ text: String) {
        let new = Message(text: text)
        message = new
        Task {
            try? await Task.sleep(for: .seconds(3))
            if message == new { message = nil }
        }
    }
}
