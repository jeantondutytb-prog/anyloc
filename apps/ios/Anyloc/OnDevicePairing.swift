import Foundation
import IDevice
import UIKit
import UserNotifications

/// Pairs this iPhone with itself, so no computer is ever needed (iOS 27+).
///
/// Anyloc announces itself on the local network the way a Mac does. The iPhone
/// lists it at the bottom of Settings › Developer Mode; the user picks it and
/// types the 6-digit code Anyloc shows. iOS then hands over the same kind of
/// record Anyloc Setup makes over USB. The protocol comes from the idevice library.
@MainActor
final class OnDevicePairing: NSObject, ObservableObject {
    enum Phase: Equatable {
        case idle
        /// Listed in Settings: the user has to pick Anyloc there.
        case waiting
        case code(String)
        /// Paired: opening the connection for the first time.
        case connecting
        case done
        case failed(String)
    }

    @Published private(set) var phase: Phase
    /// The pairing itself worked; only the first connection is left to redo.
    private(set) var canRetryConnection = false

    init(phase: Phase = .idle) {
        self.phase = phase
    }

    static var isSupported: Bool {
        if #available(iOS 27, *) { return true }
        return false
    }

    /// The user reads the instructions, switches app and may have to restart: be generous.
    private static let timeout: TimeInterval = 10 * 60
    private static let notificationID = "anyloc.pairing-code"

    private var service: NetService?
    private var host: PairingHost?
    /// Settings is in front while the pairing runs: iOS must not suspend Anyloc.
    private let keeper = BackgroundKeeper()
    /// Same goal when the user refuses the location: only a short while, but enough to type a code.
    private var backgroundTask = UIBackgroundTaskIdentifier.invalid

    func start() {
        cancel()
        canRetryConnection = false
        phase = .waiting
        Task { await run() }
    }

    func cancel() {
        host?.cancel()
        host = nil
        stopAnnouncing()
        phase = .idle
    }

    /// Paired already, but the first connection failed (VPN refused, no Wi-Fi…).
    func retryConnection() {
        Task { await connect() }
    }

    private func run() async {
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
        keeper.start()
        endBackgroundTask()
        backgroundTask = UIApplication.shared.beginBackgroundTask { [weak self] in
            Task { @MainActor in self?.endBackgroundTask() }
        }

        let host: PairingHost
        do {
            host = try PairingHost(name: "Anyloc")
        } catch {
            fail(error, source: "pairing/on-device")
            return
        }
        // Cancelled while iOS was asking about notifications.
        guard phase == .waiting, self.host == nil else { return }
        self.host = host
        announce(host)

        do {
            let record = try await host.pair(timeout: Self.timeout) { [weak self] code in
                Task { @MainActor in self?.show(code: code, from: host) }
            }
            guard self.host === host else { return }
            stopAnnouncing()
            try OnDeviceLocationService.adoptPairing(record)
            OnDeviceLocationService.trace("iPhone jumelé avec lui-même")
            self.host = nil
            canRetryConnection = true
            await connect()
        } catch {
            // Cancelled, or replaced by a new attempt: nothing to show.
            guard self.host === host else { return }
            self.host = nil
            fail(error, source: "pairing/on-device")
        }
    }

    private func connect() async {
        phase = .connecting
        // iOS only shows the VPN prompt over an app that is in front.
        while UIApplication.shared.applicationState != .active {
            try? await Task.sleep(nanoseconds: 300_000_000)
        }
        // Coming back from Settings: let the transition end, or iOS drops the prompt.
        try? await Task.sleep(nanoseconds: 800_000_000)
        do {
            try await OnDeviceLocationService.shared.finishSetup()
            phase = .done
        } catch {
            fail(error, source: "pairing/first-connection")
        }
    }

    private func fail(_ error: Error, source: String) {
        stopAnnouncing()
        phase = .failed(Self.userMessage(for: error))
        AppErrorReporter.report(source, error)
    }

    /// The library's messages are technical; the original still goes to the report.
    private static func userMessage(for error: Error) -> String {
        guard case DeviceError.ffi(let detail, _) = error, detail.hasPrefix(PairingHost.refused) else {
            return error.localizedDescription
        }
        return detail.contains("SrpAuthFailed")
            ? "Le code n'était pas le bon. Réessaie : un nouveau code arrive."
            : "Le jumelage s'est arrêté en route. Garde le Wi-Fi allumé et réessaie."
    }

    private func announce(_ host: PairingHost) {
        let service = NetService(domain: "local.", type: "_remotepairing-pairable-host._tcp.",
                                 name: host.serviceName, port: Int32(host.port))
        service.setTXTRecord(NetService.data(fromTXTRecord: host.txtRecord))
        service.delegate = self
        service.publish()
        self.service = service
    }

    private func stopAnnouncing() {
        service?.stop()
        service = nil
        keeper.stop()
        endBackgroundTask()
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [Self.notificationID])
    }

    private func endBackgroundTask() {
        guard backgroundTask != .invalid else { return }
        UIApplication.shared.endBackgroundTask(backgroundTask)
        backgroundTask = .invalid
    }

    /// Settings covers Anyloc at that moment, so the code also comes as a notification.
    private func show(code: String, from host: PairingHost) {
        guard self.host === host else { return }
        phase = .code(code)
        let content = UNMutableNotificationContent()
        content.title = "Ton code Anyloc : \(code)"
        content.body = "Tape-le dans les Réglages de l'iPhone."
        content.sound = .default
        content.interruptionLevel = .active
        UNUserNotificationCenter.current().add(
            UNNotificationRequest(identifier: Self.notificationID, content: content, trigger: nil))
    }
}

