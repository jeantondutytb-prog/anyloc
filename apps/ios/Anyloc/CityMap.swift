import MapLibre
import Network
import SwiftUI

/// What stands on the map: the chosen place, live or not yet.
struct MapPin: Equatable {
    var name: String
    var coord: Coord
    var isActive: Bool
    /// Touched on the map: the card below already names it.
    var isCandidate = false
}

/// Drives the camera. Anything but a short hop is a cut: the old place stays on screen
/// until the new one is drawn, so the map never shows an empty ground.
@MainActor
final class CityMapController: NSObject, ObservableObject {
    static let styleURL = Bundle.main.url(forResource: "CityStyle", withExtension: "json")!

    fileprivate(set) weak var view: MLNMapView?
    /// Asked before the map had a size.
    fileprivate var pending: Coord?
    /// Where the camera is, or is heading.
    private var target: Coord?
    /// Picture of the city being left, held over the map.
    private var curtain: UIView?
    private var trip = 0
    /// The first city is on screen: the launch screen can go.
    private(set) var isDrawn = false

    fileprivate nonisolated static let zoom = 15.3
    private nonisolated static let pitch: CGFloat = 60
    fileprivate nonisolated static let heading: CLLocationDirection = 332
    private nonisolated static let landingZoom = 11.0
    /// Longest wait for a city that is slow to download.
    private nonisolated static let patience: TimeInterval = 2

    func show(_ c: Coord) {
        guard let view, view.bounds.height > 0 else { pending = c; return }
        let here = target ?? Coord(view.centerCoordinate)
        target = c
        if here.distance(to: c) < 1_500, curtain == nil {
            view.setCamera(camera(c), withDuration: 0.5, animationTimingFunction: CAMediaTimingFunction(name: .easeInEaseOut))
        } else {
            cut(to: camera(c))
        }
    }

    /// Filming mode: hidden behind the branded card, wait high above the city…
    func hover(over c: Coord) {
        target = c
        view?.setCamera(camera(c, zoom: Self.landingZoom, pitch: 0, heading: 0), animated: false)
    }

    /// …then come down onto the pin.
    func land(on c: Coord) async {
        guard !UIAccessibility.isReduceMotionEnabled, let view else { return show(c) }
        await withCheckedContinuation { done in
            view.setCamera(camera(c), withDuration: 3.2, animationTimingFunction: CAMediaTimingFunction(name: .easeInEaseOut)) {
                done.resume()
            }
        }
    }

    private func camera(_ c: Coord, zoom: Double = CityMapController.zoom, pitch: CGFloat = CityMapController.pitch,
                        heading: CLLocationDirection = CityMapController.heading) -> MLNMapCamera {
        let altitude = MLNAltitudeForZoomLevel(zoom, pitch, c.lat, view?.bounds.size ?? UIScreen.main.bounds.size)
        return MLNMapCamera(lookingAtCenter: c.cl, altitude: altitude, pitch: pitch, heading: heading)
    }

    private func cut(to camera: MLNMapCamera) {
        guard let view else { return }
        if curtain == nil, let picture = view.snapshotView(afterScreenUpdates: false) {
            picture.isUserInteractionEnabled = false
            view.superview?.insertSubview(picture, aboveSubview: view)
            curtain = picture
        }
        view.setCamera(camera, animated: false)
        trip += 1
        let current = trip
        Task {
            try? await Task.sleep(for: .seconds(Self.patience))
            if current == trip { reveal() }
        }
    }

    private func reveal() {
        guard let picture = curtain else { return }
        curtain = nil
        trip += 1
        UIView.animate(withDuration: 0.2) { picture.alpha = 0 } completion: { _ in picture.removeFromSuperview() }
    }

    /// The map has drawn everything it shows.
    fileprivate func didSettle() {
        reveal()
        if !isDrawn, let view, view.bounds.height > 0 { isDrawn = true }
    }

    fileprivate func didLayout() {
        guard let c = pending, let view, view.bounds.height > 0 else { return }
        pending = nil
        target = c
        view.setCamera(camera(c), animated: false)
    }

    /// The person moved the map: the next `show` starts from there.
    fileprivate func didDrag() { target = nil }
}

