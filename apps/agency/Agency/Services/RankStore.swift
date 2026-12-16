import Foundation

/// A saved scan with its lead's name. `prev*` come from the scan before it with the same keyword
/// and grid (`LAG` in SQL) so the history list can show the change without a second query.
nonisolated struct RankScan: Decodable, Identifiable, Hashable, Sendable {
  let id: String
  let placeID: String
  let name: String
  let keyword: String
  let gridSize: Int
  let spacingMeters: Int
  let centerLat: Double
  let centerLng: Double
  let avgRank: Double?
  let top3Share: Double
  let foundCount: Int
  let createdEpoch: Double
  let prevID: String?
  let prevAvgRank: Double?
  let prevTop3Share: Double?

  var createdAt: Date { Date(timeIntervalSince1970: createdEpoch) }
  var pointCount: Int { gridSize * gridSize }
  var center: Coordinate { Coordinate(lat: centerLat, lng: centerLng) }

  var request: ScanRequest {
    ScanRequest(placeID: placeID, name: name, keyword: keyword, gridSize: gridSize,
                spacingMeters: spacingMeters, center: center)
  }

  /// Same keyword and grid, so points can be compared cell by cell.
  func isComparable(with other: RankScan) -> Bool {
    other.id != id && other.placeID == placeID && other.keyword == keyword
      && other.gridSize == gridSize && other.spacingMeters == spacingMeters
  }

  enum CodingKeys: String, CodingKey {
    case id, name, keyword
    case placeID = "place_id"
    case gridSize = "grid_size"
    case spacingMeters = "spacing_meters"
    case centerLat = "center_lat"
    case centerLng = "center_lng"
    case avgRank = "avg_rank"
    case top3Share = "top3_share"
    case foundCount = "found_count"
    case createdEpoch = "created_epoch"
    case prevID = "prev_id"
    case prevAvgRank = "prev_avg_rank"
    case prevTop3Share = "prev_top3_share"
  }
}

/// One row of the Local Rank home list: a business and how much has been scanned for it.
nonisolated struct RankBusiness: Decodable, Identifiable, Hashable, Sendable {
  let placeID: String
  let name: String
  let category: String
  let scanCount: Int
  let keywordCount: Int
  let lastEpoch: Double

  var id: String { placeID }
  var lastScanAt: Date { Date(timeIntervalSince1970: lastEpoch) }

  enum CodingKeys: String, CodingKey {
    case name, category
    case placeID = "place_id"
    case scanCount = "scan_count"
    case keywordCount = "keyword_count"
    case lastEpoch = "last_epoch"
  }
}

/// Local Rank storage: `rank_scans` and `rank_points` in the Lead Tracker database.
/// The phone owns these tables; lead-finder's dashboard doesn't read them.
nonisolated enum RankStore {
  private static let scanColumns = """
    s.id::text AS id, s.place_id, l.name, s.keyword, s.grid_size, s.spacing_meters,
    s.center_lat, s.center_lng, s.avg_rank::float8 AS avg_rank, s.top3_share::float8 AS top3_share,
    s.found_count, extract(epoch FROM s.created_at)::float8 AS created_epoch
    """

  /// Every business with at least one scan, most recently scanned first.
  static func businesses() async throws -> [RankBusiness] {
    try await NeonClient.query(
      """
      SELECT l.place_id, l.name, l.category, count(*)::int AS scan_count,
             count(DISTINCT s.keyword)::int AS keyword_count,
             extract(epoch FROM max(s.created_at))::float8 AS last_epoch
      FROM rank_scans s JOIN leads l ON l.place_id = s.place_id
      GROUP BY l.place_id, l.name, l.category
      ORDER BY last_epoch DESC
      """
    )
  }

  /// All scans for one business, newest first within each keyword, each with its predecessor.
  static func scans(placeID: String) async throws -> [RankScan] {
    try await NeonClient.query(
      """
      SELECT \(scanColumns),
             LAG(s.id::text) OVER w AS prev_id,
             LAG(s.avg_rank::float8) OVER w AS prev_avg_rank,
             LAG(s.top3_share::float8) OVER w AS prev_top3_share
      FROM rank_scans s JOIN leads l ON l.place_id = s.place_id
      WHERE s.place_id = $1
      WINDOW w AS (PARTITION BY s.keyword, s.grid_size, s.spacing_meters ORDER BY s.created_at)
      ORDER BY s.keyword, s.created_at DESC
      """,
      [placeID]
    )
  }

  static func fetchScan(_ id: String) async throws -> RankScan {
    let rows: [RankScan] = try await NeonClient.query(
      """
      SELECT \(scanColumns), NULL::text AS prev_id, NULL::float8 AS prev_avg_rank, NULL::float8 AS prev_top3_share
      FROM rank_scans s JOIN leads l ON l.place_id = s.place_id
      WHERE s.id = $1::uuid
      """,
      [id]
    )
    guard let scan = rows.first else { throw NeonError.decoding("scan not found") }
    return scan
  }

  static func fetchPoints(scanID: String) async throws -> [RankPoint] {
    try await NeonClient.query(
      """
      SELECT "row", col, lat, lng, rank, error FROM rank_points
      WHERE scan_id = $1::uuid ORDER BY "row", col
      """,
      [scanID]
    )
  }

  /// Keywords used before, most recent first.
  static func recentKeywords(limit: Int = 8) async throws -> [String] {
    let rows: [KeywordRow] = try await NeonClient.query(
      "SELECT keyword FROM rank_scans GROUP BY keyword ORDER BY max(created_at) DESC LIMIT \(limit)"
    )
    return rows.map(\.keyword)
  }

  /// Saves the scan and all its points in one statement; returns the new scan id.
  static func save(_ request: ScanRequest, points: [RankPoint]) async throws -> String {
    let summary = RankSummary(points)
    let rows: [IDRow] = try await NeonClient.query(
      """
      WITH s AS (
        INSERT INTO rank_scans (place_id, keyword, grid_size, spacing_meters, center_lat, center_lng,
                                avg_rank, top3_share, found_count)
        VALUES ($1, $2, $3::int, $4::int, $5::float8, $6::float8, $7::real, $8::real, $9::int)
        RETURNING id
      ), p AS (
        INSERT INTO rank_points (scan_id, "row", col, lat, lng, rank, error)
        SELECT s.id, x."row", x.col, x.lat, x.lng, x.rank, x.error
        FROM s, json_to_recordset($10::json)
             AS x("row" int, col int, lat float8, lng float8, rank int, error text)
        RETURNING 1
      )
      SELECT id::text AS id FROM s
      """,
      [request.placeID, request.keyword, String(request.gridSize), String(request.spacingMeters),
       String(request.center.lat), String(request.center.lng),
       summary.avgRank.map { String($0) }, String(summary.top3Share), String(summary.foundCount),
       String(decoding: try JSONEncoder().encode(points), as: UTF8.self)]
    )
    guard let id = rows.first?.id else { throw NeonError.decoding("scan not saved") }
    return id
  }

  static func delete(scanID: String) async throws {
    let _: [Empty] = try await NeonClient.query("DELETE FROM rank_scans WHERE id = $1::uuid", [scanID])
  }

  private struct Empty: Decodable {}
  private struct IDRow: Decodable { let id: String }
  private struct KeywordRow: Decodable { let keyword: String }
}
