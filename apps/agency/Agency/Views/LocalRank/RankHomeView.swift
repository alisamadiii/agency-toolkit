import SwiftUI

/// Local Rank home: every business that has been scanned, most recent first.
struct RankHomeView: View {
  @Environment(Router.self) private var router
  @State private var businesses: [RankBusiness] = []
  @State private var isLoading = true
  @State private var error: String?
  @State private var showNew = false

  private var isConnected: Bool { Keychain.get(.leadTrackerURL) != nil }

  var body: some View {
    List {
      if let error {
        Section {
          Label(error, systemImage: "exclamationmark.triangle")
            .foregroundStyle(.red)
            .font(.footnote)
        }
      }
      if !businesses.isEmpty {
        Section {
          ForEach(businesses) { business in
            NavigationLink(value: RankBusinessRef(placeID: business.placeID, name: business.name)) {
              RankBusinessRow(business: business)
            }
          }
        } footer: {
          Text("Ranks are Google Places search positions around each shop, not a screenshot of Maps. Scan the same keyword again later to show the change.")
        }
      }
    }
    .overlay { emptyState }
    .refreshable { await load() }
    .task { await load() }
    .navigationTitle("Local Rank")
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        Button {
          showNew = true
        } label: {
          Image(systemName: "plus")
        }
        .disabled(!isConnected)
        .accessibilityLabel("New scan")
      }
    }
    .sheet(isPresented: $showNew) {
      NewRankScanView(business: nil) { request in
        router.path.append(RankRef.live(request))
      }
    }
  }

  @ViewBuilder
  private var emptyState: some View {
    if !isConnected {
      ContentUnavailableView(
        "Connect Lead Tracker", systemImage: "mappin.and.ellipse",
        description: Text("Add the Lead Tracker connection string in Settings to scan where your leads rank.")
      )
    } else if businesses.isEmpty && isLoading {
      ProgressView()
    } else if businesses.isEmpty && error == nil {
      ContentUnavailableView {
        Label("No Scans", systemImage: "mappin.and.ellipse")
      } description: {
        Text("Pick a business and a keyword to see where it ranks on Google at points around the shop.")
      } actions: {
        Button("New Scan") { showNew = true }
          .buttonStyle(.borderedProminent)
      }
    }
  }

  private func load() async {
    guard isConnected else {
      isLoading = false
      return
    }
    defer { isLoading = false }
    do {
      let loaded = try await RankStore.businesses()
      withAnimation { businesses = loaded }
      error = nil
    } catch {
      self.error = error.localizedDescription
    }
  }
}

private struct RankBusinessRow: View {
  let business: RankBusiness

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(business.name)
      Text("\(business.scanCount) scans · \(business.keywordCount) keywords · \(business.lastScanAt.formatted(.dateTime.month(.abbreviated).day()))")
        .font(.subheadline)
        .foregroundStyle(.secondary)
    }
    .padding(.vertical, 2)
  }
}
