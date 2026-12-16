import SwiftUI

/// Every scan for one business, grouped by keyword, newest first. Tap one to open its grid.
struct RankHistoryView: View {
  let ref: RankBusinessRef

  @Environment(Router.self) private var router
  @State private var scans: [RankScan] = []
  @State private var isLoading = true
  @State private var error: String?
  @State private var showNew = false
  @State private var pendingDelete: RankScan?

  private var keywords: [String] {
    var seen: [String] = []
    for scan in scans where !seen.contains(scan.keyword) { seen.append(scan.keyword) }
    return seen
  }

  var body: some View {
    List {
      if let error {
        Section {
          Label(error, systemImage: "exclamationmark.triangle")
            .foregroundStyle(.red)
            .font(.footnote)
        }
      }
      ForEach(keywords, id: \.self) { keyword in
        Section {
          ForEach(scans.filter { $0.keyword == keyword }) { scan in
            NavigationLink(value: RankRef.saved(scan)) {
              RankScanRow(scan: scan)
            }
            .swipeActions {
              Button("Delete", systemImage: "trash", role: .destructive) {
                pendingDelete = scan
              }
            }
          }
        } header: {
          Text("“\(keyword)”")
        }
      }
    }
    .overlay {
      if scans.isEmpty && isLoading {
        ProgressView()
      } else if scans.isEmpty && error == nil {
        ContentUnavailableView {
          Label("No Scans", systemImage: "mappin.and.ellipse")
        } description: {
          Text("Scan a keyword for \(ref.name) to see where it ranks around the shop.")
        } actions: {
          Button("New Scan") { showNew = true }
            .buttonStyle(.borderedProminent)
        }
      }
    }
    .refreshable { await load() }
    .task { await load() }
    .navigationTitle(ref.name)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        Button {
          showNew = true
        } label: {
          Image(systemName: "plus")
        }
        .accessibilityLabel("New scan")
      }
    }
    .sheet(isPresented: $showNew) {
      NewRankScanView(business: ref) { request in
        router.path.append(RankRef.live(request))
      }
    }
    .confirmationDialog(
      "Delete this scan?",
      isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
      titleVisibility: .visible,
      presenting: pendingDelete
    ) { scan in
      Button("Delete Scan", role: .destructive) {
        Task { await delete(scan) }
      }
    } message: { scan in
      Text("“\(scan.keyword)” from \(scan.createdAt.formatted(date: .abbreviated, time: .omitted)) and its \(scan.pointCount) points are removed.")
    }
  }

  private func load() async {
    defer { isLoading = false }
    do {
      let loaded = try await RankStore.scans(placeID: ref.placeID)
      withAnimation { scans = loaded }
      error = nil
    } catch {
      self.error = error.localizedDescription
    }
  }

  private func delete(_ scan: RankScan) async {
    let previous = scans
    withAnimation { scans.removeAll { $0.id == scan.id } }
    do {
      try await RankStore.delete(scanID: scan.id)
      // Neighbouring rows' "was" values shift, so reload.
      await load()
    } catch {
      withAnimation { scans = previous }
      self.error = error.localizedDescription
    }
  }
}
