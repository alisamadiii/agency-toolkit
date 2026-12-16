import Foundation
import SwiftUI

/// Value pushed on the root NavigationStack to open a scan: a new one to run, or a saved one.
nonisolated enum RankRef: Hashable, Sendable {
  case live(ScanRequest)
  case saved(RankScan)

  var request: ScanRequest {
    switch self {
    case .live(let request): request
    case .saved(let scan): scan.request
    }
  }
}

/// Value pushed to open one business's scan history.
nonisolated struct RankBusinessRef: Hashable, Sendable {
  let placeID: String
  let name: String
}

/// What the grid shows when an earlier scan is picked for comparison.
enum RankDisplayMode: String, CaseIterable, Identifiable {
  case current = "Now"
  case previous = "Before"
  case change = "Change"
  var id: Self { self }
}

/// One scan screen: runs a new scan cell by cell and saves it, or loads a saved one.
/// Either way it can load an earlier scan of the same keyword and grid to compare against.
@Observable
final class RankScanSession {
  let request: ScanRequest
  private(set) var scan: RankScan?
  private(set) var points: [RankPoint] = []
  private(set) var isScanning = false
  private(set) var isLoading = false
  private(set) var savedID: String?
  var error: String?

  /// Every scan of this business, for the Compare menu.
  private(set) var history: [RankScan] = []
  private(set) var compareScan: RankScan?
  private(set) var comparePoints: [String: RankPoint] = [:]
  var mode: RankDisplayMode = .current

  @ObservationIgnored private var task: Task<Void, Never>?

  /// Grid cells are fixed by the request, so they're computed once.
  let cells: [GridCell]

  init(ref: RankRef) {
    request = ref.request
    cells = RankService.grid(center: request.center, size: request.gridSize, spacingMeters: request.spacingMeters)
    if case .saved(let scan) = ref {
      self.scan = scan
      savedID = scan.id
    }
  }

  // MARK: - Derived

  var total: Int { cells.count }
  var completed: Int { points.count }
  var progress: Double { total == 0 ? 0 : Double(completed) / Double(total) }
  var summary: RankSummary { RankSummary(points) }
  var compareSummary: RankSummary? { compareScan == nil ? nil : RankSummary(Array(comparePoints.values)) }
  var isSaved: Bool { savedID != nil }
  var createdAt: Date { scan?.createdAt ?? .now }

  var pointsByCell: [String: RankPoint] {
    Dictionary(points.map { ($0.id, $0) }, uniquingKeysWith: { _, new in new })
  }

  /// Earlier scans this one can be compared with, newest first.
  var comparable: [RankScan] {
    guard let scan else { return [] }
    return history.filter { scan.isComparable(with: $0) && $0.createdEpoch < scan.createdEpoch }
  }

  /// Positions gained at a cell against the compared scan. "20+" counts as 21 so entering the
  /// top 20 is an improvement. Nil without a comparison or when either lookup failed.
  func delta(at cellID: String) -> Int? {
    guard compareScan != nil, let now = pointsByCell[cellID], let before = comparePoints[cellID],
          now.error == nil, before.error == nil
    else { return nil }
    return (before.rank ?? 21) - (now.rank ?? 21)
  }

  // MARK: - Loading

  func load() async {
    if scan != nil, points.isEmpty {
      await loadSaved()
    } else if scan == nil, !isScanning, points.isEmpty {
      start()
    }
  }

  private func loadSaved() async {
    guard let scan else { return }
    isLoading = true
    defer { isLoading = false }
    do {
      async let points = RankStore.fetchPoints(scanID: scan.id)
      async let history = RankStore.scans(placeID: scan.placeID)
      (self.points, self.history) = try await (points, history)
      error = nil
    } catch {
      self.error = error.localizedDescription
    }
  }

  // MARK: - Scanning

  func start() {
    guard !isScanning else { return }
    isScanning = true
    error = nil
    points = []
    task = Task { await run() }
  }

  func cancel() {
    task?.cancel()
  }

  private func run() async {
    defer { isScanning = false }
    do {
      let results = try await RankService.scan(request) { [weak self] point in
        guard let self else { return }
        withAnimation(.snappy) { points.append(point) }
      }
      points = results
      let id = try await RankStore.save(request, points: results)
      scan = try await RankStore.fetchScan(id)
      history = (try? await RankStore.scans(placeID: request.placeID)) ?? []
      withAnimation { savedID = id }
    } catch is CancellationError {
      withAnimation { points = [] }
    } catch {
      self.error = error.localizedDescription
    }
  }

  // MARK: - Comparing

  func compare(with other: RankScan?) async {
    guard let other else {
      withAnimation { compareScan = nil; comparePoints = [:]; mode = .current }
      return
    }
    do {
      let loaded = try await RankStore.fetchPoints(scanID: other.id)
      withAnimation {
        compareScan = other
        comparePoints = Dictionary(loaded.map { ($0.id, $0) }, uniquingKeysWith: { _, new in new })
        mode = .change
      }
    } catch {
      self.error = error.localizedDescription
    }
  }

  // MARK: - Sharing

  /// Plain text for the owner: what was measured and how it moved.
  var shareText: String {
    let s = summary
    var lines = [
      "\(request.name) · “\(request.keyword)” · \(createdAt.formatted(date: .abbreviated, time: .omitted))",
      "Google Places rank · \(request.gridSize)×\(request.gridSize) grid, \(RankService.label(forSpacing: request.spacingMeters)) apart",
    ]
    if let avg = s.avgRank {
      var line = "Average rank \(avg.formatted(.number.precision(.fractionLength(1))))"
      if let before = compareSummary?.avgRank {
        line += " (was \(before.formatted(.number.precision(.fractionLength(1)))))"
      }
      lines.append(line)
    } else {
      lines.append("Not in the top 20 anywhere on the grid")
    }
    var top3 = "Top 3 at \(s.top3Share.formatted(.percent.precision(.fractionLength(0)))) of points"
    if let before = compareSummary?.top3Share {
      top3 += " (was \(before.formatted(.percent.precision(.fractionLength(0)))))"
    }
    lines.append(top3)
    lines.append("Found at \(s.foundCount) of \(s.total) points")
    return lines.joined(separator: "\n")
  }
}

/// Local Rank preferences (Settings → Local Rank).
enum RankSettings {
  static let gridSizeKey = "rankGridSize"
  static let spacingMetersKey = "rankSpacingMeters"
  static let defaultGridSize = 5
  static let defaultSpacingMeters = 805

  static var gridSize: Int {
    let stored = UserDefaults.standard.integer(forKey: gridSizeKey)
    return RankService.gridSizes.contains(stored) ? stored : defaultGridSize
  }

  static var spacingMeters: Int {
    let stored = UserDefaults.standard.integer(forKey: spacingMetersKey)
    return RankService.spacingOptions.contains { $0.meters == stored } ? stored : defaultSpacingMeters
  }
}
