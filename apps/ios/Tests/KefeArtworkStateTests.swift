import XCTest
import UIKit
@testable import KEFE

final class KefeArtworkStateTests: XCTestCase {
    @MainActor
    func testRepeatedUpdatesPreserveArtwork() throws {
        let state = KefeArtworkState()
        let request = try XCTUnwrap(state.select("https://example.com/cover.jpg"))
        XCTAssertNil(state.select("https://example.com/cover.jpg"), "Do not duplicate in-flight requests")
        XCTAssertTrue(state.complete(request, image: image()))
        let artwork = try XCTUnwrap(state.artwork)
        XCTAssertNil(state.select("https://example.com/cover.jpg"))
        XCTAssertTrue(state.artwork === artwork, "Metadata/lyric updates must retain the same artwork")
    }

    @MainActor
    func testClearAndTrackChangeRejectStaleResponses() throws {
        let state = KefeArtworkState()
        let first = try XCTUnwrap(state.select("https://example.com/a.jpg"))
        XCTAssertNil(state.select(""))
        XCTAssertFalse(state.complete(first, image: image()))
        XCTAssertNil(state.artwork)
        let second = try XCTUnwrap(state.select("https://example.com/b.jpg"))
        let third = try XCTUnwrap(state.select("https://example.com/a.jpg"))
        XCTAssertFalse(state.complete(first, image: image()), "Same URL from an older generation is still stale")
        XCTAssertFalse(state.complete(second, image: image()))
        XCTAssertTrue(state.complete(third, image: image()))
    }

    @MainActor
    func testFailedDownloadCanRetryAndInvalidURLClearsArtwork() throws {
        let state = KefeArtworkState()
        let request = try XCTUnwrap(state.select("https://example.com/a.jpg"))
        XCTAssertFalse(state.complete(request, image: nil))
        let retry = try XCTUnwrap(state.select("https://example.com/a.jpg"))
        XCTAssertTrue(state.complete(retry, image: image()))
        XCTAssertNil(state.select("blob:https://example.com/local"))
        XCTAssertNil(state.artwork)
    }

    @MainActor
    func testTrackChangeWithSameCoverInvalidatesPendingRequest() throws {
        let state = KefeArtworkState()
        let first = try XCTUnwrap(state.select("https://example.com/album.jpg", trackID: "first"))
        let second = try XCTUnwrap(state.select("https://example.com/album.jpg", trackID: "second"))
        XCTAssertFalse(state.complete(first, image: image()))
        XCTAssertTrue(state.complete(second, image: image()))
        let artwork = try XCTUnwrap(state.artwork)
        XCTAssertNil(state.select("https://example.com/album.jpg", trackID: "second"))
        XCTAssertTrue(state.artwork === artwork)
        XCTAssertNil(state.select(""))
        XCTAssertNil(state.artwork)
        XCTAssertFalse(state.complete(second, image: image()))
    }

    @MainActor
    private func image() -> UIImage {
        UIGraphicsImageRenderer(size: CGSize(width: 2, height: 2)).image { context in
            UIColor.red.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 2, height: 2))
        }
    }
}
