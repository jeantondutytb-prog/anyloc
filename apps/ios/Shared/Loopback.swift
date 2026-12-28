import Foundation

enum LoopbackAddress {
    /// The iPhone's side of the tunnel.
    static let interface = "10.7.1.1"
    /// What the app connects to: it comes straight back to the iPhone.
    static let peer = "10.7.0.1"
}

enum Loopback {
    /// Swaps an IPv4 packet's source and destination, so what was sent to
    /// 10.7.0.1 comes back as if 10.7.0.1 had sent it. The checksums stay valid:
    /// they are sums, and the same words are only in another order.
    static func reflected(_ packet: Data) -> Data {
        guard packet.count >= 20, packet[packet.startIndex] >> 4 == 4 else { return packet }
        var out = packet
        let source = out.startIndex + 12
        let destination = source + 4
        let end = destination + 4
        out.replaceSubrange(source..<end, with: Data(packet[destination..<end]) + Data(packet[source..<destination]))
        return out
    }
}