struct CityMap: UIViewRepresentable {
    let controller: CityMapController
    let pin: MapPin?
    let insets: UIEdgeInsets
    let onTap: (Coord) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> MapHost {
        let map = MLNMapView(frame: .zero, styleURL: CityMapController.styleURL)
        map.delegate = context.coordinator
        map.logoView.isHidden = true
        map.attributionButton.isHidden = true // Credited in words, on the map screen.
        map.compassView.isHidden = true
        map.automaticallyAdjustsContentInset = false
        map.backgroundColor = UIColor(Theme.Light.map)
        map.minimumZoomLevel = 1
        let start = controller.pending ?? Coord(lat: 48.8584, lng: 2.2945)
        controller.pending = start
        map.setCenter(start.cl, zoomLevel: CityMapController.zoom, direction: CityMapController.heading, animated: false)

        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tapped))
        for other in map.gestureRecognizers ?? [] {
            if let other = other as? UITapGestureRecognizer, other.numberOfTapsRequired > 1 { tap.require(toFail: other) }
        }
        map.addGestureRecognizer(tap)

        controller.view = map
        return MapHost(map: map) { [weak controller] in controller?.didLayout() }
    }

    func updateUIView(_ host: MapHost, context: Context) {
        context.coordinator.parent = self
        if host.map.contentInset != insets {
            host.map.setContentInset(insets, animated: false, completionHandler: nil)
        }
        context.coordinator.place(pin, on: host.map)
    }

    /// Holds the map, and the picture of the previous city laid over it during a cut.
    final class MapHost: UIView {
        let map: MLNMapView
        private let onLayout: () -> Void

        init(map: MLNMapView, onLayout: @escaping () -> Void) {
            self.map = map
            self.onLayout = onLayout
            super.init(frame: .zero)
            addSubview(map)
        }

        @available(*, unavailable) required init?(coder: NSCoder) { fatalError() }

        override func layoutSubviews() {
            super.layoutSubviews()
            map.frame = bounds
            onLayout()
        }
    }

    @MainActor
    final class Coordinator: NSObject, @preconcurrency MLNMapViewDelegate {
        var parent: CityMap
        private var annotation: PlaceAnnotation?

        init(_ parent: CityMap) { self.parent = parent }

        @objc func tapped(_ gesture: UITapGestureRecognizer) {
            guard let map = gesture.view as? MLNMapView else { return }
            parent.onTap(Coord(map.convert(gesture.location(in: map), toCoordinateFrom: map)))
        }

        func place(_ pin: MapPin?, on map: MLNMapView) {
            guard annotation?.pin != pin else { return }
            if let pin, let annotation, annotation.pin.coord == pin.coord {
                annotation.pin = pin
                (map.view(for: annotation) as? PlaceMarker)?.show(pin)
                return
            }
            if let annotation { map.removeAnnotation(annotation) }
            annotation = pin.map(PlaceAnnotation.init)
            if let annotation { map.addAnnotation(annotation) }
        }

        func mapView(_ mapView: MLNMapView, viewFor annotation: MLNAnnotation) -> MLNAnnotationView? {
            (annotation as? PlaceAnnotation).map { PlaceMarker(pin: $0.pin) }
        }

        func mapViewDidFinishRenderingMap(_ mapView: MLNMapView, fullyRendered: Bool) {
            if fullyRendered { parent.controller.didSettle() }
        }

        func mapViewDidBecomeIdle(_ mapView: MLNMapView) { parent.controller.didSettle() }

        func mapView(_ mapView: MLNMapView, regionWillChangeWith reason: MLNCameraChangeReason, animated: Bool) {
            if !reason.isDisjoint(with: [.gesturePan, .gesturePinch, .gestureZoomIn, .gestureZoomOut, .gestureOneFingerZoom]) {
                parent.controller.didDrag()
            }
        }
    }
}

// MARK: - Marker

private final class PlaceAnnotation: MLNPointAnnotation {
    var pin: MapPin

    init(_ pin: MapPin) {
        self.pin = pin
        super.init()
        coordinate = pin.coord.cl
    }

    @available(*, unavailable) required init?(coder: NSCoder) { fatalError() }
}

/// SwiftUI marker whose dot sits exactly on the place.
private final class PlaceMarker: MLNAnnotationView {
    private let host: UIHostingController<PlaceMarkerContent>

    init(pin: MapPin) {
        host = UIHostingController(rootView: PlaceMarkerContent(pin: pin))
        super.init(reuseIdentifier: nil)
        frame = CGRect(x: 0, y: 0, width: 280, height: 200)
        isUserInteractionEnabled = false
        host.view.backgroundColor = .clear
        host.view.frame = bounds
        host.safeAreaRegions = []
        addSubview(host.view)
    }

