import Foundation

/// What to scan: one business, one keyword, one grid.
nonisolated struct ScanRequest: Hashable, Sendable {
  let placeID: String
  let name: String
  let keyword: String
  let gridSize: Int
  let spacingMeters: Int
  let center: Coordinate

  var pointCount: Int { gridSize * gridSize }
}

/// One grid cell to look up. Row 0 is the north edge, column 0 the west edge.
nonisolated struct GridCell: Identifiable, Hashable, Sendable {
  let row: Int
  let col: Int
  let coordinate: Coordinate

  var id: String { "\(row)-\(col)" }
}

/// The business's position at one grid cell. Mirrors a `rank_points` row.
nonisolated struct RankPoint: Codable, Identifiable, Hashable, Sendable {
  let row: Int
  let col: Int
  let lat: Double
  let lng: Double
  /// 1…20; nil = not in Google's top 20 at this spot, or the request failed (see `error`).
  var rank: Int?
  var error: String?

  var id: String { "\(row)-\(col)" }
  var coordinate: Coordinate { Coordinate(lat: lat, lng: lng) }
  var isFound: Bool { rank != nil }
}

/// Numbers for one scan's panel, history row and share text.
nonisolated struct RankSummary: Sendable {
  let total: Int
  let foundCount: Int
  /// Average over the points where the business was found; nil when found nowhere.
  let avgRank: Double?
  /// Share of all points (0…1) where the business ranked 1–3.
  let top3Share: Double
  let best: Int?
  let worst: Int?

  init(_ points: [RankPoint]) {
    let ranks = points.compactMap(\.rank)
    total = points.count
    foundCount = ranks.count
    avgRank = ranks.isEmpty ? nil : Double(ranks.reduce(0, +)) / Double(ranks.count)
    top3Share = points.isEmpty ? 0 : Double(ranks.filter { $0 <= 3 }.count) / Double(points.count)
    best = ranks.min()
    worst = ranks.max()
  }
}

