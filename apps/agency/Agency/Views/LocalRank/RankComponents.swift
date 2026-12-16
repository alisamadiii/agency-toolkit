import SwiftUI

/// Colour band for a rank: green on the podium, yellow on page one, red further down, grey if absent.
enum RankTier {
  case top, page, low, missing, failed, pending

  init(rank: Int?, error: String?) {
    if error != nil { self = .failed } else if let rank {
      self = rank <= 3 ? .top : rank <= 10 ? .page : .low
    } else {
      self = .missing
    }
  }

  var color: Color {
    switch self {
    case .top: .green
    case .page: .yellow
    case .low: .red
    case .missing: .gray
    case .failed: .secondary
    case .pending: .clear
    }
  }
}

/// Grid cell marker. Shows the rank, the earlier rank, or the change, depending on `mode`.
struct RankBadge: View {
  let point: RankPoint?
  var before: RankPoint?
  var delta: Int?
  var mode: RankDisplayMode = .current
  var size: CGFloat = 30

  var body: some View {
    ZStack {
      RoundedRectangle(cornerRadius: size * 0.28)
        .fill(fill)
        .overlay(RoundedRectangle(cornerRadius: size * 0.28).strokeBorder(.white, lineWidth: 2))
        .shadow(color: .black.opacity(0.2), radius: 2, y: 1)
      label
        .font(.system(size: size * 0.42, weight: .bold, design: .rounded))
        .minimumScaleFactor(0.6)
        .lineLimit(1)
        .padding(.horizontal, 3)
    }
    .foregroundStyle(textColor)
    .frame(width: size, height: size)
    .animation(.snappy, value: point)
    .animation(.snappy, value: mode)
  }

  private var shown: RankPoint? { mode == .previous ? before : point }

  @ViewBuilder
  private var label: some View {
    switch mode {
    case .change:
      if let delta {
        Text(delta == 0 ? "=" : delta > 0 ? "+\(delta)" : "\(delta)")
      } else {
        rankText(shown)
      }
    case .current, .previous:
      rankText(shown)
    }
  }

  @ViewBuilder
  private func rankText(_ point: RankPoint?) -> some View {
    if let point {
      if point.error != nil {
        Image(systemName: "exclamationmark").font(.system(size: size * 0.42, weight: .bold))
      } else if let rank = point.rank {
        Text("\(rank)")
      } else {
        Text("20+").font(.system(size: size * 0.34, weight: .bold, design: .rounded))
      }
    } else {
      EmptyView()
    }
  }

  private var fill: Color {
    if mode == .change {
      guard let delta else { return Color(.systemBackground) }
      return delta > 0 ? .green : delta < 0 ? .red : .gray
    }
    guard let shown else { return Color(.systemBackground).opacity(0.6) }
    return RankTier(rank: shown.rank, error: shown.error).color
  }

  private var textColor: Color {
    if mode == .change, delta == nil { return .secondary }
    if shown == nil { return .secondary }
    if mode != .change, let shown, RankTier(rank: shown.rank, error: shown.error) == .page { return .black }
    return .white
  }
}

/// Avg rank, top-3 share and found count in a row, with the change against an earlier scan.
struct RankSummaryRow: View {
  let summary: RankSummary
  var before: RankSummary?

  var body: some View {
    HStack(spacing: 0) {
      stat("Avg rank", value: summary.avgRank.map { $0.formatted(.number.precision(.fractionLength(1))) } ?? "20+",
           change: avgChange, improvedWhenNegative: true)
      Divider().frame(height: 32)
      stat("Top 3", value: summary.top3Share.formatted(.percent.precision(.fractionLength(0))),
           change: top3Change, improvedWhenNegative: false)
      Divider().frame(height: 32)
      stat("Found", value: "\(summary.foundCount)/\(summary.total)",
           change: foundChange, improvedWhenNegative: false)
    }
  }