extension OnDevicePairing: NetServiceDelegate {
    nonisolated func netService(_ sender: NetService, didNotPublish errorDict: [String: NSNumber]) {
        Task { @MainActor in
            host?.cancel()
            host = nil
            fail(DeviceError.message("Anyloc n'a pas accès au réseau local. Active-le dans Réglages de l'iPhone › Apps › Anyloc, puis réessaie."),
                 source: "pairing/bonjour")
        }
    }
}

// MARK: - Pairing host

/// One pairing attempt: a listening socket and the identity announced for it.
/// `pair` blocks a thread of its own; everything it needs is set in `init`.
private final class PairingHost: @unchecked Sendable {
    static let refused = "Jumelage refusé"

    let serviceName: String
    let txtRecord: [String: Data]
    let port: UInt16

    private let handle: OpaquePointer
    private let listener: Int32
    private let lock = NSLock()
    private var isCancelled = false
    private var client: Int32 = -1

    init(name: String) throws {
        (listener, port) = try Self.listen()

        var handle: OpaquePointer?
        var id: UnsafeMutablePointer<CChar>?
        var txt: UnsafeMutablePointer<UInt8>?
        var txtLength: UInt = 0
        do {
            try ffiCheck(pairable_host_prepare(name, nil, false, &handle, &id, &txt, &txtLength, nil), "Jumelage")
        } catch {
            Darwin.close(listener)
            throw error
        }
        defer {
            idevice_string_free(id)
            idevice_data_free(txt, txtLength)
        }
        self.handle = handle!
        serviceName = String(cString: id!)
        let plist = try? PropertyListSerialization.propertyList(
            from: Data(bytes: txt!, count: Int(txtLength)), format: nil)
        txtRecord = (plist as? [String: Any] ?? [:]).compactMapValues { value in
            (value as? Data) ?? (value as? String).map { Data($0.utf8) }
        }
    }

    deinit {
        pairable_host_free(handle)
        Darwin.close(listener)
    }

    func cancel() {
        lock.lock()
        isCancelled = true
        // Unblocks the handshake if the iPhone is already connected.
        if client >= 0 { shutdown(client, SHUT_RDWR) }
        lock.unlock()
    }

    func pair(timeout: TimeInterval, onCode: @escaping (String) -> Void) async throws -> Data {
        try await withCheckedThrowingContinuation { cont in
            Thread.detachNewThread { [self] in
                cont.resume(with: Result { try pairBlocking(timeout: timeout, onCode: onCode) })
            }
        }
    }

    private final class CodeHandler {
        let call: (String) -> Void
        init(_ call: @escaping (String) -> Void) { self.call = call }
    }

    private func pairBlocking(timeout: TimeInterval, onCode: @escaping (String) -> Void) throws -> Data {
        let fd = try waitForClient(until: Date().addingTimeInterval(timeout))
        defer {
            lock.lock()
            client = -1
            Darwin.close(fd)
            lock.unlock()
        }

        let handler = CodeHandler(onCode)
        var file: OpaquePointer?
        try withExtendedLifetime(handler) {
            try ffiCheck(pairable_host_accept_fd(handle, fd, { code, context in
                guard let code, let context else { return }
                Unmanaged<CodeHandler>.fromOpaque(context).takeUnretainedValue().call(String(cString: code))
            }, Unmanaged.passUnretained(handler).toOpaque(), nil, &file), Self.refused)
        }
        defer { rp_pairing_file_free(file) }

        var bytes: UnsafeMutablePointer<UInt8>?
        var length: UInt = 0
        try ffiCheck(rp_pairing_file_to_bytes(file, &bytes, &length), "Jumelage")
        defer { idevice_data_free(bytes, length) }
        guard let bytes else { throw DeviceError.message("Le jumelage est vide. Réessaie.") }
        return Data(bytes: bytes, count: Int(length))
    }

    private func waitForClient(until end: Date) throws -> Int32 {
        while Date() < end {
            lock.lock()
            let cancelled = isCancelled
            lock.unlock()
            if cancelled { throw CancellationError() }

            var poller = pollfd(fd: listener, events: Int16(POLLIN), revents: 0)
            guard poll(&poller, 1, 250) > 0 else { continue }
            let fd = accept(listener, nil, nil)
            guard fd >= 0 else { continue }
            lock.lock()
            client = fd
            lock.unlock()
            return fd
        }
        throw DeviceError.message("Le temps est écoulé. Recommence, puis touche « Pair with Anyloc » dans les Réglages de l'iPhone.")
    }

    /// Any free port, over IPv4 and IPv6: Settings may use either.
    private static func listen() throws -> (Int32, UInt16) {
        let fd = socket(AF_INET6, SOCK_STREAM, 0)
        guard fd >= 0 else { throw DeviceError.message("Réseau local indisponible.") }
        var off: Int32 = 0
        setsockopt(fd, IPPROTO_IPV6, IPV6_V6ONLY, &off, socklen_t(MemoryLayout<Int32>.size))

        var address = sockaddr_in6()
        address.sin6_family = sa_family_t(AF_INET6)
        address.sin6_addr = in6addr_any
        var length = socklen_t(MemoryLayout<sockaddr_in6>.size)
        let ok = withUnsafeMutablePointer(to: &address) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                Darwin.bind(fd, $0, length) == 0 && Darwin.listen(fd, 4) == 0 && getsockname(fd, $0, &length) == 0
            }
        }
        guard ok else {
            Darwin.close(fd)
            throw DeviceError.message("Réseau local indisponible.")
        }
        return (fd, UInt16(bigEndian: address.sin6_port))
    }
}