/// Geo-grid rank audit: one Google Places Text Search per grid cell, biased to that spot, and the
/// business's 1-based position in the results is its rank there. Text Search is a proxy for the
/// Maps local pack, not a screenshot of it, so the UI calls this a "Google Places rank".
nonisolated enum RankService {
  static let gridSizes = [3, 5, 7]
  static let maxGridSize = 7
  /// Distance between neighbouring cells. Stored in meters.
  static let spacingOptions: [(meters: Int, label: String)] = [(402, "¼ mi"), (805, "½ mi"), (1609, "1 mi")]
  /// Google's Text Search Pro rate ($32 per 1,000). Requests here ask for `places.id` only, which
  /// bills under the cheaper Essentials SKU with a monthly free tier, so this is the ceiling.
  static let maxCostPerCall = 0.032
  /// Google returns at most 20 results per page; "20+" is the floor.
  static let pageSize = 20

  static func label(forSpacing meters: Int) -> String {
    spacingOptions.first { $0.meters == meters }?.label ?? "\(meters) m"
  }

  /// "barber near me" → "barber". With "near me" Google ranks around the caller's IP, not the bias.
  static func normalizedKeyword(_ keyword: String) -> String {
    var text = keyword.trimmingCharacters(in: .whitespacesAndNewlines)
    let suffixes = ["near me", "nearby", "near by"]
    for suffix in suffixes where text.lowercased().hasSuffix(suffix) {
      text = String(text.dropLast(suffix.count)).trimmingCharacters(in: .whitespacesAndNewlines)
    }
    return text
  }

  // MARK: - Grid

  /// `size`×`size` cells centred on the business, `spacingMeters` apart. Row 0 is north.
  static func grid(center: Coordinate, size: Int, spacingMeters: Int) -> [GridCell] {
    let latStep = Double(spacingMeters) / 111_320
    let lngStep = Double(spacingMeters) / (111_320 * cos(center.lat * .pi / 180))
    let half = Double(size - 1) / 2
    var cells: [GridCell] = []
    for row in 0..<size {
      for col in 0..<size {
        let lat = center.lat - (Double(row) - half) * latStep
        let lng = center.lng + (Double(col) - half) * lngStep
        cells.append(GridCell(row: row, col: col, coordinate: Coordinate(lat: round5(lat), lng: round5(lng))))
      }
    }
    return cells
  }

  private static func round5(_ value: Double) -> Double { (value * 100_000).rounded() / 100_000 }

  // MARK: - Scan

  /// Looks up every cell, at most `concurrency` at a time, calling `onPoint` as each one lands.
  /// A failed cell comes back with `error` set instead of stopping the scan. Cancelling the
  /// calling task cancels the lookups still in flight and throws `CancellationError`.
  static func scan(
    _ request: ScanRequest, concurrency: Int = 4,
    onPoint: @escaping @MainActor @Sendable (RankPoint) -> Void
  ) async throws -> [RankPoint] {
    let key = try apiKey()
    let cells = grid(center: request.center, size: request.gridSize, spacingMeters: request.spacingMeters)
    var results: [RankPoint] = []
    results.reserveCapacity(cells.count)

    try await withThrowingTaskGroup(of: RankPoint.self) { group in
      var next = 0
      func enqueue() {
        guard next < cells.count else { return }
        let cell = cells[next]
        next += 1
        group.addTask { try await point(cell, request: request, key: key) }
      }
      for _ in 0..<min(concurrency, cells.count) { enqueue() }
      while let point = try await group.next() {
        results.append(point)
        await onPoint(point)
        enqueue()
      }
    }
    return results.sorted { ($0.row, $0.col) < ($1.row, $1.col) }
  }

  private static func point(_ cell: GridCell, request: ScanRequest, key: String) async throws -> RankPoint {
    try Task.checkCancellation()
    var point = RankPoint(row: cell.row, col: cell.col, lat: cell.coordinate.lat, lng: cell.coordinate.lng)
    do {
      point.rank = try await rank(
        of: request.placeID, keyword: request.keyword, at: cell.coordinate,
        radiusMeters: Double(request.spacingMeters) / 2, key: key
      )
    } catch is CancellationError {
      throw CancellationError()
    } catch let error as URLError where error.code == .cancelled {
      throw CancellationError()
    } catch {
      point.error = error.localizedDescription
    }
    return point
  }

  /// One Text Search biased to `location`; one retry after a second on 429 or 5xx.
  static func rank(
    of placeID: String, keyword: String, at location: Coordinate, radiusMeters: Double, key: String
  ) async throws -> Int? {
    let ids = try await searchIDs(keyword, at: location, radiusMeters: radiusMeters, key: key, retry: true)
    guard let index = ids.firstIndex(of: placeID) else { return nil }
    return index + 1
  }

  /// Settings → Test: one search near the Googleplex; returns how many places came back.
  static func testSearch() async throws -> Int {
    let key = try apiKey()
    return try await searchIDs("coffee", at: Coordinate(lat: 37.4220, lng: -122.0841),
                               radiusMeters: 400, key: key, retry: false).count
  }

  // MARK: - Plumbing

  private static func searchIDs(
    _ query: String, at location: Coordinate, radiusMeters: Double, key: String, retry: Bool
  ) async throws -> [String] {
    var request = URLRequest(url: URL(string: "https://places.googleapis.com/v1/places:searchText")!)
    request.httpMethod = "POST"
    request.timeoutInterval = 20
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setGoogleAPIKey(key)
    request.setValue("places.id", forHTTPHeaderField: "X-Goog-FieldMask")
    request.httpBody = try JSONEncoder().encode(SearchBody(
      textQuery: query,
      locationBias: .init(circle: .init(center: .init(latitude: location.lat, longitude: location.lng),
                                        radius: min(max(radiusMeters, 1), 50_000)))
    ))

    do {
      return try await send(request)
    } catch PlacesError.http(let status, _) where retry && (status == 429 || status >= 500) {
      try await Task.sleep(for: .seconds(1))
      return try await send(request)
    }
  }

  private static func send(_ request: URLRequest) async throws -> [String] {
    let (data, response) = try await URLSession.shared.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    guard (200..<300).contains(status) else {
      let message = (try? JSONDecoder().decode(ErrorResponse.self, from: data))?.error.message
        ?? String(data: data, encoding: .utf8) ?? ""
      throw PlacesError.http(status: status, message: message)
    }
    guard let decoded = try? JSONDecoder().decode(SearchResponse.self, from: data) else {
      throw PlacesError.decoding
    }
    return (decoded.places ?? []).map(\.id)
  }

  private static func apiKey() throws -> String {
    guard let key = Keychain.get(.placesAPIKey) else { throw PlacesError.missingKey }
    return key
  }

  private struct SearchBody: Encodable {
    let textQuery: String
    var pageSize = RankService.pageSize
    /// Text Search's default and the closest stand-in for how Maps orders results.
    var rankPreference = "RELEVANCE"
    var languageCode = "en"
    var regionCode = "us"
    let locationBias: LocationBias

    struct LocationBias: Encodable { let circle: Circle }
    struct Circle: Encodable {
      let center: Center
      let radius: Double
    }
    struct Center: Encodable {
      let latitude: Double
      let longitude: Double
    }
  }

  private struct SearchResponse: Decodable {
    struct Place: Decodable { let id: String }
    let places: [Place]?
  }

  private struct ErrorResponse: Decodable {
    struct Body: Decodable { let message: String }
    let error: Body
  }
}