    @available(*, unavailable) required init?(coder: NSCoder) { fatalError() }

    func show(_ pin: MapPin) { host.rootView = PlaceMarkerContent(pin: pin) }
}

private struct PlaceMarkerContent: View {
    let pin: MapPin
    @State private var landed = false

    var body: some View {
        ZStack {
            Circle()
                .fill(Theme.Light.pink)
                .overlay(Circle().strokeBorder(.white, lineWidth: 4))
                .frame(width: 27, height: 27)
                .shadow(color: Color(hex: 0x781446, alpha: 0.45), radius: 7, y: 4)
            if !pin.isCandidate { tag }
        }
        .frame(width: 280, height: 200)
        .scaleEffect(landed ? 1 : 0.6)
        .opacity(landed ? 1 : 0)
        .animation(.spring(duration: 0.3), value: pin)
        .onAppear { withAnimation(.spring(duration: 0.35, bounce: 0.3)) { landed = true } }
    }

    private var tag: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(pin.name)
                .font(.system(size: 15, weight: .semibold))
                .foregroundColor(.white)
            if pin.isActive {
                Text("Position active")
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(Color(hex: 0xF9A8D4))
            }
        }
        .lineLimit(1)
        .padding(.horizontal, 15)
        .padding(.vertical, 9)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Theme.Light.text))
        .shadow(color: Theme.Light.shadow.opacity(0.28), radius: 11, y: 8)
        .frame(maxWidth: 230)
        .frame(height: 76, alignment: .bottom)
        .offset(y: -62)
    }
}

// MARK: - Cities kept on the phone

/// Keeps the listed places on the phone, so going there shows the city at once.
/// About 1.5 to 5 MB each, downloaded on Wi-Fi only.
@MainActor
final class CityCache {
    static let shared = CityCache()

    private struct Tag: Codable, Equatable {
        let coord: Coord
        let date: Date
    }

    /// The map data is republished every week under a new address.
    private static let maxAge: TimeInterval = 6 * 24 * 3600
    private var isWorking = false

    func keep(_ places: [Coord]) async {
        guard !isWorking, await Self.isOnWiFi() else { return }
        isWorking = true
        defer { isWorking = false }

        let storage = MLNOfflineStorage.shared
        // The list of packs loads in the background when the storage starts.
        for _ in 0..<50 where storage.packs == nil { try? await Task.sleep(for: .milliseconds(100)) }
        guard let packs = storage.packs else { return }

        var known: Set<Coord> = []
        for pack in packs {
            let tag = try? JSONDecoder().decode(Tag.self, from: pack.context)
            if let tag, places.contains(tag.coord), Date().timeIntervalSince(tag.date) < Self.maxAge {
                known.insert(tag.coord)
                pack.resume()
            } else {
                await withCheckedContinuation { done in storage.removePack(pack) { _ in done.resume() } }
            }
        }
        for c in places where known.insert(c).inserted {
            guard let context = try? JSONEncoder().encode(Tag(coord: c, date: Date())) else { continue }
            let pack: MLNOfflinePack? = await withCheckedContinuation { done in
                storage.addPack(for: Self.region(around: c), withContext: context) { pack, _ in done.resume(returning: pack) }
            }
            pack?.resume()
        }
    }

    /// What the tilted camera sees: further ahead (north) than behind.
    private static func region(around c: Coord) -> MLNTilePyramidOfflineRegion {
        let wide = 0.02 / max(cos(c.lat * .pi / 180), 0.2)
        let bounds = MLNCoordinateBounds(sw: CLLocationCoordinate2D(latitude: c.lat - 0.012, longitude: c.lng - wide * 1.3),
                                         ne: CLLocationCoordinate2D(latitude: c.lat + 0.03, longitude: c.lng + wide))
        return MLNTilePyramidOfflineRegion(styleURL: CityMapController.styleURL, bounds: bounds, fromZoomLevel: 10, toZoomLevel: 15)
    }

    private static func isOnWiFi() async -> Bool {
        let monitor = NWPathMonitor()
        defer { monitor.cancel() }
        for await path in monitor { return path.status == .satisfied && !path.isExpensive && !path.isConstrained }
        return false
    }
}