  private var avgChange: String? {
    guard let before, let now = summary.avgRank, let was = before.avgRank else { return nil }
    let diff = now - was
    return diff == 0 ? "=" : (diff > 0 ? "+" : "") + diff.formatted(.number.precision(.fractionLength(1)))
  }

  private var top3Change: String? {
    guard let before else { return nil }
    let diff = summary.top3Share - before.top3Share
    return diff == 0 ? "=" : (diff > 0 ? "+" : "") + diff.formatted(.percent.precision(.fractionLength(0)))
  }

  private var foundChange: String? {
    guard let before else { return nil }
    let diff = summary.foundCount - before.foundCount
    return diff == 0 ? "=" : diff > 0 ? "+\(diff)" : "\(diff)"
  }

  private func stat(_ title: String, value: String, change: String?, improvedWhenNegative: Bool) -> some View {
    VStack(spacing: 2) {
      Text(value)
        .font(.title3.weight(.semibold))
        .monospacedDigit()
      HStack(spacing: 4) {
        Text(title)
        if let change {
          Text(change)
            .fontWeight(.semibold)
            .foregroundStyle(changeColor(change, improvedWhenNegative: improvedWhenNegative))
        }
      }
      .font(.caption)
      .foregroundStyle(.secondary)
    }
    .frame(maxWidth: .infinity)
  }

  private func changeColor(_ change: String, improvedWhenNegative: Bool) -> Color {
    if change == "=" { return .secondary }
    let negative = change.hasPrefix("-")
    return negative == improvedWhenNegative ? .green : .red
  }
}

/// One saved scan in a list: date, grid and the headline numbers.
struct RankScanRow: View {
  let scan: RankScan

  var body: some View {
    HStack(spacing: 12) {
      ZStack {
        RoundedRectangle(cornerRadius: 9)
          .fill(RankTier(rank: scan.avgRank.map { Int($0.rounded()) }, error: nil).color)
        Text(scan.avgRank.map { $0.formatted(.number.precision(.fractionLength(1))) } ?? "20+")
          .font(.system(size: 13, weight: .bold, design: .rounded))
          .foregroundStyle(scan.avgRank.map { $0.rounded() > 3 && $0.rounded() <= 10 } == true ? .black : .white)
          .minimumScaleFactor(0.7)
          .padding(.horizontal, 2)
      }
      .frame(width: 40, height: 40)

      VStack(alignment: .leading, spacing: 2) {
        Text(scan.createdAt.formatted(date: .abbreviated, time: .shortened))
        Text("\(scan.gridSize)×\(scan.gridSize) · \(RankService.label(forSpacing: scan.spacingMeters)) · \(scan.top3Share.formatted(.percent.precision(.fractionLength(0)))) top 3")
          .font(.subheadline)
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
      Spacer(minLength: 8)
      change
    }
  }

  /// Move against the previous scan of the same keyword: positions gained or lost on average.
  @ViewBuilder
  private var change: some View {
    if let was = scan.prevAvgRank, let now = scan.avgRank {
      let diff = was - now
      if abs(diff) < 0.05 {
        Image(systemName: "equal")
          .font(.caption.weight(.semibold))
          .foregroundStyle(.secondary)
      } else {
        Label(abs(diff).formatted(.number.precision(.fractionLength(1))),
              systemImage: diff > 0 ? "arrow.up" : "arrow.down")
          .font(.caption.weight(.semibold))
          .foregroundStyle(diff > 0 ? .green : .red)
          .monospacedDigit()
      }
    } else if scan.prevID != nil, scan.avgRank != nil {
      Label("New", systemImage: "arrow.up")
        .font(.caption.weight(.semibold))
        .foregroundStyle(.green)
    } else if scan.prevID != nil, scan.prevAvgRank != nil {
      Label("Lost", systemImage: "arrow.down")
        .font(.caption.weight(.semibold))
        .foregroundStyle(.red)
    }
  }
}
