import NetworkExtension

/// Loops 10.7.0.1 back to this iPhone, so Anyloc can reach the iPhone's own
/// developer services (see OnDeviceLocationService). Nothing leaves the phone:
/// the only route is 10.7.0.1, every other connection stays out of the tunnel.
///
/// Based on LocalDevVPN / StosVPN (https://github.com/jkcoxson/LocalDevVPN),
/// Copyright (c) 2025 SideStore Team, which did this as a separate App Store
/// app until December 2026.
final class PacketTunnelProvider: NEPacketTunnelProvider {
    override func startTunnel(options: [String: NSObject]?, completionHandler: @escaping (Error?) -> Void) {
        let ipv4 = NEIPv4Settings(addresses: [LoopbackAddress.interface], subnetMasks: ["255.255.255.255"])
        ipv4.includedRoutes = [NEIPv4Route(destinationAddress: LoopbackAddress.peer, subnetMask: "255.255.255.255")]
        ipv4.excludedRoutes = [.default()]

        let settings = NEPacketTunnelNetworkSettings(tunnelRemoteAddress: LoopbackAddress.peer)
        settings.ipv4Settings = ipv4
        setTunnelNetworkSettings(settings) { [weak self] error in
            if error == nil { self?.loopPackets() }
            completionHandler(error)
        }
    }

    override func stopTunnel(with reason: NEProviderStopReason, completionHandler: @escaping () -> Void) {
        completionHandler()
    }

    private func loopPackets() {
        packetFlow.readPackets { [weak self] packets, protocols in
            guard let self else { return }
            self.packetFlow.writePackets(packets.map(Loopback.reflected), withProtocols: protocols)
            self.loopPackets()
        }
    }
}
