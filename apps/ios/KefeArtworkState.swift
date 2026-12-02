import MediaPlayer
import UIKit

/// Main-thread artwork state, separate from networking so stale responses can be tested.
@MainActor
final class KefeArtworkState {
    struct Request: Equatable {
        let url: URL
        let revision: Int
    }

    private(set) var currentURL = ""
    private(set) var currentTrackID = ""
    private(set) var artwork: MPMediaItemArtwork?
    private var revision = 0
    private var pending = false

    func select(_ urlString: String, trackID: String = "") -> Request? {
        if urlString != currentURL || trackID != currentTrackID {
            revision += 1
            currentURL = urlString
            currentTrackID = trackID
            artwork = nil
            pending = false
        }
        guard artwork == nil, !pending, let url = URL(string: urlString),
              ["https", "http"].contains(url.scheme?.lowercased() ?? "") else { return nil }
        pending = true
        return Request(url: url, revision: revision)
    }

    @discardableResult
    func complete(_ request: Request, image: UIImage?) -> Bool {
        guard request.revision == revision, request.url.absoluteString == currentURL else { return false }
        pending = false
        guard let image else { return false } // Allow a subsequent update to retry a failed download.
        artwork = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
        return true
    }
}
