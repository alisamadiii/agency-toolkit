import MapKit
import SwiftUI

/// The grid: one badge per cell with the business's rank there, the shop in the middle,
/// and the numbers below. Runs a new scan on open, or shows a saved one.
struct RankScanView: View {
  let ref: RankRef

  @Environment(Router.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var session: RankScanSession
  @State private var camera: MapCameraPosition
  @State private var confirmDelete = false

  init(ref: RankRef) {
    self.ref = ref
    _session = State(initialValue: RankScanSession(ref: ref))
    let request = ref.request
    let span = Double(request.spacingMeters * (request.gridSize + 1))
    _camera = State(initialValue: .region(MKCoordinateRegion(
      center: request.center.clLocation, latitudinalMeters: span, longitudinalMeters: span
    )))
  }

  var body: some View {
    Map(position: $camera) {
      mapContent
    }
    .mapStyle(.standard(pointsOfInterest: .excludingAll))
    .mapControls {
      MapCompass()
    }
    .safeAreaInset(edge: .bottom, spacing: 0) { panel }
    .navigationTitle(session.request.name)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar { toolbarMenu }
    .task {
      await session.load()
      #if DEBUG
      // `SIMCTL_CHILD_AGENCY_RANK_COMPARE=1` compares a saved scan with the one before it.
      if ProcessInfo.processInfo.environment["AGENCY_RANK_COMPARE"] != nil, let earlier = session.comparable.first {
        await session.compare(with: earlier)
      }
      #endif
    }
    .onDisappear { session.cancel() }
    .sensoryFeedback(.success, trigger: session.savedID)
    .confirmationDialog("Delete this scan?", isPresented: $confirmDelete, titleVisibility: .visible) {
      Button("Delete Scan", role: .destructive) {
        Task { await deleteScan() }
      }
    } message: {
      Text("The scan and its \(session.total) points are removed.")
    }
  }

  // MARK: - Map

  @MapContentBuilder
  private var mapContent: some MapContent {
    let points = session.pointsByCell
    ForEach(session.cells) { cell in
      Annotation("", coordinate: cell.coordinate.clLocation, anchor: .center) {
        RankBadge(
          point: points[cell.id],
          before: session.comparePoints[cell.id],
          delta: session.delta(at: cell.id),
          mode: session.mode
        )
      }
      .annotationTitles(.hidden)
    }
    Annotation(session.request.name, coordinate: session.request.center.clLocation, anchor: .center) {
      EndpointPin(symbol: "star.fill")
    }
    .annotationTitles(.hidden)
  }

  // MARK: - Bottom panel

  private var panel: some View {
    VStack(alignment: .leading, spacing: 14) {
      header

      if let error = session.error {
        HStack(alignment: .firstTextBaseline) {
          Label(error, systemImage: "exclamationmark.triangle.fill")
            .font(.footnote)
            .foregroundStyle(.red)
          Spacer(minLength: 8)
          if !session.isSaved, !session.isScanning {
            Button("Retry") { session.start() }
              .font(.footnote.bold())
          }
        }
      }

      if session.isScanning {
        ProgressView(value: session.progress)
          .animation(.snappy, value: session.progress)
        Button(role: .cancel) {
          session.cancel()
        } label: {
          Text("Cancel Scan")
            .font(.headline)
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.bordered)
        .controlSize(.large)
      } else if !session.points.isEmpty {
        if session.compareScan != nil {
          Picker("Show", selection: $session.mode) {
            ForEach(RankDisplayMode.allCases) { Text($0.rawValue).tag($0) }
          }
          .pickerStyle(.segmented)
        }
        RankSummaryRow(summary: session.summary, before: session.compareSummary)
        legend
      } else if session.isLoading {
        ProgressView().frame(maxWidth: .infinity)
      }
    }
    .padding(.horizontal)
    .padding(.top, 16)
    .padding(.bottom, 8)
    .background {
      UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22)
        .fill(Color(.systemBackground))
        .shadow(color: .black.opacity(0.12), radius: 10, y: -2)
        .ignoresSafeArea(edges: .bottom)
    }
  }

  private var header: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("“\(session.request.keyword)”")
        .font(.headline)
      Group {
        if session.isScanning {
          Text("Searching \(session.completed) of \(session.total) points…")
        } else if let compare = session.compareScan {
          Text("\(session.createdAt.formatted(.dateTime.month(.abbreviated).day())) vs \(compare.createdAt.formatted(.dateTime.month(.abbreviated).day())) · \(gridLabel)")
        } else {
          Text("\(session.createdAt.formatted(.dateTime.month(.abbreviated).day().year())) · \(gridLabel)")
        }
      }
      .font(.subheadline)
      .foregroundStyle(.secondary)
      .monospacedDigit()
    }
  }

  private var gridLabel: String {
    "\(session.request.gridSize)×\(session.request.gridSize), \(RankService.label(forSpacing: session.request.spacingMeters)) apart"
  }

  private var legend: some View {
    HStack(spacing: 12) {
      if session.mode == .change {
        legendItem(.green, "Up")
        legendItem(.red, "Down")
        legendItem(.gray, "Same")
      } else {
        legendItem(.green, "1–3")
        legendItem(.yellow, "4–10")
        legendItem(.red, "11–20")
        legendItem(.gray, "20+")
      }
      Spacer()
    }
    .font(.caption)
    .foregroundStyle(.secondary)
  }

  private func legendItem(_ color: Color, _ text: String) -> some View {
    HStack(spacing: 4) {
      RoundedRectangle(cornerRadius: 3).fill(color).frame(width: 10, height: 10)
      Text(text)
    }
  }

  // MARK: - Toolbar

  private var toolbarMenu: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      Menu {
        Menu {
          Button("None") { Task { await session.compare(with: nil) } }
            .disabled(session.compareScan == nil)
          ForEach(session.comparable) { scan in
            Button {
              Task { await session.compare(with: scan) }
            } label: {
              if scan.id == session.compareScan?.id {
                Label(scan.createdAt.formatted(date: .abbreviated, time: .omitted), systemImage: "checkmark")
              } else {
                Text(scan.createdAt.formatted(date: .abbreviated, time: .omitted))
              }
            }
          }
        } label: {
          Label("Compare With", systemImage: "arrow.left.arrow.right")
        }
        .disabled(session.comparable.isEmpty)

        ShareLink(item: session.shareText) {
          Label("Share Summary", systemImage: "square.and.arrow.up")
        }
        .disabled(session.points.isEmpty || session.isScanning)

        Button("Scan Again", systemImage: "arrow.clockwise") {
          router.path.append(RankRef.live(session.request))
        }
        .disabled(session.isScanning)

        if session.isSaved {
          Divider()
          Button("Delete Scan", systemImage: "trash", role: .destructive) { confirmDelete = true }
        }
      } label: {
        Image(systemName: "ellipsis.circle")
      }
      .disabled(session.isScanning)
    }
  }

  private func deleteScan() async {
    guard let id = session.savedID else { return }
    do {
      try await RankStore.delete(scanID: id)
      dismiss()
    } catch {
      session.error = error.localizedDescription
    }
  }
}
