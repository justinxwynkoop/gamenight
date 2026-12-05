import Foundation
import MusicKit

/// Apple Music permission and the playlists in the library signed into this Apple TV.
@MainActor
@Observable
final class MusicLibrary {
    private(set) var status: MusicAuthorization.Status = MusicAuthorization.currentStatus
    private(set) var playlists: [Playlist] = []
    private(set) var isLoading = false
    private(set) var errorMessage: String?

    func requestAccess() async {
        status = await MusicAuthorization.request()
    }

    func loadPlaylists() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let response = try await MusicLibraryRequest<Playlist>().response()
            var all = Array(response.items)
            var batch = response.items
            while batch.hasNextBatch, let next = try await batch.nextBatch() {
                all += next
                batch = next
            }
            playlists = all.sorted {
                $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
            }
        } catch {
            errorMessage = "Couldn't load playlists: \(error.localizedDescription)"
        }
    }

    /// Titles of music videos in the last playlist loaded that have no song version to play, so the setup screen can say so.
    private(set) var leftOut: [String] = []

    /// Every song in the playlist. A music video is swapped for the song version of it from the Apple Music
    /// catalog (the screen stays dark, and the song plays like any other); one with no song version is left out.
    func songs(in playlist: Playlist) async throws -> [Song] {
        let detailed = try await playlist.with([.tracks])
        guard var batch = detailed.tracks else { return [] }
        var tracks = Array(batch)
        while batch.hasNextBatch, let next = try await batch.nextBatch() {
            tracks += next
            batch = next
        }
        var songs: [Song] = []
        var missing: [String] = []
        var seen = Set<MusicItemID>()
        for track in tracks {
            var song: Song?
            switch track {
            case .song(let s): song = s
            case .musicVideo(let video):
                song = await songVersion(of: video)
                if song == nil { missing.append(video.title) }
            default: break
            }
            if let song, seen.insert(song.id).inserted { songs.append(song) }
        }
        leftOut = missing
        return songs
    }

    /// The catalog song with the same title and artist as a music video.
    private func songVersion(of video: MusicVideo) async -> Song? {
        var search = MusicCatalogSearchRequest(term: "\(video.title) \(video.artistName)", types: [Song.self])
        search.limit = 10
        guard let results = try? await search.response().songs else { return nil }
        func same(_ a: String, _ b: String) -> Bool { a.caseInsensitiveCompare(b) == .orderedSame }
        // Video titles often add "(Official Video)" and the like: match on the part before the bracket too.
        let bare = video.title.split(separator: "(").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? video.title
        return results.first { same($0.title, video.title) && same($0.artistName, video.artistName) }
            ?? results.first { same($0.title, bare) && same($0.artistName, video.artistName) }
            ?? results.first { same($0.title, bare) }
    }
}

extension SongInfo {
    init(song: Song) {
        self.init(
            id: song.id.rawValue,
            title: song.title,
            artistName: song.artistName,
            albumTitle: song.albumTitle,
            genreNames: song.genreNames,
            releaseYear: song.releaseDate.map { Calendar.current.component(.year, from: $0) },
            duration: song.duration
        )
    }
}
