import XCTest

final class LoopbackTests: XCTestCase {
    /// 20-byte IPv4 header, 10.7.1.1 → 10.7.0.1, then a 4-byte payload.
    private let packet = Data([
        0x45, 0, 0, 24, 0, 1, 0, 0, 64, 6, 0xAB, 0xCD,
        10, 7, 1, 1,
        10, 7, 0, 1,
        1, 2, 3, 4,
    ])

    func testSwapsAddressesOnly() {
        var expected = packet
        expected.replaceSubrange(12..<20, with: [10, 7, 0, 1, 10, 7, 1, 1])
        XCTAssertEqual(Loopback.reflected(packet), expected)
    }

    func testWorksOnASliceWithAnOffset() {
        let slice = (Data([9, 9, 9]) + packet).dropFirst(3)
        XCTAssertEqual(Data(Loopback.reflected(slice)), Loopback.reflected(packet))
    }

    func testLeavesOtherPacketsAlone() {
        let short = Data([0x45, 0, 0])
        XCTAssertEqual(Loopback.reflected(short), short)
        var ipv6 = packet
        ipv6[0] = 0x60
        XCTAssertEqual(Loopback.reflected(ipv6), ipv6)
    }
}
